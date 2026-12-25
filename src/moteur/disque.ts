// Analyse du disque : qui prend de la place ?
import { lstat } from "node:fs/promises";
import path from "node:path";
import type { AnalyseDisque, Bilan, GrosFichier, Noeud } from "../commun/contrat.ts";
import { extension, inchange, parcourir, protege, raison } from "./parcours.ts";
import { Memoire, type Services } from "./services.ts";
import { avecTache } from "./taches.ts";

type Fichier = { id: number; nom: string; taille: number; modifie: number };
type Dossier = { id: number; nom: string; chemin: string; parent: Dossier | null; taille: number; fichiers: number; enfants: Dossier[]; gros: Fichier[]; petits: number; nPetits: number };
type Analyse = { racine: Dossier; ids: Map<number, Dossier | { dossier: Dossier; fichier: Fichier }> };
const memoire = new Memoire<Analyse>();
const GROS = 256 * 1024; // en dessous, les fichiers sont comptes ensemble

export const analyserDisque = (racine: string): Promise<AnalyseDisque> => avecTache("disque", async (t) => {
  let n = 0;
  const creer = (chemin: string, parent: Dossier | null): Dossier => ({ id: ++n, nom: path.basename(chemin) || chemin, chemin, parent, taille: 0, fichiers: 0, enfants: [], gros: [], petits: 0, nPetits: 0 });
  const r = creer(racine, null), dossiers = new Map([[racine, r]]), ids: Analyse["ids"] = new Map([[r.id, r]]);
  const ext = new Map<string, { taille: number; nombre: number }>();
  const plusGros: GrosFichier[] = [], liens = new Set<string>();
  let total = 0, compte = 0;
  const c = await parcourir(racine, ({ nom, chemin, stats }, dossier) => {
    if (stats.nlink > 1) { const k = `${stats.dev}:${stats.ino}`; if (liens.has(k)) return; liens.add(k); } // un seul fichier, plusieurs noms
    const d = dossiers.get(dossier)!, e = extension(nom);
    if (stats.size >= GROS) {
      const f = { id: ++n, nom, taille: stats.size, modifie: stats.mtimeMs };
      d.gros.push(f); ids.set(f.id, { dossier: d, fichier: f });
      if (stats.size >= 20 * 1024 * 1024) plusGros.push({ id: f.id, nom, chemin, taille: stats.size, modifie: stats.mtimeMs, ext: e });
    } else { d.petits += stats.size; d.nPetits++; }
    d.taille += stats.size; d.fichiers++;
    const x = ext.get(e) ?? { taille: 0, nombre: 0 };
    x.taille += stats.size; x.nombre++; ext.set(e, x);
    total += stats.size;
    if (++compte % 200 === 0) t.dire(chemin, total, compte);
  }, { tache: t, dossier: (chemin, parent) => { const p = dossiers.get(parent)!, d = creer(chemin, p); p.enfants.push(d); dossiers.set(chemin, d); ids.set(d.id, d); } });
  // On remonte les tailles, des dossiers les plus profonds vers la racine
  for (const d of [...dossiers.values()].reverse().sort((a, b) => b.chemin.length - a.chemin.length)) if (d.parent) { d.parent.taille += d.taille; d.parent.fichiers += d.fichiers; }
  const analyse = memoire.ajouter({ racine: r, ids });
  return {
    analyse, racine, taille: r.taille, fichiers: r.fichiers, dossiers: c.dossiers, refuses: c.refuses, duree: Date.now() - t.debut, arbre: elaguer(r, r.taille / 700),
    extensions: [...ext].map(([e, x]) => ({ ext: e || "sans extension", ...x })).sort((a, b) => b.taille - a.taille).slice(0, 40), gros: plusGros.sort((a, b) => b.taille - a.taille).slice(0, 200),
  };
});

// elaguer garde ce qui est assez gros pour etre vu, et regroupe le reste
function elaguer(d: Dossier, seuil: number, profondeur = 0): Noeud {
  const enfants: Noeud[] = [];
  let reste = d.petits, nReste = d.nPetits;
  for (const e of d.enfants) if (e.taille >= seuil) enfants.push(profondeur < 7 ? elaguer(e, seuil, profondeur + 1) : { id: e.id, nom: e.nom, taille: e.taille, fichiers: e.fichiers, dossier: true, ext: "" }); else { reste += e.taille; nReste += e.fichiers; }
  for (const f of d.gros) if (f.taille >= seuil) enfants.push({ id: f.id, nom: f.nom, taille: f.taille, fichiers: 1, dossier: false, ext: extension(f.nom) }); else { reste += f.taille; nReste++; }
  if (reste > 0) enfants.push({ id: -d.id, nom: `${nReste} petits fichiers`, taille: reste, fichiers: nReste, dossier: false, ext: "", reste: true });
  return { id: d.id, nom: d.nom, taille: d.taille, fichiers: d.fichiers, dossier: true, ext: "", enfants: enfants.sort((a, b) => b.taille - a.taille) };
}

export function ouvrirDossier(analyse: string, id: number): Noeud {
  const d = memoire.lire(analyse).ids.get(id);
  if (!d || "fichier" in d) throw new Error("Dossier introuvable");
  return elaguer(d, d.taille / 700);
}

export function cheminDuNoeud(analyse: string, id: number): string {
  const d = memoire.lire(analyse).ids.get(Math.abs(id));
  if (!d) throw new Error("Élément introuvable");
  return "fichier" in d ? path.join(d.dossier.chemin, d.fichier.nom) : d.chemin;
}

// Seul un fichier peut partir a la corbeille depuis cette page, jamais un dossier entier
export async function jeter(s: Services, analyse: string, id: number): Promise<Bilan> {
  const a = memoire.lire(analyse), x = a.ids.get(id);
  if (!x || !("fichier" in x)) throw new Error("Choisis un fichier, pas un dossier");
  const chemin = path.join(x.dossier.chemin, x.fichier.nom);
  if (protege(chemin)) throw new Error("Ce fichier appartient à Windows ou à un programme. NexClean n'y touche pas");
  const non = await inchange(chemin, x.fichier.taille, x.fichier.modifie);
  if (non) throw new Error(non);
  try { await s.corbeille(chemin); } catch (e) { throw new Error(raison(e)); }
  if (await lstat(chemin).then(() => true, () => false)) throw new Error("Windows n'a pas déplacé ce fichier");
  a.ids.delete(id);
  x.dossier.gros = x.dossier.gros.filter((f) => f.id !== id);
  for (let d: Dossier | null = x.dossier; d; d = d.parent) { d.taille -= x.fichier.taille; d.fichiers--; }
  const b: Bilan = { nombre: 1, taille: x.fichier.taille, ignores: [] };
  s.base.noter("disque", `${x.fichier.nom} mis à la corbeille`, b, [{ chemin }]);
  return b;
}
