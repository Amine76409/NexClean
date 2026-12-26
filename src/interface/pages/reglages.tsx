import { useEffect, useState, type ReactNode } from "react";
import type { InfosIA, Reglages as R } from "../../commun/contrat.ts";
import { Bouton, Carte, Tete } from "../composants.tsx";
import { appeler, dire, s, useAction } from "../outils.ts";

const Option = ({ titre, children, texte }: { titre: string; texte?: ReactNode; children: ReactNode }) => <div className="ligne"><div className="n"><b style={{ fontWeight: 560 }}>{titre}</b>{texte && <small style={{ maxWidth: "64ch" }}>{texte}</small>}</div>{children}</div>;
export function Reglages() {
  const [r, mettre] = useState<R | null>(null), [ia, infos] = useState<InfosIA | null>(null), [cle, ecrire] = useState(""), [liste, lister] = useState<string[]>([]), [occupe, lancer] = useAction("reglages");
  const lireIA = () => appeler("ia.infos").then(infos);
  useEffect(() => { void appeler("reglages.lire").then(mettre); void lireIA(); }, []);
  if (!r || !ia) return null;
  const garder = (n: R) => void lancer(async () => { try { mettre(await appeler("reglages.garder", n)); dire("Enregistré"); } catch (e) { mettre(await appeler("reglages.lire")); throw e; } });
  const nombre = (k: "ageTemporaires" | "ageTelechargements" | "tailleDoublons", unite: string) => <><input key={r[k]} type="number" aria-label={k} style={{ width: 96 }} defaultValue={r[k]} onBlur={(e) => { const v = Number(e.target.value); if (v !== r[k]) { garder({ ...r, [k]: v }); e.target.value = String(r[k]); } }} /><span className="gris" style={{ width: 48 }}>{unite}</span></>;
  const f = ia.fournisseurs.find((x) => x.id === r.ia.fournisseur) ?? ia.fournisseurs[0]!, avecCle = ia.cles[f.id], pose = (x: Partial<R["ia"]>) => garder({ ...r, ia: { ...r.ia, ...x } });
  return (
    <div style={{ maxWidth: 900, margin: 0 }}>
      <Tete titre="Réglages">Chaque changement est enregistré tout de suite.</Tete>
      <Carte titre="Nettoyage et doublons" corps={false}><div style={{ height: 8 }} />
        <Option titre="Garder les fichiers temporaires récents" texte="En dessous de cet âge, ils servent peut-être encore.">{nombre("ageTemporaires", "heures")}</Option>
        <Option titre="Un installateur est vieux après">{nombre("ageTelechargements", "jours")}</Option>
        <Option titre="Taille minimum d'un doublon" texte="Plus c'est petit, plus la recherche est longue.">{nombre("tailleDoublons", "Ko")}</Option>
        <Option titre="Dossiers ignorés par les doublons" texte="Un nom par ligne."><textarea key={r.exclusions.join()} rows={4} style={{ width: 250 }} aria-label="Dossiers ignorés" defaultValue={r.exclusions.join("\n")} onBlur={(e) => { const l = e.target.value.split("\n").map((x) => x.trim()).filter(Boolean); if (l.join() !== r.exclusions.join()) garder({ ...r, exclusions: l }); }} /></Option></Carte>
      <div style={{ height: 14 }} />
      <Carte titre="Assistant IA" corps={false}><div style={{ height: 8 }} />
        <Option titre="Activer l'IA" texte="Quand tu poses une question, l'état du PC et le titre des dernières opérations partent chez le fournisseur. Un document ne part que si tu cliques sur « Avis de l'IA »."><input type="checkbox" role="switch" className="bascule" aria-label="Activer l'IA" checked={r.ia.active} onChange={(e) => pose({ active: e.target.checked })} /></Option>
        <Option titre="Fournisseur" texte={<>{f.local ? "Tout reste sur ce PC. " : "Il te faut une clé. "}<button type="button" className="b nu petit" style={{ padding: 0, color: "var(--accent)" }} onClick={() => void appeler("lien", { adresse: f.cle })}>{f.local ? "Installer Ollama" : "Créer une clé"}</button></>}><select style={{ width: 250 }} aria-label="Fournisseur" value={f.id} onChange={(e) => { lister([]); pose({ fournisseur: e.target.value, modele: "", adresse: "" }); }}>{ia.fournisseurs.map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}</select></Option>
        {!f.local && <Option titre="Clé" texte="Chiffrée par Windows. Elle ne revient jamais dans cette page."><input type="password" autoComplete="off" style={{ width: 250 }} aria-label="Clé" placeholder={avecCle ? "Enregistrée" : "Colle ta clé"} value={cle} onChange={(e) => ecrire(e.target.value)} /><Bouton genre="petit" disabled={!cle.trim() && !avecCle} onClick={() => void lancer(async () => { await appeler("secret.garder", { nom: "ia_" + f.id, valeur: cle }); dire(cle.trim() ? "Clé chiffrée et enregistrée" : "Clé supprimée"); ecrire(""); await lireIA(); })}>{cle.trim() || !avecCle ? "Enregistrer" : "Supprimer"}</Bouton></Option>}
        <Option titre="Modèle"><input key={f.id + r.ia.modele} list="modeles" style={{ width: 250 }} aria-label="Modèle" placeholder="Clique sur Chercher" defaultValue={r.ia.modele} onBlur={(e) => { if (e.target.value.trim() !== r.ia.modele) pose({ modele: e.target.value }); }} /><datalist id="modeles">{liste.map((m) => <option key={m} value={m} />)}</datalist><Bouton genre="petit" disabled={occupe} onClick={() => void lancer(async () => { const l = await appeler("ia.modeles"); lister(l); dire(`${s(l.length, "modèle trouvé", "modèles trouvés")} : choisis dans la liste`); })}>Chercher</Bouton></Option></Carte>
      <div style={{ height: 14 }} />
      <Carte titre="Ce que NexClean ne fait jamais"><p className="gris">Il n'exécute pas un fichier inconnu. Il ne touche pas au dossier Windows ni aux programmes. Il ne demande pas les droits administrateur. Il ne supprime rien sans te l'avoir montré, et n'envoie rien sur Internet tant que l'IA est éteinte.</p></Carte>
    </div>
  );
}
