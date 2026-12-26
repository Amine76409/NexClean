import { AppWindow, ExternalLink, RefreshCw, Search } from "lucide-react";
import { useMemo, useState } from "react";
import type { Logiciel } from "../../commun/contrat.ts";
import { Bouton, Carte, confirmer, Tete, Vide } from "../composants.tsx";
import { appeler, dire, jour, s, taille, useAction, useChargement } from "../outils.ts";

type Tri = "taille" | "nom" | "date";
export function Logiciels() {
  const [l, recharger, erreur] = useChargement(() => appeler("logiciels.lister")), [q, chercher] = useState(""), [tri, trier] = useState<Tri>("taille"), [occupe, lancer] = useAction("logiciels");
  const vus = useMemo(() => (l ?? []).filter((x) => `${x.nom} ${x.editeur}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => (tri === "taille" ? b.taille - a.taille : tri === "date" ? b.installe - a.installe : 0) || a.nom.localeCompare(b.nom)), [l, q, tri]);
  const retirer = async (x: Logiciel) => {
    if (!(await confirmer({ titre: `Désinstaller ${x.nom} ?`, texte: x.portee === "store" ? "L'application du Store sera retirée tout de suite, avec ses données." : "Son propre programme de désinstallation va s'ouvrir. Suis ses étapes, puis actualise la liste.", oui: "Désinstaller", danger: true }))) return;
    await lancer(async () => { await appeler("logiciels.desinstaller", { id: x.id }); dire(x.portee === "store" ? "Application retirée" : "Désinstallation ouverte"); await recharger(); });
  };
  return (
    <div>
      <Tete titre="Logiciels" actions={<><Bouton Icone={RefreshCw} disabled={occupe} onClick={() => void recharger()}>Actualiser</Bouton><Bouton Icone={ExternalLink} onClick={() => void appeler("outil", "applications").catch((e: Error) => dire(e.message, true))}>Paramètres Windows</Bouton></>}>{l ? `${s(l.length, "logiciel")}. La taille est celle que chaque logiciel déclare à Windows, elle manque parfois.` : "Lecture des logiciels installés."}</Tete>
      <Carte corps={false}><div className="ligne"><Search size={17} className="gris" aria-hidden /><input style={{ flex: 1 }} type="search" placeholder="Chercher un logiciel ou un éditeur" value={q} onChange={(e) => chercher(e.target.value)} /><select style={{ width: 190 }} aria-label="Trier" value={tri} onChange={(e) => trier(e.target.value as Tri)}><option value="taille">Les plus gros</option><option value="date">Les plus récents</option><option value="nom">Par nom</option></select></div>
        {!l ? <Vide Icone={AppWindow} titre={erreur ? "Liste indisponible" : "Lecture en cours"}>{erreur}</Vide> : !vus.length ? <Vide Icone={AppWindow} titre="Aucun résultat" /> : vus.map((x) => <div className="ligne" key={x.id}><div className="n"><div className="coupe" style={{ fontWeight: 560 }}>{x.nom}</div><small className="coupe">{[x.editeur, x.version, x.portee === "store" && !/store/i.test(x.editeur) && "Microsoft Store"].filter(Boolean).join(" · ")}</small></div><small style={{ width: 110 }}>{x.installe ? jour(x.installe) : ""}</small><span className="t" style={{ width: 84, textAlign: "right" }}>{x.taille ? taille(x.taille) : "—"}</span><Bouton genre="petit" disabled={!x.desinstallable || occupe} title={x.desinstallable ? undefined : "Ce logiciel n'a pas donné de moyen de le désinstaller"} onClick={() => void retirer(x)}>Désinstaller</Bouton></div>)}</Carte>
    </div>
  );
}
