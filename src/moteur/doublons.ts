// Les doublons : meme taille, puis debut et fin identiques, puis tout le contenu.
// Deux fichiers ne sont dits identiques qu'avec la meme empreinte SHA-256 complete
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { open } from "node:fs/promises";
import path from "node:path";
import type { AnalyseDoublons, Bilan, Groupe } from "../commun/contrat.ts";
import { dedans, enLigneSeulement, inchange, parcourir, protege, raison } from "./parcours.ts";
import { Memoire, type Services } from "./services.ts";
import { avecTache, enParallele, type Tache } from "./taches.ts";

type F = { id: number; chemin: string; racine: string; taille: number; modifie: number; cree: number };
type Ensemble = { empreinte: string; fichiers: F[] };
const memoire = new Memoire<Ensemble[]>();
const BOUT = 64 * 1024;

export async function empreinte(chemin: string, signal?: AbortSignal): Promise<string> {
  const h = createHash("sha256");
  for await (const b of createReadStream(chemin, { highWaterMark: 1 << 20, signal })) h.update(b as Buffer);
  return h.digest("hex");
}
async function bouts(f: F): Promise<string> {
  const d = await open(f.chemin, "r");
  try {
    const h = createHash("sha256"), b = Buffer.alloc(BOUT);
    for (const pos of f.taille > BOUT ? [0, Math.max(BOUT, f.taille - BOUT)] : [0]) { const r = await d.read(b, 0, BOUT, pos); h.update(b.subarray(0, r.bytesRead)); }
    return h.digest("hex");
  } finally { await d.close(); }
}
const grouper = <T>(l: T[], cle: (x: T) => string) => { const m = new Map<string, T[]>(); for (const x of l) { const k = cle(x); m.get(k)?.push(x) ?? m.set(k, [x]); } return [...m.values()].filter((g) => g.length > 1); };

export const analyserDoublons = (s: Services, racines: string[]): Promise<AnalyseDoublons> => avecTache("doublons", async (t) => {
  if (!racines.length) throw new Error("Choisis au moins un dossier");
  const reg = s.base.reglages(), exclus = new Set(reg.exclusions.map((x) => x.toLowerCase()));
  // Un dossier contenu dans un autre ne doit pas etre lu deux fois
  const uniques = [...new Set(racines)].filter((r) => !racines.some((x) => x !== r && r.startsWith(x.endsWith(path.sep) ? x : x + path.sep)));
  const tous: F[] = [], liens = new Set<string>();
  let enLigne = 0, examines = 0;
  for (const racine of uniques) {
    await parcourir(racine, ({ chemin, stats }) => {
      examines++;
      t.dire(chemin, 0, 0);
      if (stats.size < reg.tailleDoublons * 1024) return;
      if (enLigneSeulement(stats)) { enLigne++; return; }
      if (stats.nlink > 1) { const k = `${stats.dev}:${stats.ino}`; if (liens.has(k)) return; liens.add(k); } // meme fichier sous deux noms : rien a gagner
      tous.push({ id: 0, chemin, racine, taille: stats.size, modifie: stats.mtimeMs, cree: stats.birthtimeMs || stats.mtimeMs });
    }, { tache: t, exclure: (c, nom) => exclus.has(nom.toLowerCase()) || protege(c) || /[\\/]AppData$/i.test(c) });
  }
  let candidats = grouper(tous, (f) => String(f.taille)).flat();
  candidats = (await signer(t, candidats, "Comparaison rapide", bouts)).flat();
  const groupes = await signer(t, candidats, "Vérification complète", (f) => empreinte(f.chemin, t.signal));
  let n = 0;
  const ensembles: Ensemble[] = groupes.map((fichiers) => ({ empreinte: cles.get(fichiers[0]!)!, fichiers: fichiers.map((f) => ({ ...f, id: ++n })) })).sort((a, b) => b.fichiers[0]!.taille * (b.fichiers.length - 1) - a.fichiers[0]!.taille * (a.fichiers.length - 1));
  const vus: Groupe[] = ensembles.map((e, i) => { const g = choisir(e.fichiers); return { id: i, empreinte: e.empreinte, taille: e.fichiers[0]!.taille, copies: e.fichiers.map((f) => ({ id: f.id, chemin: f.chemin, modifie: f.modifie, garder: f === g })) }; });
  return { analyse: memoire.ajouter(ensembles), groupes: vus, examines, enLigne, gaspille: vus.reduce((x, g) => x + g.taille * (g.copies.length - 1), 0), duree: Date.now() - t.debut };
});

