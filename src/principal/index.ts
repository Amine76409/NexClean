// Le gardien : il ouvre la fenetre, verifie chaque demande et parle au moteur.
// L'interface n'a jamais acces aux fichiers directement.
import { app, BrowserWindow, dialog, ipcMain, Menu, net, protocol, safeStorage, session, shell } from "electron";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { mkdir, realpath, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { ApiGardien, NomGardien, Outil } from "../commun/contrat.ts";
import { Liaison } from "./liaison.ts";

const ici = __dirname;
let fenetre: BrowserWindow | null = null;
let moteur: Liaison;

protocol.registerSchemesAsPrivileged([{ scheme: "nexclean", privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
if (!app.requestSingleInstanceLock()) app.quit();
app.on("second-instance", () => { if (fenetre) { if (fenetre.isMinimized()) fenetre.restore(); fenetre.focus(); } });
if (process.env.NEXCLEAN_DONNEES) app.setPath("userData", process.env.NEXCLEAN_DONNEES);

// ---------- Dossiers que l'utilisateur a choisis ----------
// Le moteur refuse d'analyser un dossier qui ne vient pas d'ici
const permis = new Set<string>();
const permettre = async (p: string) => { const vrai = await realpath(p); permis.add(vrai); return vrai; };
const estPermis = (p: string) => [...permis].some((d) => p === d || p.startsWith(d.endsWith(path.sep) ? d : d + path.sep));

// ---------- Secrets : chiffres par Windows ----------
const fichierSecrets = () => path.join(app.getPath("userData"), "secrets.json");
function secrets(): Record<string, string> {
  try { return JSON.parse(readFileSync(fichierSecrets(), "utf8")); } catch { return {}; }
}
function lireSecret(nom: string) {
  const s = secrets()[nom];
  if (!s) return "";
  try { return safeStorage.decryptString(Buffer.from(s, "base64")); } catch { return ""; }
}

const OUTILS: Record<Outil, string> = {
  applications: "ms-settings:appsfeatures", gestionnaire: "", defender: "windowsdefender://threat", stockage: "ms-settings:storagesense",
  "mises-a-jour": "ms-settings:windowsupdate", corbeille: "",
};
const SITES = ["aistudio.google.com", "console.mistral.ai", "platform.openai.com", "console.anthropic.com", "console.groq.com", "ollama.com", "github.com"];

const gardien: { [N in NomGardien]: (a: ApiGardien[N][0]) => ApiGardien[N][1] | Promise<ApiGardien[N][1]> } = {
  fenetre(action) {
    if (action === "reduire") fenetre?.minimize();
    else if (action === "agrandir") fenetre?.isMaximized() ? fenetre.unmaximize() : fenetre?.maximize();
    else if (action === "fermer") fenetre?.close();
  },
  async "choisir.dossier"({ titre }) {
    const r = await dialog.showOpenDialog(fenetre!, { title: String(titre).slice(0, 80), properties: ["openDirectory"] });
    return r.canceled ? null : permettre(r.filePaths[0]!);
  },
  async "choisir.fichier"() {
    const r = await dialog.showOpenDialog(fenetre!, { title: "Choisir un fichier à inspecter", properties: ["openFile"] });
    return r.canceled ? null : r.filePaths[0]!;
  },
  async "dossiers.connus"() {
    const l: { nom: string; chemin: string }[] = [];
    for (const [nom, cle] of [["Téléchargements", "downloads"], ["Bureau", "desktop"], ["Documents", "documents"], ["Images", "pictures"], ["Vidéos", "videos"], ["Musique", "music"]] as const) {
      try { const p = app.getPath(cle); if ((await stat(p)).isDirectory()) l.push({ nom, chemin: await permettre(p) }); } catch { /* dossier absent */ }
    }
    return l;
  },
  montrer({ chemin }) {
    if (existsSync(chemin)) shell.showItemInFolder(path.normalize(chemin)); // ouvre le dossier, jamais le fichier
  },
  async outil(nom) {
    if (process.platform !== "win32") throw new Error("Cet outil existe seulement sur Windows");
    if (nom === "gestionnaire") await moteur.appeler("systeme.gestionnaire" as never, undefined as never);
    else if (nom === "corbeille") await shell.openExternal("shell:RecycleBinFolder").catch(() => moteur.appeler("systeme.corbeille" as never, undefined as never));
    else if (OUTILS[nom]) await shell.openExternal(OUTILS[nom]);
  },
  async lien({ adresse }) {
    const u = new URL(adresse);
    if (u.protocol !== "https:" || !SITES.includes(u.host)) throw new Error("Adresse refusée");
    await shell.openExternal(u.href);
  },
  "secret.garder"({ nom, valeur }) {
    if (!/^ia_[a-z]{2,20}$/.test(nom) || typeof valeur !== "string" || valeur.length > 500 || /\s/.test(valeur.trim())) throw new Error("Cette clé n'a pas la bonne forme");
    const s = secrets();
    if (valeur.trim()) {
      if (!safeStorage.isEncryptionAvailable()) throw new Error("Windows ne peut pas chiffrer la clé pour l'instant");
      s[nom] = safeStorage.encryptString(valeur.trim()).toString("base64");
    } else delete s[nom];
    writeFileSync(fichierSecrets(), JSON.stringify(s), { mode: 0o600 });
  },
  async "rapport.pdf"() {
    const { titre, html } = await moteur.appeler("rapport.preparer", undefined);
    const r = await dialog.showSaveDialog(fenetre!, { title: "Enregistrer le rapport", defaultPath: path.join(app.getPath("documents"), titre + ".pdf"), filters: [{ name: "PDF", extensions: ["pdf"] }] });
    if (r.canceled || !r.filePath) return null;
    const f = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false } });
    try {
      await f.loadURL("data:text/html;charset=utf-8;base64," + Buffer.from(html).toString("base64"));
      await writeFile(r.filePath, await f.webContents.printToPDF({ printBackground: true, pageSize: "A4", preferCSSPageSize: true }));
    } finally { f.destroy(); }
    return r.filePath;
  },
};

// ---------- Verification de chaque demande ----------
ipcMain.handle("nexclean", async (e, nom: unknown, args: unknown) => {
  const cadre = e.senderFrame;
  if (!cadre || cadre !== fenetre?.webContents.mainFrame || !cadre.url.startsWith("nexclean://app/")) return { erreur: "Demande refusée" };
  try {
    if (typeof nom !== "string") throw new Error("Demande illisible");
    if (Object.hasOwn(gardien, nom)) return { ok: await (gardien[nom as NomGardien] as (a: unknown) => unknown)(args) };
    if (nom === "disque.analyser" || nom === "rangement.prevoir" || nom === "doublons.analyser") {
      const a = args as { racine?: string; racines?: string[] };
      for (const r of a.racines ?? [a.racine]) {
        if (typeof r !== "string" || !(estPermis(r) || (nom === "disque.analyser" && /^[A-Z]:\\$/.test(r)))) throw new Error("Choisis d'abord ce dossier avec le bouton");
      }
    }
    return { ok: await moteur.appeler(nom as never, args as never) };
  } catch (x) {
    return { erreur: x instanceof Error ? x.message : String(x) };
  }
});

function ouvrir() {
  fenetre = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1060, minHeight: 680, show: false, frame: false, backgroundColor: "#080B12", title: "NexClean",
    icon: path.join(ici, "nexclean.ico"),
    webPreferences: { preload: path.join(ici, "pont.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true, spellcheck: false },
  });
  fenetre.once("ready-to-show", () => fenetre?.show());
  fenetre.on("closed", () => { fenetre = null; });
  fenetre.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  fenetre.webContents.on("will-navigate", (e) => e.preventDefault()); // un fichier depose ne remplace pas la page
  void fenetre.loadURL("nexclean://app/index.html");
}

void app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  const racine = path.join(ici, "interface");
  protocol.handle("nexclean", (r) => {
    const u = new URL(r.url), f = path.normalize(path.join(racine, decodeURIComponent(u.pathname)));
    if (u.host !== "app" || !f.startsWith(racine + path.sep)) return new Response("Refusé", { status: 403 });
    return net.fetch(pathToFileURL(f).href);
  });
  session.defaultSession.setPermissionRequestHandler((_w, _p, rep) => rep(false));
  session.defaultSession.webRequest.onHeadersReceived((d, rep) => rep({
    responseHeaders: { ...d.responseHeaders, "Content-Security-Policy": ["default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"] },
  }));
  await mkdir(app.getPath("userData"), { recursive: true });
  moteur = new Liaison(path.join(ici, "moteur.mjs"), app.getPath("userData"), (p) => fenetre?.webContents.send("progres", p), { corbeille: (c) => shell.trashItem(c), secret: lireSecret, permettre });
  ouvrir();
});
app.on("window-all-closed", () => { moteur?.fermer(); app.quit(); });
