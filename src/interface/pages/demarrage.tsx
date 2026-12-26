import { ExternalLink, Rocket } from "lucide-react";
import type { Lancement } from "../../commun/contrat.ts";
import { Bouton, Carte, Pastille, Tete, Vide } from "../composants.tsx";
import { appeler, dire, s, useAction, useChargement } from "../outils.ts";

export function Demarrage() {
  const [l, recharger, erreur] = useChargement(() => appeler("demarrage.lister")), [occupe, lancer] = useAction("demarrage"), actifs = l?.filter((x) => x.actif).length ?? 0;
  const changer = (x: Lancement) => void lancer(async () => { await appeler("demarrage.changer", { id: x.id, actif: !x.actif }); dire(`${x.nom} ${x.actif ? "ne se lancera plus" : "se lancera"} avec Windows`); await recharger(); });
  const ouvrir = () => void appeler("outil", "gestionnaire").catch((e: Error) => dire(e.message, true));
  const bloc = (titre: string, v: Lancement[], note?: string) => v.length > 0 && <Carte titre={titre} corps={false} classe="bloc" droite={note && <Bouton genre="petit" Icone={ExternalLink} onClick={ouvrir}>Gestionnaire des tâches</Bouton>}>{note && <p className="gris" style={{ padding: "4px 18px 12px" }}>{note}</p>}{!note && <div style={{ height: 10 }} />}{v.map((x) => <div className="ligne" key={x.id}><div className="n"><div style={{ display: "flex", gap: 10, alignItems: "center" }}><b className="coupe" style={{ fontWeight: 560 }}>{x.nom}</b>{!x.existe && <Pastille niveau="attention">Fichier introuvable</Pastille>}{x.signature === "NotSigned" && <Pastille niveau="info">Sans signature</Pastille>}</div><small className="coupe" title={x.commande}>{x.editeur || "Éditeur inconnu"} · {x.source}</small></div><small className="mono coupe" style={{ maxWidth: "38%" }} title={x.fichier}>{x.fichier}</small><input type="checkbox" role="switch" className="bascule" aria-label={`${x.nom} au démarrage`} checked={x.actif} disabled={!x.modifiable || occupe} onChange={() => changer(x)} /></div>)}</Carte>;
  return (
    <div>
      <Tete titre="Démarrage">{l ? `${s(actifs, "programme")} ${actifs > 1 ? "se lancent" : "se lance"} avec Windows. Couper un programme ne le supprime pas : il démarrera quand tu l'ouvriras toi-même.` : "Lecture des programmes lancés avec Windows."}</Tete>
      {!l && <Carte><Vide Icone={Rocket} titre={erreur ? "Liste indisponible" : "Lecture en cours"}>{erreur}</Vide></Carte>}
      {l && !l.length && <Carte><Vide Icone={Rocket} titre="Rien au démarrage">Aucun programme ne se lance avec ton compte.</Vide></Carte>}
      {l && <div style={{ display: "grid", gap: 14 }}>{bloc("Avec ton compte", l.filter((x) => x.modifiable))}{bloc("Pour tout le PC", l.filter((x) => !x.modifiable), "Changer ceux-ci demande les droits administrateur. NexClean ne les prend pas : passe par Windows.")}</div>}
    </div>
  );
}