const cles = new WeakMap<F, string>();
async function signer(t: Tache, l: F[], texte: string, f: (x: F) => Promise<string>): Promise<F[][]> {
  const total = l.reduce((n, x) => n + x.taille, 0), bons: F[] = [];
  let fait = 0;
  await enParallele(l, 6, async (x) => {
    t.verifier();
    t.dire(`${texte} : ${x.chemin}`, fait, total);
    try { cles.set(x, await f(x)); bons.push(x); } catch { t.verifier(); /* illisible : on l'ignore */ }
    fait += x.taille;
  });
  return grouper(bons, (x) => `${x.taille}:${cles.get(x)}`);
}

// choisir propose la copie a garder : pas une "copie", pas dans Telechargements, puis la plus ancienne
const COPIE = /(\s\(\d+\)|\s-\s(copie|copy)(\s\(\d+\))?|_copy|_copie)(\.[^.]+)?$/i;
export function choisir<T extends { chemin: string; cree: number }>(l: T[]): T {
  const points = (f: T) => (COPIE.test(path.basename(f.chemin)) ? 4 : 0) + (/[\\/](downloads|téléchargements|temp|tmp)[\\/]/i.test(f.chemin) ? 2 : 0) + (/[\\/](desktop|bureau)[\\/]/i.test(f.chemin) ? 1 : 0);
  return [...l].sort((a, b) => points(a) - points(b) || a.cree - b.cree || a.chemin.length - b.chemin.length || a.chemin.localeCompare(b.chemin))[0]!;
}

export const supprimerDoublons = (s: Services, analyse: string, copies: number[]): Promise<Bilan> => avecTache("doublons", async (t) => {
  const e = memoire.lire(analyse), voulus = new Set(copies), b: Bilan = { nombre: 0, taille: 0, ignores: [] }, faits: { chemin: string; raison: string }[] = [];
  let vus = 0;
  for (const g of e) {
    const jeter = g.fichiers.filter((f) => voulus.has(f.id)), garder = g.fichiers.filter((f) => !voulus.has(f.id));
    if (!jeter.length) continue;
    // La copie gardee doit exister et etre intacte, sinon on ne supprime rien du groupe
    let temoin: F | null = null;
    for (const f of garder) if (!(await inchange(f.chemin, f.taille, f.modifie)) && (await empreinte(f.chemin).catch(() => "")) === g.empreinte) { temoin = f; break; }
    for (const f of jeter) {
      t.dire(f.chemin, ++vus, copies.length);
      const non = !temoin ? "Aucune autre copie intacte : on la garde" : protege(f.chemin) ? "Fichier de Windows ou d'un programme" : !(await dedans(f.chemin, f.racine)) ? "Il n'est plus dans le bon dossier" : (await inchange(f.chemin, f.taille, f.modifie)) ?? ((await empreinte(f.chemin).catch(() => "")) === g.empreinte ? null : "Son contenu a changé");
      if (t.signal.aborted) { b.ignores.push({ chemin: f.chemin, raison: "Arrêté avant" }); continue; }
      if (non) { b.ignores.push({ chemin: f.chemin, raison: non }); continue; }
      try { await s.corbeille(f.chemin); b.nombre++; b.taille += f.taille; faits.push({ chemin: f.chemin, raison: "Copie gardée : " + temoin!.chemin }); } catch (x) { b.ignores.push({ chemin: f.chemin, raison: raison(x) }); }
    }
    g.fichiers = g.fichiers.filter((f) => !faits.some((x) => x.chemin === f.chemin));
  }
  if (b.nombre || b.ignores.length) s.base.noter("doublons", "Doublons mis à la corbeille", b, faits);
  return b;
});
