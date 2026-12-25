// Une tache longue peut etre suivie et arretee
import type { Progres } from "../commun/contrat.ts";

const enCours = new Map<string, AbortController>();
let envoyer: (p: Progres) => void = () => {};
export const surProgres = (f: (p: Progres) => void) => { envoyer = f; };

export class Tache {
  readonly signal: AbortSignal;
  private dernier = 0;
  readonly debut = Date.now();
  constructor(readonly nom: string) {
    if (enCours.has(nom)) throw new Error("Cette analyse est déjà en cours");
    const c = new AbortController();
    enCours.set(nom, c);
    this.signal = c.signal;
  }
  // dire envoie l'avancement, 12 fois par seconde au maximum
  dire(texte: string, fait = 0, total = 0, force = false) {
    const t = Date.now();
    if (!force && t - this.dernier < 80) return;
    this.dernier = t;
    envoyer({ tache: this.nom, texte, fait, total });
  }
  verifier() { if (this.signal.aborted) throw new Error("Analyse arrêtée"); }
  finir() { enCours.delete(this.nom); }
}
export const arreter = (nom: string) => enCours.get(nom)?.abort();

export async function avecTache<T>(nom: string, f: (t: Tache) => Promise<T>): Promise<T> {
  const t = new Tache(nom);
  try { return await f(t); } finally { t.finir(); }
}

// enParallele traite une liste avec un nombre limite d'ouvriers
export async function enParallele<T>(liste: T[], ouvriers: number, f: (x: T, i: number) => Promise<void>) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(ouvriers, liste.length) }, async () => { while (i < liste.length) { const k = i++; await f(liste[k]!, k); } }));
}
