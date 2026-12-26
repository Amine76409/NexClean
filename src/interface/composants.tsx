import { CheckCircle2, Folder, FolderPlus, Square, type LucideIcon } from "lucide-react";
import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import type { Bilan as TBilan } from "../commun/contrat.ts";
import { appeler, nomDe, s, taille, useProgres } from "./outils.ts";

export function Bouton({ genre = "", Icone, children, ...p }: { genre?: string; Icone?: LucideIcon } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className={"b " + genre} {...p}>{Icone && <Icone aria-hidden />}{children}</button>;
}
export const Tete = ({ titre, children, actions }: { titre: string; children: ReactNode; actions?: ReactNode }) => (
  <div className="tete"><div><h1>{titre}</h1><p>{children}</p></div>{actions && <div className="actions">{actions}</div>}</div>
);
export const Carte = ({ titre, droite, classe = "", children, corps = true }: { titre?: ReactNode; droite?: ReactNode; classe?: string; children: ReactNode; corps?: boolean }) => (
  <section className={"carte " + classe}>{titre && <header><h2>{titre}</h2>{droite}</header>}{corps ? <div className="corps">{children}</div> : children}</section>
);
export const Vide = ({ Icone, titre, children, action }: { Icone: LucideIcon; titre: string; children?: ReactNode; action?: ReactNode }) => (
  <div className="vide"><Icone aria-hidden /><b>{titre}</b><p>{children}</p>{action}</div>
);
export function Avance({ tache, texte }: { tache: string; texte: string }) {
  const p = useProgres(tache), part = p?.total ? Math.min(100, (p.fait / p.total) * 100) : 0, precis = !!p?.total && tache !== "disque";
  return (
    <div className="carte avance" role="status">
      <div><p>{texte}</p>{tache === "disque" && p ? <span className="mono">{taille(p.fait)} · {s(p.total, "fichier")}</span> : precis && <span className="mono">{Math.round(part)} %</span>}
        <Bouton genre="petit" Icone={Square} onClick={() => void appeler("tache.arreter", { tache })}>Arrêter</Bouton></div>
      <div className={"jauge" + (precis ? "" : " flou")}><i style={precis ? { width: part + "%" } : undefined} /></div>
      <small className="gris mono coupe">{p?.texte ?? "Préparation"}</small>
    </div>
  );
}
export function Bilan({ b, verbe, fermer }: { b: TBilan; verbe: [string, string]; fermer: () => void }) {
  return (
    <div className="carte bilan" role="status"><CheckCircle2 aria-hidden />
      <div><b>{b.nombre ? `${s(b.nombre, "fichier")} ${verbe[b.nombre > 1 ? 1 : 0]}, ${taille(b.taille)}` : "Rien n'a été changé"}</b>
        {b.ignores.length > 0 && <details><summary>{s(b.ignores.length, "fichier laissé", "fichiers laissés")} en place</summary><div className="ignores">{b.ignores.slice(0, 300).map((x, i) => <div key={i}><span className="mono casse">{x.chemin}</span> <span className="gris">{x.raison}</span></div>)}</div></details>}</div>
      <Bouton genre="petit nu" onClick={fermer}>Fermer</Bouton></div>
  );
}
export const Pastille = ({ niveau, children }: { niveau: string; children: ReactNode }) => <span className={`puce ${niveau === "danger" ? "danger-pt" : niveau}`}>{children}</span>;
export function Onglets<T extends string>({ choix, actif, changer }: { choix: Record<T, string>; actif: T; changer: (v: T) => void }) {
  return <div className="onglets">{(Object.entries(choix) as [T, string][]).map(([k, t]) => <button type="button" key={k} aria-pressed={k === actif} onClick={() => changer(k)}>{t}</button>)}</div>;
}

// confirmer s'utilise comme une question : if (await confirmer(...))
type Question = { titre: string; texte: string; oui: string; danger?: boolean; rep: (v: boolean) => void };
let poser: (q: Question) => void = () => {};
export const confirmer = (q: Omit<Question, "rep">) => new Promise<boolean>((rep) => poser({ ...q, rep }));
export function Confirmation() {
  const [q, mettre] = useState<Question | null>(null);
  useEffect(() => { poser = mettre; }, []);
  if (!q) return null;
  const finir = (v: boolean) => { q.rep(v); mettre(null); };
  return (
    <dialog ref={(d) => { if (d && !d.open) d.showModal(); }} onCancel={(e) => { e.preventDefault(); finir(false); }} aria-labelledby="q">
      <h2 id="q">{q.titre}</h2><p>{q.texte}</p>
      <div className="actions"><Bouton autoFocus onClick={() => finir(false)}>Annuler</Bouton><Bouton genre={q.danger ? "danger" : "fort"} onClick={() => finir(true)}>{q.oui}</Bouton></div>
    </dialog>
  );
}

export function ChoixDossiers({ choisis, changer, seul }: { choisis: string[]; changer: (l: string[]) => void; seul?: boolean }) {
  const [connus, mettre] = useState<{ nom: string; chemin: string }[]>([]);
  useEffect(() => { void appeler("dossiers.connus").then(mettre); }, []);
  const tous = [...connus, ...choisis.filter((c) => !connus.some((k) => k.chemin === c)).map((c) => ({ nom: nomDe(c), chemin: c }))];
  return (
    <div className="dossiers">
      {tous.map((d) => { const oui = choisis.includes(d.chemin); return <button type="button" key={d.chemin} aria-pressed={oui} title={d.chemin} onClick={() => changer(seul ? [d.chemin] : oui ? choisis.filter((c) => c !== d.chemin) : [...choisis, d.chemin])}><Folder aria-hidden /><div className="coupe">{d.nom}<br /><small className="coupe">{d.chemin}</small></div></button>; })}
      <button type="button" onClick={async () => { const c = await appeler("choisir.dossier", { titre: "Choisir un dossier" }); if (c) changer(seul ? [c] : [...new Set([...choisis, c])]); }}><FolderPlus aria-hidden /><div>Autre dossier<br /><small>Parcourir ce PC</small></div></button>
    </div>
  );
}
export const Fichier = ({ chemin }: { chemin: string }) => <button type="button" className="b nu petit" title="Ouvrir le dossier" aria-label={"Ouvrir le dossier de " + nomDe(chemin)} onClick={(e) => { e.preventDefault(); void appeler("montrer", { chemin }); }}><Folder aria-hidden /></button>;
