import { Bot, Copy, FileText, FolderTree, HardDrive, ScanSearch, Sparkles } from "lucide-react";
import type { AnalyseNettoyage, Page } from "../../commun/contrat.ts";
import { Bouton, Carte } from "../composants.tsx";
import { appeler, dire, nomDe, taille, useAction, useChargement, useGarde } from "../outils.ts";

const RACCOURCIS: [Page, typeof Copy, string, string][] = [
  ["disque", HardDrive, "Voir ce qui prend de la place", "Une carte de ton disque, bloc par bloc"],
  ["doublons", Copy, "Retrouver les doublons", "Comparés octet par octet, jamais au nom"],
  ["rangement", FolderTree, "Ranger un dossier", "Un plan d'abord, une annulation après"],
  ["inspecteur", ScanSearch, "Inspecter un fichier", "Sécurité, métadonnées et présentation"],
  ["assistant", Bot, "Poser une question", "Réponses basées sur l'état réel de ce PC"],
];
export function Accueil({ aller }: { aller: (p: Page) => void }) {
  const [x, , erreur] = useChargement(() => appeler("sante.lire")), [n] = useGarde<AnalyseNettoyage | null>("nettoyage", null), [occupe, lancer] = useAction("rapport");
  if (!x) return <div className="gris">{erreur || "Lecture de l'état du PC…"}</div>;
  const d = x.disques[0], sur = n?.categories.filter((c) => c.prudence === "sur").reduce((t, c) => t + c.taille, 0) ?? 0;
  const N = 400, pris = d ? Math.round((1 - d.libre / d.total) * N) : 0, lib = d && sur ? Math.max(1, Math.round((sur / d.total) * N)) : 0, plein = d && d.libre / d.total < 0.05;
  return (
    <div>
      {d && <section className="carte mur" style={{ marginBottom: 14 }}>
        <div><p className="gris">Disque {d.lettre.replace("\\", "")}{d.nom && `, ${d.nom}`}</p><h1>{taille(d.libre)} libres</h1>
          <p className="gris">sur {taille(d.total)}. {sur ? `NexClean peut enlever ${taille(sur)} sans risque.` : "Lance une analyse pour voir ce que tu peux enlever."}</p>
          <div className="actions"><Bouton genre="fort" Icone={Sparkles} onClick={() => aller("nettoyage")}>{n ? "Voir le nettoyage" : "Analyser mon PC"}</Bouton><Bouton Icone={FileText} disabled={occupe} onClick={() => void lancer(async () => { const f = await appeler("rapport.pdf"); if (f) dire("Rapport enregistré : " + nomDe(f)); })}>Rapport PDF</Bouton></div></div>
        <div><div className="mosaique" role="img" aria-label={`${Math.round((pris / N) * 100)} % du disque est utilisé`}>{Array.from({ length: N }, (_, i) => <i key={i} className={i < pris - lib ? (plein ? "r" : "p") : i < pris ? "l" : ""} />)}</div>
          <div className="legende"><span><i style={{ ["--c" as string]: plein ? "var(--rouge)" : "#3c6fb4" }} />Utilisé</span>{lib > 0 && <span><i style={{ ["--c" as string]: "var(--accent)" }} />À nettoyer sans risque</span>}<span><i style={{ ["--c" as string]: "#1a283d" }} />Libre</span><span>Un carré représente {taille(d.total / N)}</span></div></div>
      </section>}
      <section className="carte faits" style={{ marginBottom: 14, overflow: "hidden" }}>{x.points.map((p) => { const c = <><b><span className={"pt " + p.niveau} />{p.titre}</b><small>{p.texte}</small></>; return p.page ? <button type="button" key={p.id} onClick={() => aller(p.page!)}>{c}</button> : <div key={p.id}>{c}</div>; })}</section>
      <div className="grille">{RACCOURCIS.map(([p, I, t, y], i) => <button type="button" key={p} className={`carte lancer ${i < 2 ? "g6" : "g4"}`} onClick={() => aller(p)}><I aria-hidden /><div><b>{t}</b><small>{y}</small></div></button>)}</div>
      <Carte><dl><dt>Système</dt><dd>{x.systeme.nom} ({x.systeme.version})</dd><dt>Processeur</dt><dd>{x.systeme.processeur}</dd><dt>Mémoire</dt><dd>{taille(x.systeme.memoireLibre)} libres sur {taille(x.systeme.memoire)}</dd></dl></Carte>
    </div>
  );
}
