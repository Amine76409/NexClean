import { RefreshCw, Sparkles } from "lucide-react";
import { useState } from "react";
import type { AnalyseNettoyage, Bilan as TBilan, Categorie, FichierVu } from "../../commun/contrat.ts";
import { Avance, Bilan, Bouton, Carte, confirmer, Pastille, Tete, Vide } from "../composants.tsx";
import { appeler, s, taille, useAction, useGarde } from "../outils.ts";

function Ligne({ c, analyse, coche, cocher }: { c: Categorie; analyse: string; coche: boolean; cocher: () => void }) {
  const [l, voir] = useState<FichierVu[] | null>(null);
  const suite = async () => voir([...(l ?? []), ...(await appeler("nettoyage.voir", { analyse, categorie: c.id, debut: l?.length ?? 0 }))]);
  return (
    <div className="cat">
      <input type="checkbox" id={"c-" + c.id} checked={coche} disabled={!c.nombre} onChange={cocher} />
      <label htmlFor={"c-" + c.id} style={{ display: "flex", gap: 10, alignItems: "center", cursor: "pointer" }}><h2>{c.nom}</h2>{c.prudence === "verifier" && <Pastille niveau="attention">À vérifier</Pastille>}{c.vers === "corbeille" && <Pastille niveau="info">Vers la corbeille</Pastille>}</label>
      <span className="t">{c.nombre ? taille(c.taille) : "Rien"}</span>
      <p>{c.explication} {c.note}</p>
      {c.nombre > 0 && <div className="plus">{l ? <div className="fichiers">{l.map((f) => <div key={f.id}><span className="mono coupe" style={{ flex: 1 }} title={f.chemin}>{f.chemin}</span><span className="mono gris">{taille(f.taille)}</span></div>)}{l.length < c.nombre && <div><Bouton genre="petit nu" onClick={() => void suite()}>Voir la suite ({s(c.nombre - l.length, "fichier")})</Bouton></div>}</div> : c.id !== "corbeille" ? <Bouton genre="petit nu" style={{ marginLeft: -10 }} onClick={() => void suite()}>{c.nombre > 1 ? `Voir les ${s(c.nombre, "fichier")}` : "Voir le fichier"}</Bouton> : <span className="gris">{s(c.nombre, "élément")}</span>}</div>}
    </div>
  );
}
export function Nettoyage() {
  const [a, garder] = useGarde<AnalyseNettoyage | null>("nettoyage", null), [choix, choisir] = useGarde<string[]>("nettoyage:choix", []), [b, finir] = useGarde<TBilan | null>("nettoyage:bilan", null), [occupe, lancer] = useAction("nettoyage"), [etape, dire] = useGarde("nettoyage:etape", "");
  const analyser = async () => { const r = await appeler("nettoyage.analyser"); garder(r); choisir(r.categories.filter((c) => c.prudence === "sur" && c.nombre).map((c) => c.id)); };
  const pris = a?.categories.filter((c) => choix.includes(c.id) && c.nombre) ?? [], total = pris.reduce((t, c) => t + c.taille, 0);
  const nettoyer = async () => {
    const def = pris.filter((c) => c.vers === "supprimer");
    if (!(await confirmer({ titre: `Nettoyer ${taille(total)} ?`, texte: `${pris.map((c) => c.nom).join(", ")}.\n\n${def.length ? "Ces fichiers sont supprimés pour de bon, sauf les vieux installateurs qui vont à la corbeille." : "Les fichiers vont à la corbeille."} Chacun est vérifié une dernière fois juste avant.`, oui: "Nettoyer", danger: choix.includes("corbeille") }))) return;
    await lancer(async () => { dire("Nettoyage en cours"); finir(await appeler("nettoyage.nettoyer", { analyse: a!.analyse, categories: pris.map((c) => c.id) })); dire("Nouvelle analyse"); await analyser(); });
  };
  return (
    <div>
      <Tete titre="Nettoyage" actions={a && <Bouton Icone={RefreshCw} disabled={occupe} onClick={() => void lancer(async () => { dire("Analyse en cours"); finir(null); await analyser(); })}>Analyser à nouveau</Bouton>}>NexClean cherche seulement dans des endroits connus. Tu vois chaque fichier avant de décider, et tes documents ne sont jamais proposés.</Tete>
      {b && <Bilan b={b} verbe={["nettoyé", "nettoyés"]} fermer={() => finir(null)} />}
      {occupe && <Avance tache="nettoyage" texte={etape} />}
      {!a && !occupe && <Carte><Vide Icone={Sparkles} titre="Prêt à chercher" action={<Bouton genre="fort" onClick={() => void lancer(async () => { dire("Analyse en cours"); await analyser(); })}>Lancer l'analyse</Bouton>}>Fichiers temporaires, caches, rapports de plantage et vieux installateurs. L'analyse ne supprime rien.</Vide></Carte>}
      {a && !occupe && <><Carte corps={false}>{a.categories.map((c) => <Ligne key={a.analyse + c.id} c={c} analyse={a.analyse} coche={choix.includes(c.id) && c.nombre > 0} cocher={() => choisir(choix.includes(c.id) ? choix.filter((x) => x !== c.id) : [...choix, c.id])} />)}</Carte>
        <div className="pied"><p><b>{taille(total)}</b> <span className="gris">dans {s(pris.length, "catégorie")}</span></p><Bouton genre="fort" Icone={Sparkles} disabled={!total} onClick={() => void nettoyer()}>Nettoyer</Bouton></div></>}
    </div>
  );
}
