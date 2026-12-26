// L'inspecteur lit un fichier sans jamais l'ouvrir avec son programme
import { open, readFile, stat } from "node:fs/promises";
import path from "node:path";
import type { Inspection } from "../../commun/contrat.ts";
import { empreinte } from "../doublons.ts";
import { enLigneSeulement } from "../parcours.ts";
import { Memoire } from "../services.ts";
import { authenticode, surWindows } from "../windows.ts";
import { lireImage } from "./images.ts";
import { noter, type Mesures } from "./note.ts";
import { lireOffice, nomsZip, type Lu } from "./office.ts";
import { lirePdf } from "./pdf.ts";
import { indicesNom, indicesScript, indicesType } from "./securite.ts";
import { entropie, typeReel } from "./types.ts";

const MAX = 150 * 1024 * 1024;
const memoire = new Memoire<Inspection>();
export const inspection = (id: string) => memoire.lire(id);

export async function inspecter(chemin: string): Promise<Inspection> {
  if (typeof chemin !== "string" || !path.isAbsolute(chemin)) throw new Error("Fichier introuvable");
  const s = await stat(chemin).catch(() => { throw new Error("Fichier introuvable"); });
  if (!s.isFile()) throw new Error("Dépose un fichier, pas un dossier");
  if (enLigneSeulement(s)) throw new Error("Ce fichier est seulement dans le cloud. Ouvre-le une fois pour le télécharger, puis réessaie");
  const nom = path.basename(chemin), d = await open(chemin, "r"), tete = Buffer.alloc(Math.min(s.size, 1 << 20));
  try { await d.read(tete, 0, tete.length, 0); } finally { await d.close(); }
  const zip = tete[0] === 0x50 && tete[1] === 0x4b, petit = s.size <= MAX, tout = petit ? async () => readFile(chemin) : async () => tete;
  const noms = zip && petit ? nomsZip(await tout()) : [], t = typeReel(tete, nom, noms), e = entropie(tete);
  let lu: Lu & { mesures?: Mesures } = { metadonnees: [], structure: [], plan: [], securite: [], texte: "" };
  const securite = [...indicesNom(nom), ...indicesType(nom, t)];
  try {
    if (!petit && t.famille === "document") securite.push({ gravite: "info", titre: "Fichier très gros", texte: "NexClean n'a pas lu tout son contenu." });
    else if (t.id === "pdf") lu = await lirePdf(await tout());
    else if (t.id === "docx" || t.id === "pptx" || t.id === "xlsx") lu = lireOffice(await tout(), t.id, noms);
    else if (t.famille === "image") lu = lireImage(tete, t.id);
    else if (t.famille === "texte" || t.famille === "script") lu = texte(tete, t.famille === "script");
    else if (t.famille === "archive" && noms.length) {
      const f = noms.filter((n) => !n.endsWith("/")), prog = f.filter((n) => /\.(exe|scr|bat|cmd|vbs|js|ps1|lnk|hta|msi)$/i.test(n));
      lu.structure.push({ nom: "Fichiers à l'intérieur", valeur: String(f.length) });
      lu.plan = f.slice(0, 60).map((x) => ({ niveau: 1, texte: x }));
      if (prog.length) lu.securite.push({ gravite: "attention", titre: "L'archive contient des programmes", texte: prog.slice(0, 5).join(", ") });
      if (f.some((n) => n.split(/[\\/]/).includes(".."))) lu.securite.push({ gravite: "danger", titre: "Archive piégée", texte: "Un fichier essaie de s'écrire en dehors du dossier choisi." });
      f.flatMap((n) => indicesNom(path.posix.basename(n))).slice(0, 3).forEach((x) => lu.securite.push(x));
    }
  } catch (x) { securite.push({ gravite: "info", titre: "Lecture incomplète", texte: x instanceof Error ? x.message : String(x) }); }
  if (t.id === "exe") {
    if (e > 7.4) securite.push({ gravite: "info", titre: "Contenu compressé ou chiffré", texte: "Fréquent pour un installateur. Certains virus le font aussi pour se cacher." });
    const a = await authenticode([chemin]).then((l) => l[0], () => null);
    if (a) { lu.metadonnees.push({ nom: "Éditeur", valeur: a.editeur || "aucun" }); securite.push(a.etat === "Valid" ? { gravite: "info", titre: "Signature valide", texte: `Signé par ${a.editeur}. Le fichier n'a pas été modifié depuis.` } : a.etat === "NotSigned" ? { gravite: "attention", titre: "Pas signé", texte: "Aucun éditeur ne garantit ce programme. C'est courant pour un petit logiciel." } : { gravite: "danger", titre: "Signature refusée", texte: "Windows ne valide pas sa signature : il a peut-être été modifié." }); }
  }
  const origine = surWindows ? await readFile(chemin + ":Zone.Identifier", "utf8").catch(() => "") : "", hote = /HostUrl=(\S+)/.exec(origine)?.[1];
  if (/ZoneId=[34]/.test(origine)) lu.metadonnees.push({ nom: "Vient d'Internet", valeur: hote && URL.canParse(hote) ? new URL(hote).host || "oui" : "oui", prive: true });
  const prive = lu.metadonnees.filter((x) => x.prive && x.nom !== "Vient d'Internet");
  if (prive.length && t.famille === "document") securite.push({ gravite: "info", titre: "Informations personnelles", texte: `${prive.map((x) => x.nom.toLowerCase()).join(", ")} : visibles par tous ceux qui reçoivent le fichier.` });
  const ordre = { danger: 0, attention: 1, info: 2 };
  const r: Inspection = {
    id: "", chemin, nom, taille: s.size, type: t.nom, famille: t.famille, cree: s.birthtimeMs, modifie: s.mtimeMs, sha256: await empreinte(chemin), entropie: e, metadonnees: lu.metadonnees, structure: lu.structure, plan: lu.plan.slice(0, 120),
    securite: [...securite, ...lu.securite].sort((a, b) => ordre[a.gravite] - ordre[b.gravite]), extrait: lu.texte.slice(0, 12_000), note: lu.mesures && noter(lu.mesures),
    ...(t.famille === "image" && s.size < 6 << 20 ? { apercu: `data:image/${t.id === "jpg" ? "jpeg" : t.id};base64,${(await readFile(chemin)).toString("base64")}` } : {}),
  };
  r.id = memoire.ajouter(r);
  return r;
}

function texte(b: Buffer, script: boolean): Lu & { mesures?: Mesures } {
  const t = b[0] === 0xff && b[1] === 0xfe ? b.toString("utf16le", 2) : b.toString("utf8").replace(/^\uFEFF/, ""), l = t.split(/\r?\n/);
  const plan = l.flatMap((x) => { const m = /^(#{1,6})\s+(.+)/.exec(x); return m && !script ? [{ niveau: m[1]!.length, texte: m[2]!.slice(0, 160) }] : []; });
  const paragraphes = t.split(/\n\s*\n/).map((p) => p.trim()).filter((p) => p && !/^#{1,6}\s/.test(p));
  return { metadonnees: [], plan, texte: t, securite: script ? indicesScript(t) : [], structure: [{ nom: "Lignes", valeur: String(l.length) }, { nom: "Mots", valeur: String(t.split(/\s+/).filter(Boolean).length) }, ...(plan.length ? [{ nom: "Titres", valeur: String(plan.length) }] : [])],
    ...(script || !plan.length ? {} : { mesures: { paragraphes, titres: plan, polices: 0, tailles: new Map(), espaces: 0, images: (t.match(/!\[/g) ?? []).length, tableaux: 0, suivi: 0, commentaires: 0, titreMeta: true } }) };
}
