import { History, Undo2 } from "lucide-react";
import { useState } from "react";
import { Bouton, Carte, confirmer, Tete, Vide } from "../composants.tsx";
import { appeler, dire, moment, s, taille, useAction, useChargement } from "../outils.ts";

export function Historique() {
  const [l, recharger] = useChargement(() => appeler("historique.lister")), [ouvert, ouvrir] = useState(0), [occupe, lancer] = useAction("historique");
  const libere = l?.filter((o) => ["nettoyage", "doublons", "disque"].includes(o.module)).reduce((t, o) => t + o.taille, 0) ?? 0;
  return (
    <div>
      <Tete titre="Historique" actions={l && l.length > 0 && <Bouton disabled={occupe} onClick={() => void lancer(async () => { if (await confirmer({ titre: "Effacer l'historique ?", texte: "Tes fichiers ne bougent pas, mais tu ne pourras plus annuler les rangements passés.", oui: "Effacer", danger: true })) { await appeler("historique.effacer"); await recharger(); } })}>Effacer</Bouton>}>Tout ce que NexClean a changé sur ce PC{libere > 0 && `, soit ${taille(libere)} supprimés ou mis à la corbeille`}.</Tete>
      <Carte corps={false}>{!l ? null : !l.length ? <Vide Icone={History} titre="Rien pour l'instant">Chaque nettoyage, rangement et désinstallation sera noté ici.</Vide> : l.map((o) => <div key={o.id} style={{ borderTop: "1px solid var(--bord)" }}><div className="ligne" style={{ border: 0 }}><div className="n"><div className="coupe" style={{ fontWeight: 560 }}>{o.titre}{o.annulee && <span className="gris"> (annulé)</span>}</div><small>{moment(o.quand)}, {s(o.nombre, "élément")}{o.taille > 0 && `, ${taille(o.taille)}`}</small></div>
        {o.annulable && !o.annulee && <Bouton genre="petit" Icone={Undo2} disabled={occupe} onClick={() => void lancer(async () => { const b = await appeler("historique.annuler", { id: o.id }); dire(b.ignores.length ? `${s(b.nombre, "fichier remis", "fichiers remis")}, ${b.ignores.length} impossible${b.ignores.length > 1 ? "s" : ""}` : `${s(b.nombre, "fichier remis", "fichiers remis")} en place`, b.ignores.length > 0); await recharger(); })}>Annuler</Bouton>}
        {o.details.length > 0 && <Bouton genre="petit nu" aria-expanded={ouvert === o.id} onClick={() => ouvrir(ouvert === o.id ? 0 : o.id)}>{ouvert === o.id ? "Fermer" : "Détails"}</Bouton>}</div>
        {ouvert === o.id && <div className="ignores" style={{ padding: "0 18px 14px", margin: 0 }}>{o.details.map((d, i) => <div key={i}><span className="mono casse">{d.chemin}</span>{d.vers && <span className="mono casse gris"> → {d.vers}</span>} <span className="gris">{d.raison}</span></div>)}</div>}</div>)}</Carte>
    </div>
  );
}
