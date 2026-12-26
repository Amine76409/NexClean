// Le parcours des dossiers. Regle d'or : ne jamais suivre un lien, sinon on
// pourrait sortir du dossier choisi ou tourner en rond
import type { Stats } from "node:fs";
import { lstat, readdir, realpath } from "node:fs/promises";
import path from "node:path";
import type { Tache } from "./taches.ts";

// lien : present si le fichier a plusieurs noms (lien physique), pour ne le compter qu'une fois
export type Trouve = { chemin: string; nom: string; stats: Stats; lien?: string };
type Options = { tache?: Tache; exclure?: (chemin: string, nom: string) => boolean; profondeur?: number; dossier?: (chemin: string, parent: string) => void };
export type Compte = { fichiers: number; dossiers: number; refuses: number };

export async function parcourir(racine: string, f: (t: Trouve, dossier: string) => void, o: Options = {}): Promise<Compte> {
  const compte: Compte = { fichiers: 0, dossiers: 0, refuses: 0 };
  const file: [string, number][] = [[racine, 0]];
  let actifs = 0;
  await new Promise<void>((ok, non) => {
    const suite = () => {
      if (o.tache?.signal.aborted) return non(new Error("Analyse arrêtée"));
      while (actifs < 48 && file.length) { actifs++; const [d, n] = file.pop()!; lire(d, n).then(() => { actifs--; suite(); }, non); }
      if (!actifs && !file.length) ok();
    };
    const lire = async (d: string, n: number) => {
      let l;
      try { l = await readdir(d, { withFileTypes: true }); } catch { compte.refuses++; return; }
      compte.dossiers++;
      const fichiers: string[] = [];
      for (const e of l) {
        const c = path.join(d, e.name);
        if (e.isSymbolicLink() || o.exclure?.(c, e.name)) continue;
        if (e.isDirectory()) { o.dossier?.(c, d); if (n < (o.profondeur ?? Infinity)) file.push([c, n + 1]); }
        else if (e.isFile()) fichiers.push(e.name);
      }
      await Promise.all(fichiers.map(async (nom) => {
        const chemin = path.join(d, nom);
        try {
          const stats = await lstat(chemin);
          let lien: string | undefined;
          // Les numeros de fichiers NTFS sont trop grands pour un nombre normal : on les lit en BigInt
          if (stats.nlink > 1) { const b = await lstat(chemin, { bigint: true }); lien = `${b.dev}:${b.ino}`; }
          compte.fichiers++; f({ chemin, nom, stats, lien }, d);
        } catch { compte.refuses++; }
      }));
    };
    suite();
  });
  return compte;
}

// enLigneSeulement : un fichier OneDrive pas encore telecharge n'occupe aucun bloc.
// Le lire le telechargerait, donc on n'y touche pas
export const enLigneSeulement = (s: Stats) => process.platform === "win32" && s.size > 8192 && s.blocks === 0;

export const extension = (nom: string) => { const e = path.extname(nom).toLowerCase(); return e.length > 1 && e.length < 12 ? e : ""; };

// dedans verifie, avec les vrais chemins, qu'un fichier est bien dans un dossier
export async function dedans(fichier: string, racine: string): Promise<boolean> {
  try {
    const [d, r] = await Promise.all([realpath(path.dirname(fichier)), realpath(racine)]);
    const x = path.relative(r, d);
    return x === "" || (x !== ".." && !x.startsWith(".." + path.sep) && !path.isAbsolute(x));
  } catch { return false; }
}

// inchange : le fichier est-il exactement celui que l'utilisateur a vu ?
export async function inchange(chemin: string, taille: number, modifie: number): Promise<string | null> {
  try {
    const s = await lstat(chemin);
    if (!s.isFile()) return "Ce n'est plus un fichier normal";
    return s.size === taille && Math.abs(s.mtimeMs - modifie) < 2 ? null : "Il a changé depuis l'analyse";
  } catch { return "Il n'existe plus"; }
}

const sys = () => [process.env.SystemRoot, process.env.ProgramFiles, process.env["ProgramFiles(x86)"], process.env.ProgramData].filter((x): x is string => !!x).map((x) => x.toLowerCase());
// protege : NexClean ne supprime et ne deplace jamais rien ici
export function protege(chemin: string): boolean {
  const c = path.resolve(chemin).toLowerCase();
  if (path.parse(c).root === c) return true;
  if (process.platform === "win32" && path.dirname(c) === path.parse(c).root) return true; // pagefile.sys, bootmgr...
  return sys().some((d) => c === d || c.startsWith(d + path.sep));
}

export function raison(e: unknown): string {
  const c = (e as NodeJS.ErrnoException)?.code;
  if (c === "EBUSY" || c === "EPERM" || c === "EACCES") return "Utilisé par un programme ou protégé";
  if (c === "ENOENT") return "Il n'existe plus";
  return e instanceof Error ? e.message : String(e);
}
