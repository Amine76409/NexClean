import { FolderTree, Undo2 } from "lucide-react";
import type { Bilan as TBilan, Methode, Plan } from "../../commun/contrat.ts";
import { Avance, Bilan, Bouton, Carte, ChoixDossiers, Onglets, Tete, Vide } from "../composants.tsx";
import { appeler, dire, s, useAction, useGarde } from "../outils.ts";

export function Rangement() {
  const [racine, choisir] = useGarde("rangement:racine", ""), [methode, changer] = useGarde<Methode>("rangement:methode", "type"), [p, garder] = useGarde<Plan | null>("rangement", null), [non, exclure] = useGarde<Set<string>>("rangement:non", new Set()), [b, finir] = useGarde<TBilan | null>("rangement:bilan", null), [occupe, lancer] = useAction("rangement");
  const prevoir = (r: string, m: Methode) => { if (r) void lancer(async () => { finir(null); garder(null); garder(await appeler("rangement.prevoir", { racine: r, methode: m })); exclure(new Set()); }); };
  const dossiers = new Map<string, Plan["deplacements"]>();
  for (const d of p?.deplacements ?? []) dossiers.set(d.dossier, [...(dossiers.get(d.dossier) ?? []), d]);
  const ids = p?.deplacements.filter((d) => !non.has(d.dossier)).map((d) => d.id) ?? [];
  const annuler = () => void lancer(async () => { const o = (await appeler("historique.lister")).find((x) => x.annulable && !x.annulee); if (!o) throw new Error("Rien à annuler"); const r = await appeler("historique.annuler", { id: o.id }); finir(null); dire(`${s(r.nombre, "fichier remis", "fichiers remis")} à sa place`.replace("fichiers remis à sa", "fichiers remis à leur")); });
  return (
    <div>
      <Tete titre="Rangement">Seuls les fichiers posés directement dans le dossier sont rangés. Les sous-dossiers, les raccourcis et les téléchargements en cours ne bougent pas.</Tete>
      <Carte titre="Quel dossier ranger ?" droite={<Onglets choix={{ type: "Par type", date: "Par mois", "type-date": "Type puis année" }} actif={methode} changer={(m) => { changer(m); prevoir(racine, m); }} />}><ChoixDossiers seul choisis={racine ? [racine] : []} changer={([r]) => { choisir(r!); prevoir(r!, methode); }} /></Carte>
      <div style={{ height: 14 }} />
      {b && <><Bilan b={b} verbe="rangés" fermer={() => finir(null)} />{b.nombre > 0 && <Bouton Icone={Undo2} disabled={occupe} onClick={annuler}>Annuler ce rangement</Bouton>}</>}
      {occupe && <Avance tache="rangement" texte="Rangement" />}
      {!racine && <Carte><Vide Icone={FolderTree} titre="Choisis un dossier">Téléchargements est souvent un bon début. NexClean te montre d'abord le résultat.</Vide></Carte>}
      {p && !occupe && !b && (p.deplacements.length ? <>
        <Carte titre="Voici ce que ça donnerait"><div className="vers">{[...dossiers].sort((x, y) => y[1].length - x[1].length).map(([d, l]) => <section key={d} style={{ opacity: non.has(d) ? 0.45 : 1 }}><header><input type="checkbox" aria-label={"Ranger dans " + d} checked={!non.has(d)} onChange={() => { const x = new Set(non); x.has(d) ? x.delete(d) : x.add(d); exclure(x); }} /><b className="coupe">{d}</b><span className="gris">{l.length}</span></header><ul>{l.slice(0, 60).map((x) => <li key={x.id} className="coupe" title={x.nom}>{x.nom}</li>)}{l.length > 60 && <li>et {l.length - 60} autres</li>}</ul></section>)}</div>
          {p.laisses.length > 0 && <details style={{ marginTop: 14 }}><summary>{s(p.laisses.length, "fichier laissé", "fichiers laissés")} en place</summary><div className="ignores">{p.laisses.map((x) => <div key={x.nom}>{x.nom} <span className="gris">{x.raison}</span></div>)}</div></details>}</Carte>
        <div className="pied"><p><b>{s(ids.length, "fichier")}</b> <span className="gris">à déplacer. Aucun fichier n'est écrasé, et tu pourras tout annuler.</span></p><Bouton genre="fort" Icone={FolderTree} disabled={!ids.length} onClick={() => void lancer(async () => { finir(await appeler("rangement.appliquer", { plan: p.plan, ids })); garder(null); })}>Ranger</Bouton></div>
      </> : <Carte><Vide Icone={FolderTree} titre="Déjà rangé">Il n'y a aucun fichier à déplacer dans ce dossier.</Vide></Carte>)}
    </div>
  );
}
