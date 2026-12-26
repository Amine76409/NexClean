import { ExternalLink, ScanSearch, ShieldCheck } from "lucide-react";
import type { AnalyseSuspects, Verdict } from "../../commun/contrat.ts";
import { Avance, Bouton, Carte, confirmer, Fichier, Pastille, Tete, Vide } from "../composants.tsx";
import { appeler, dire, dossierDe, moment, nomDe, s, useAction, useChargement, useGarde } from "../outils.ts";

export function Antivirus() {
  const [d, recharger, erreur] = useChargement(() => appeler("antivirus.etat")), [v, juger] = useGarde<Verdict | null>("antivirus:rapide", null), [a, garder] = useGarde<AnalyseSuspects | null>("suspects", null), [verdicts, noter] = useGarde<Record<string, Verdict>>("suspects:verdicts", {}), [scan, lancer] = useAction("antivirus"), [cherche, chercher] = useAction("suspects");
  const verifier = (chemin: string, quarantaine = false) => void lancer(async () => {
    if (quarantaine && !(await confirmer({ titre: "Laisser Defender s'en occuper ?", texte: `${nomDe(chemin)} sera mis en quarantaine par Microsoft Defender.`, oui: "Mettre en quarantaine", danger: true }))) return;
    const r = await appeler("antivirus.fichier", { chemin, quarantaine });
    noter((x) => ({ ...x, [chemin]: r }));
    if (quarantaine) { dire(r.detail, r.resultat !== "propre"); void recharger(); }
  });
  const etat = !d ? null : d.disponible && d.actif && d.tempsReel ? "bon" : d.disponible && d.actif ? "attention" : "inconnu";
  return (
    <div>
      <Tete titre="Antivirus" actions={<Bouton Icone={ExternalLink} onClick={() => void appeler("outil", "defender").catch((e: Error) => dire(e.message, true))}>Sécurité Windows</Bouton>}>C'est Microsoft Defender qui décide si un fichier est dangereux. NexClean le pilote et ajoute ses propres indices.</Tete>
      <div className="grille"><Carte classe="g7" titre="Microsoft Defender" droite={<Bouton genre="fort" Icone={ShieldCheck} disabled={scan || !d?.disponible || !d.actif} onClick={() => void lancer(async () => { juger(null); juger(await appeler("antivirus.rapide")); void recharger(); })}>Analyse rapide</Bouton>}>
        {!d ? <p className="gris">{erreur || "Defender répond…"}</p> : <><p style={{ display: "flex", gap: 10, alignItems: "center", fontWeight: 560, marginBottom: 12 }}><span className={"pt " + etat} />{d.raison ?? (d.tempsReel ? "Protection en temps réel active" : "Protection en temps réel coupée")}</p>
          {d.disponible && <dl><dt>Dernière analyse rapide</dt><dd>{moment(d.derniereRapide)}</dd><dt>Dernière analyse complète</dt><dd>{moment(d.derniereComplete)}</dd><dt>Définitions</dt><dd>{d.signatures || "inconnues"}{d.signatures && (d.ageSignatures ? `, ${s(d.ageSignatures, "jour")}` : ", à jour")}</dd></dl>}</>}
        {v && <p style={{ marginTop: 14 }}><b>{v.resultat === "propre" ? "Rien trouvé." : v.menace ?? "Pas terminé."}</b> <span className="gris">{v.detail}</span></p>}</Carte>
        <Carte classe="g5" titre="Menaces déjà vues par Defender" corps={false}><div style={{ height: 10 }} />{d?.historique.length ? <div style={{ maxHeight: 230, overflow: "auto" }}>{d.historique.map((h, i) => <div className="ligne" key={i}><span className={"pt " + (h.reussi ? "bon" : "grave")} /><div className="n"><div className="coupe">{h.nom || "Menace"}</div><small className="coupe" title={h.fichier}>{h.fichier}</small></div><small>{moment(h.quand)}</small></div>)}</div> : <p className="gris corps">Aucune menace dans son historique.</p>}</Carte></div>
      {scan && <div style={{ marginBottom: 14 }}><Avance tache="antivirus" texte="Defender analyse" /></div>}
      <Carte corps={false} titre="Fichiers à regarder" droite={<Bouton Icone={ScanSearch} disabled={cherche} onClick={() => void chercher(async () => { garder(await appeler("antivirus.suspects")); noter({}); })}>{a ? "Chercher à nouveau" : "Chercher"}</Bouton>}>
        {cherche ? <div style={{ padding: 14 }}><Avance tache="suspects" texte="Lecture de Téléchargements, Bureau, Temp et Démarrage" /></div> : !a ? <Vide Icone={ScanSearch} titre="Cherche les fichiers louches">Doubles extensions, faux types, scripts qui se cachent et programmes sans signature. Un indice ne veut pas dire virus.</Vide> : !a.suspects.length ? <Vide Icone={ShieldCheck} titre="Rien de louche">{s(a.examines, "fichier lu", "fichiers lus")}, aucun indice trouvé.</Vide> : <><div style={{ height: 10 }} />{a.suspects.map((x) => { const r = verdicts[x.chemin]; return <div className="ligne" key={x.id}><Pastille niveau={x.niveau}>{{ danger: "Danger", attention: "Prudence", info: "Info" }[x.niveau]}</Pastille><div className="n"><div className="coupe">{nomDe(x.chemin)}</div><small className="coupe" title={x.chemin}>{x.raisons.join(", ")} · {dossierDe(x.chemin)}</small></div>{r && <span className={r.resultat === "menace" ? "puce danger-pt" : "gris"} title={r.detail}>{r.menace ?? { propre: "Defender : rien", erreur: "Pas de réponse", indisponible: "Indisponible", menace: "Menace" }[r.resultat]}</span>}<Fichier chemin={x.chemin} />{r?.resultat === "menace" ? <Bouton genre="petit danger" disabled={scan} onClick={() => verifier(x.chemin, true)}>Quarantaine</Bouton> : <Bouton genre="petit" disabled={scan} onClick={() => verifier(x.chemin)}>Analyser</Bouton>}</div>; })}</>}
      </Carte>
    </div>
  );
}
