import { Copy, Trash2 } from "lucide-react";
import { useState } from "react";
import type { AnalyseDoublons, Bilan as TBilan } from "../../commun/contrat.ts";
import { Avance, Bilan, Bouton, Carte, ChoixDossiers, confirmer, Fichier, Pastille, Tete, Vide } from "../composants.tsx";
import { appeler, jour, nomDe, s, taille, useAction, useGarde } from "../outils.ts";

export function Doublons() {
  const [racines, changer] = useGarde<string[]>("doublons:racines", []), [a, garder] = useGarde<AnalyseDoublons | null>("doublons", null), [jeter, choisir] = useGarde<Set<number>>("doublons:choix", new Set()), [b, finir] = useGarde<TBilan | null>("doublons:bilan", null), [occupe, lancer] = useAction("doublons"), [n, montrer] = useState(40);
  const analyser = () => void lancer(async () => { finir(null); const r = await appeler("doublons.analyser", { racines }); garder(r); choisir(new Set()); montrer(40); });
  const total = a?.groupes.reduce((t, g) => t + g.taille * g.copies.filter((c) => jeter.has(c.id)).length, 0) ?? 0;
  // On ne peut jamais cocher la derniere copie d'un groupe
  const basculer = (g: AnalyseDoublons["groupes"][0], id: number) => { const x = new Set(jeter); if (x.has(id)) x.delete(id); else if (g.copies.filter((c) => !x.has(c.id)).length > 1) x.add(id); choisir(x); };
  const supprimer = async () => {
    if (!(await confirmer({ titre: `Mettre ${s(jeter.size, "copie")} à la corbeille ?`, texte: `${taille(total)} en tout. NexClean relit chaque fichier pour vérifier qu'une copie identique reste en place.`, oui: "Mettre à la corbeille", danger: true }))) return;
    await lancer(async () => {
      const ids = [...jeter], r = await appeler("doublons.supprimer", { analyse: a!.analyse, copies: ids }), restes = new Set(r.ignores.map((x) => x.chemin));
      finir(r); choisir(new Set());
      garder({ ...a!, groupes: a!.groupes.map((g) => ({ ...g, copies: g.copies.filter((c) => !ids.includes(c.id) || restes.has(c.chemin)) })).filter((g) => g.copies.length > 1) });
    });
  };
  return (
    <div>
      <Tete titre="Doublons">Deux fichiers sont des doublons seulement si tout leur contenu est identique. Le nom et la date ne comptent pas.</Tete>
      <Carte titre="Où chercher" classe="" droite={<Bouton genre="fort" Icone={Copy} disabled={occupe || !racines.length} onClick={analyser}>Chercher les doublons</Bouton>}><ChoixDossiers choisis={racines} changer={changer} /></Carte>
      <div style={{ height: 14 }} />
      {b && <Bilan b={b} verbe={["mis à la corbeille", "mis à la corbeille"]} fermer={() => finir(null)} />}
      {occupe && <Avance tache="doublons" texte={a && jeter.size ? "Vérification puis mise à la corbeille" : "Recherche des doublons"} />}
      {a && !occupe && (a.groupes.length ? <>
        <Carte titre={`${s(a.groupes.length, "groupe")}, ${taille(a.gaspille)} en trop`} corps={false} droite={<><Bouton genre="petit" onClick={() => choisir(new Set(a.groupes.flatMap((g) => g.copies.filter((c) => !c.garder).map((c) => c.id))))}>Cocher les copies en trop</Bouton><Bouton genre="petit nu" onClick={() => choisir(new Set())}>Tout décocher</Bouton></>}>
          <div style={{ height: 10 }} />
          {a.groupes.slice(0, n).map((g) => <div className="groupe" key={g.id}><header><b className="coupe">{nomDe(g.copies[0]!.chemin)}</b><span className="gris">{s(g.copies.length, "copie")} de {taille(g.taille)}</span></header>
            {g.copies.map((c) => <label className="copie" key={c.id}><input type="checkbox" checked={jeter.has(c.id)} onChange={() => basculer(g, c.id)} /><span className="mono coupe" title={c.chemin}>{c.chemin}</span>{c.garder && !jeter.has(c.id) && <Pastille niveau="bon">À garder</Pastille>}<span className="gris">{jour(c.modifie)}</span><Fichier chemin={c.chemin} /></label>)}</div>)}
          {n < a.groupes.length && <div className="corps"><Bouton onClick={() => montrer(n + 60)}>Voir plus de groupes</Bouton></div>}
        </Carte>
        <div className="pied"><p><b>{taille(total)}</b> <span className="gris">avec {s(jeter.size, "copie cochée", "copies cochées")}</span></p><Bouton genre="danger" Icone={Trash2} disabled={!jeter.size} onClick={() => void supprimer()}>Mettre à la corbeille</Bouton></div>
      </> : <Carte><Vide Icone={Copy} titre="Aucun doublon">{s(a.examines, "fichier comparé", "fichiers comparés")}. Les plus petits sont ignorés, tu peux changer la taille minimum dans Réglages.</Vide></Carte>)}
      {a && a.enLigne > 0 && <p className="gris" style={{ marginTop: 12 }}>{s(a.enLigne, "fichier OneDrive ignoré", "fichiers OneDrive ignorés")} : {a.enLigne > 1 ? "ils ne sont" : "il n'est"} pas sur ce PC.</p>}
    </div>
  );
}
