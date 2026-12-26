import { useCallback, useEffect, useRef, useState } from "react";
import type { Pont, Progres } from "../commun/contrat.ts";

declare global { interface Window { nexclean: Pont } }
export const appeler: Pont["appeler"] = (...a) => window.nexclean.appeler(...a);

const UNITES = ["octets", "Ko", "Mo", "Go", "To"];
export function taille(n: number): string {
  let i = 0;
  while (n >= 1024 && i < 4) { n /= 1024; i++; }
  return `${n.toLocaleString("fr-FR", { maximumFractionDigits: i && n < 100 ? 1 : 0 })} ${UNITES[i]}`;
}
export const nombre = (n: number) => n.toLocaleString("fr-FR");
export const s = (n: number, un: string, pl = un + "s") => `${nombre(n)} ${n > 1 ? pl : un}`;
export const duree = (ms: number) => (ms < 1000 ? "moins d'une seconde" : ms < 60_000 ? `${Math.round(ms / 1000)} s` : `${Math.floor(ms / 60_000)} min ${Math.round((ms % 60_000) / 1000)} s`);
export const jour = (t: number) => (t ? new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }) : "inconnue");
export const moment = (t: number) => (t ? new Date(t).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" }) : "jamais");
export const nomDe = (c: string) => c.split(/[\\/]/).filter(Boolean).at(-1) ?? c;
export const dossierDe = (c: string) => c.slice(0, Math.max(c.lastIndexOf("\\"), c.lastIndexOf("/")));

let minuteur = 0;
export function dire(texte: string, faux = false) {
  const m = document.getElementById("mot")!;
  m.textContent = texte;
  m.className = "vu" + (faux ? " faux" : "");
  clearTimeout(minuteur);
  minuteur = window.setTimeout(() => { m.className = ""; }, faux ? 6500 : 3000);
}

// Un resultat d'analyse reste la quand on change de page
const garde = new Map<string, unknown>(), abonnes = new Map<string, Set<() => void>>();
export function useGarde<T>(cle: string, depart: T): [T, (v: T | ((a: T) => T)) => void] {
  const [, rafraichir] = useState(0);
  useEffect(() => { const f = () => rafraichir((n) => n + 1), l = abonnes.get(cle) ?? new Set(); abonnes.set(cle, l.add(f)); return () => void l.delete(f); }, [cle]);
  const v = (garde.has(cle) ? garde.get(cle) : depart) as T;
  const mettre = useCallback((x: T | ((a: T) => T)) => { garde.set(cle, typeof x === "function" ? (x as (a: T) => T)((garde.has(cle) ? garde.get(cle) : depart) as T) : x); abonnes.get(cle)?.forEach((f) => f()); }, [cle]); // eslint-disable-line
  return [v, mettre];
}

// useAction lance une demande, empeche le double clic et montre l'erreur
export function useAction(cle: string) {
  const [occupe, mettre] = useGarde("occupe:" + cle, false);
  const lancer = useCallback(async <T,>(f: () => Promise<T>): Promise<T | undefined> => {
    if (garde.get("occupe:" + cle)) return;
    mettre(true);
    try { return await f(); } catch (e) { const m = e instanceof Error ? e.message : String(e); dire(m, m !== "Analyse arrêtée"); } finally { mettre(false); }
  }, [cle, mettre]);
  return [occupe, lancer] as const;
}
export function useProgres(tache: string): Progres | null {
  const [p, mettre] = useState<Progres | null>(null);
  useEffect(() => window.nexclean.surProgres((x) => { if (x.tache === tache) mettre(x); }), [tache]);
  return p;
}
export function useChargement<T>(f: () => Promise<T>): [T | null, () => Promise<void>, string] {
  const [v, mettre] = useState<T | null>(null), [erreur, rater] = useState(""), g = useRef(f);
  g.current = f;
  const charger = useCallback(async () => { try { mettre(await g.current()); rater(""); } catch (e) { rater(e instanceof Error ? e.message : String(e)); } }, []);
  useEffect(() => { void charger(); }, [charger]);
  return [v, charger, erreur];
}
