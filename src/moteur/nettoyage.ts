// Le nettoyage : on montre d'abord, on verifie chaque fichier, puis on supprime
import { homedir, tmpdir } from "node:os";
import { readdir, rm, rmdir } from "node:fs/promises";
import path from "node:path";
import type { AnalyseNettoyage, Bilan, FichierVu } from "../commun/contrat.ts";
import { dedans, enLigneSeulement, inchange, parcourir, raison, type Trouve } from "./parcours.ts";
import { REGLES, type Env, type Racine, type Regle } from "./regles.ts";
import { Memoire, type Services } from "./services.ts";
import { avecTache, enParallele } from "./taches.ts";
import { corbeilleWindows, viderCorbeille } from "./windows.ts";

type Vu = FichierVu & { racine: string };
type Analyse = Map<string, { regle: Regle | null; fichiers: Vu[]; taille: number; nombre: number }>;
const memoire = new Memoire<Analyse>();

export function envWindows(): Env {
  const m = homedir();
  return { local: process.env.LOCALAPPDATA || path.join(m, "AppData", "Local"), roaming: process.env.APPDATA || path.join(m, "AppData", "Roaming"), temp: tmpdir(), windows: process.env.SystemRoot || "C:\\Windows", telechargements: path.join(m, "Downloads") };
}

// developper remplace "*" par les vrais dossiers
async function developper(r: Racine): Promise<Racine[]> {
  const i = r.dossier.indexOf("*");
  if (i < 0) return [r];
  const avant = r.dossier.slice(0, i), apres = r.dossier.slice(i + 1);
  try { return (await readdir(avant, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => ({ ...r, dossier: path.join(avant, d.name) + apres })); } catch { return []; }
}

export const analyserNettoyage = (s: Services, env = envWindows()): Promise<AnalyseNettoyage> => avecTache("nettoyage", async (t) => {
  const reg = s.base.reglages(), a: Analyse = new Map(), sortie: AnalyseNettoyage["categories"] = [];
  for (const [i, regle] of REGLES.entries()) {
    t.dire(regle.nom, i, REGLES.length, true);
    const fichiers: Vu[] = [], vus = new Set<string>();
    const heures = regle.age === "temporaires" ? reg.ageTemporaires : regle.age === "telechargements" ? reg.ageTelechargements * 24 : 0;
    const limite = Date.now() - heures * 36e5;
    // Un fichier copie garde sa vieille date : on regarde aussi quand il est arrive ici
    const assezVieux = (x: Trouve) => !heures || Math.max(x.stats.mtimeMs, x.stats.birthtimeMs || 0, regle.age === "temporaires" ? x.stats.ctimeMs : 0) < limite;
    for (const r of (await Promise.all(regle.racines(env).map(developper))).flat()) {
      await parcourir(r.dossier, (x) => {
        const cle = process.platform === "win32" ? x.chemin.toLowerCase() : x.chemin;
        if (vus.has(cle) || !assezVieux(x) || (r.garder && !r.garder(x)) || enLigneSeulement(x.stats)) return;
        vus.add(cle);
        fichiers.push({ id: fichiers.length, chemin: x.chemin, taille: x.stats.size, modifie: x.stats.mtimeMs, racine: r.dossier });
      }, { tache: t, exclure: (_c, nom) => /^nexclean$/i.test(nom), profondeur: regle.id === "installateurs" ? 0 : undefined });
    }
    fichiers.sort((x, y) => y.taille - x.taille).forEach((f, k) => { f.id = k; });
    const taille = fichiers.reduce((n, f) => n + f.taille, 0);
    a.set(regle.id, { regle, fichiers, taille, nombre: fichiers.length });
    const { racines: _r, age: _a, vider: _v, ...visible } = regle;
    sortie.push({ ...visible, taille, nombre: fichiers.length, exemples: fichiers.slice(0, 5) });
  }
  const c = await corbeilleWindows().catch(() => null);
  if (c) {
    a.set("corbeille", { regle: null, fichiers: [], ...c });
    sortie.push({ id: "corbeille", nom: "Corbeille", explication: "Fichiers que tu as déjà jetés. Une fois vidée, on ne peut plus les récupérer.", prudence: "verifier", vers: "supprimer", ...c, exemples: [], note: "Jette un œil dedans avant de la vider." });
  }
  return { analyse: memoire.ajouter(a), categories: sortie, duree: Date.now() - t.debut };
});

export const voirCategorie = (analyse: string, categorie: string, debut: number): FichierVu[] => (memoire.lire(analyse).get(categorie)?.fichiers ?? []).slice(debut, debut + 200);

export const nettoyer = (s: Services, analyse: string, categories: string[]): Promise<Bilan> => avecTache("nettoyage", async (t) => {
  const a = memoire.lire(analyse), b: Bilan = { nombre: 0, taille: 0, ignores: [] }, faits: { chemin: string }[] = [], noms: string[] = [];
  const total = categories.reduce((n, c) => n + (a.get(c)?.fichiers.length ?? 0), 0);
  let vus = 0;
  for (const c of new Set(categories)) {
    const g = a.get(c);
    if (!g) throw new Error("Catégorie inconnue");
    if (!g.regle) {
      try { await viderCorbeille(); b.nombre += g.nombre; b.taille += g.taille; noms.push("Corbeille"); } catch (e) { b.ignores.push({ chemin: "Corbeille", raison: raison(e) }); }
      continue;
    }
    noms.push(g.regle.nom);
    const vers = g.regle.vers;
    await enParallele(g.fichiers, vers === "corbeille" ? 1 : 16, async (f) => {
      if (t.signal.aborted) return;
      t.dire(f.chemin, ++vus, total);
      // Trois verifications juste avant : bon dossier, vrai fichier, rien de change
      const non = !(await dedans(f.chemin, f.racine)) ? "Il n'est plus dans le bon dossier" : await inchange(f.chemin, f.taille, f.modifie);
      if (non) { b.ignores.push({ chemin: f.chemin, raison: non }); return; }
      try {
        if (vers === "corbeille") await s.corbeille(f.chemin); else await rm(f.chemin, { maxRetries: 0 });
        b.nombre++; b.taille += f.taille; faits.push({ chemin: f.chemin });
      } catch (e) { b.ignores.push({ chemin: f.chemin, raison: raison(e) }); }
    });
    if (g.regle.vider) for (const r of new Set(g.fichiers.map((f) => f.racine))) await dossiersVides(g.fichiers.map((f) => path.dirname(f.chemin)), r);
    a.set(c, { ...g, fichiers: [], taille: 0, nombre: 0 });
  }
  if (b.nombre || b.ignores.length) s.base.noter("nettoyage", noms.join(", "), b, faits);
  if (t.signal.aborted) b.ignores.unshift({ chemin: "", raison: "Nettoyage arrêté avant la fin" });
  return b;
});

// rmdir refuse un dossier qui n'est pas vide : aucun risque de perdre un fichier
async function dossiersVides(dossiers: string[], racine: string) {
  const l = new Set<string>();
  for (let d of dossiers) while (d.startsWith(racine + path.sep) && !l.has(d)) { l.add(d); d = path.dirname(d); }
  for (const d of [...l].sort((a, b) => b.length - a.length)) if (await dedans(path.join(d, "x"), racine)) await rmdir(d).catch(() => {});
}
