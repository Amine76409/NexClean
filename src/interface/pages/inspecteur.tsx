import { Bot, FileSearch, FileUp, ShieldCheck } from "lucide-react";
import { useState, type DragEvent } from "react";
import type { Inspection, Verdict } from "../../commun/contrat.ts";
import { Avance, Bouton, Carte, confirmer, Tete, Vide } from "../composants.tsx";
import { appeler, moment, taille, useAction, useGarde } from "../outils.ts";

export function Anneau({ note }: { note: number }) {
  const r = 46, p = 2 * Math.PI * r, c = note >= 75 ? "var(--vert)" : note >= 50 ? "var(--jaune)" : "var(--rouge)";
  return <div className="anneau" role="img" aria-label={`Note de présentation : ${note} sur 100`}><svg viewBox="0 0 104 104"><circle cx="52" cy="52" r={r} fill="none" stroke="var(--fond)" strokeWidth="8" /><circle cx="52" cy="52" r={r} fill="none" stroke={c} strokeWidth="8" strokeLinecap="round" strokeDasharray={`${(note / 100) * p} ${p}`} /></svg><div><b>{note}</b><small>sur 100</small></div></div>;
}
export function Inspecteur() {
  const [x, garder] = useGarde<Inspection | null>("inspecteur", null), [v, juger] = useGarde<Verdict | null>("inspecteur:verdict", null), [avis, lire] = useGarde("inspecteur:avis", ""), [occupe, lancer] = useAction("inspecteur"), [scan, analyser] = useAction("antivirus"), [ia, demander] = useAction("avis"), [sur, survoler] = useState(false);
  const ouvrir = (chemin: string | null) => { if (chemin) void lancer(async () => { const r = await appeler("inspecteur.lire", { chemin }); garder(r); juger(null); lire(""); }); };
  const lacher = (e: DragEvent) => { e.preventDefault(); survoler(false); const f = e.dataTransfer.files[0]; if (f) ouvrir(window.nexclean.cheminDe(f)); };
  const pire = x?.securite.some((r) => r.gravite === "danger") ? "danger" : x?.securite.some((r) => r.gravite === "attention") ? "attention" : "bon";
  const defender = async (quarantaine: boolean) => { if (quarantaine && !(await confirmer({ titre: "Laisser Defender s'en occuper ?", texte: "Microsoft Defender va mettre ce fichier en quarantaine. Tu pourras le retrouver dans Sécurité Windows.", oui: "Mettre en quarantaine", danger: true }))) return; await analyser(async () => juger(await appeler("antivirus.fichier", { chemin: x!.chemin, quarantaine }))); };
  return (
    <div onDragOver={(e) => { e.preventDefault(); survoler(true); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) survoler(false); }} onDrop={lacher}>
      <Tete titre="Inspecteur" actions={x && <Bouton Icone={FileUp} disabled={occupe} onClick={() => void appeler("choisir.fichier").then(ouvrir)}>Autre fichier</Bouton>}>Dépose un fichier pour savoir ce qu'il est vraiment. NexClean le lit sans jamais l'exécuter, et il reste sur ton PC.</Tete>
      {(!x || sur) && <div className={"depot" + (sur ? " sur" : "")} style={{ marginBottom: 14 }}><Vide Icone={FileUp} titre={sur ? "Lâche-le ici" : "Glisse un fichier ici"} action={!sur && <Bouton genre="fort" disabled={occupe} onClick={() => void appeler("choisir.fichier").then(ouvrir)}>{occupe ? "Lecture…" : "Choisir un fichier"}</Bouton>}>PDF, Word, PowerPoint, Excel, images, archives, scripts et programmes.</Vide></div>}
      {x && !sur && <>
        <section className="carte verdict" style={{ marginBottom: 14 }}>{x.apercu ? <img src={x.apercu} alt="" /> : <FileSearch size={42} className="gris" aria-hidden />}
          <div style={{ minWidth: 0 }}><h1 className="casse" style={{ fontSize: 21 }}>{x.nom}</h1><p className="gris">{x.type}, {taille(x.taille)}</p>
            <p style={{ display: "flex", gap: 9, alignItems: "center", marginTop: 8, fontWeight: 560 }}><span className={"pt " + (pire === "danger" ? "grave" : pire)} />{pire === "danger" ? "Indices de danger : ne l'ouvre pas avant de l'avoir analysé" : pire === "attention" ? "À ouvrir avec prudence" : "Aucun indice de danger visible"}</p>
            {v && <p style={{ marginTop: 4 }}><b>Defender : {v.menace ?? { propre: "rien trouvé", erreur: "pas de réponse", indisponible: "indisponible", menace: "menace" }[v.resultat]}.</b> <span className="gris">{v.detail}</span></p>}
            <div className="actions" style={{ marginTop: 14 }}><Bouton Icone={ShieldCheck} disabled={scan} onClick={() => void defender(false)}>{scan ? "Analyse…" : "Analyser avec Defender"}</Bouton>{v?.resultat === "menace" && <Bouton genre="danger" disabled={scan} onClick={() => void defender(true)}>Mettre en quarantaine</Bouton>}</div></div>
          {x.note && <Anneau note={x.note.total} />}</section>
        {scan && <div style={{ marginBottom: 14 }}><Avance tache="antivirus" texte="Defender travaille" /></div>}
        <div className="grille">
          <Carte titre="Sécurité" classe={x.note ? "g5" : "g7"}>{x.securite.length ? x.securite.map((r, i) => <div className="remarque" key={i}><span className={"pt " + (r.gravite === "danger" ? "grave" : r.gravite)} /><div><h3>{r.titre}</h3><p>{r.texte}</p></div></div>) : <p className="gris">Rien à signaler dans le nom, le type ni le contenu. Pour un vrai verdict, utilise Defender.</p>}</Carte>
          {x.note && <Carte titre="Présentation" classe="g7" droite={<Bouton genre="petit" Icone={Bot} disabled={ia} onClick={() => void demander(async () => { if (await confirmer({ titre: "Envoyer le texte à l'IA ?", texte: "Le début du texte et ces mesures partent chez ton fournisseur d'IA. L'auteur et les autres informations personnelles des propriétés sont retirés.", oui: "Envoyer" })) lire(await appeler("inspecteur.avis", { id: x.id })); })}>{ia ? "Lecture…" : "Avis de l'IA"}</Bouton>}>{x.note.criteres.map((c) => <div className="critere" key={c.nom}><div><h3>{c.nom}</h3><span className="mono gris">{c.note}/{c.sur}</span></div><div className="jauge"><i style={{ width: `${(c.note / c.sur) * 100}%`, background: c.note / c.sur >= 0.75 ? "var(--vert)" : c.note / c.sur >= 0.5 ? "var(--jaune)" : "var(--rouge)" }} /></div><p>{c.texte}</p>{c.conseil && <p className="c">{c.conseil}</p>}</div>)}<p className="gris" style={{ marginTop: 12 }}>Cette note suit des règles simples. Elle juge la forme, pas les idées.</p></Carte>}
          {avis && <Carte titre="Avis de l'IA" classe="g12"><p className="avis">{avis}</p></Carte>}
          <Carte titre="Informations" classe={x.note ? "g6" : "g5"}><dl><dt>Modifié</dt><dd>{moment(x.modifie)}</dd><dt>Créé ici</dt><dd>{moment(x.cree)}</dd>{x.metadonnees.map((m) => <span key={m.nom} style={{ display: "contents" }}><dt>{m.nom}</dt><dd>{m.valeur}</dd></span>)}<dt>Désordre</dt><dd>{String(x.entropie).replace(".", ",")} sur 8</dd><dt>SHA-256</dt><dd className="mono">{x.sha256}</dd></dl></Carte>
          {x.structure.length > 0 && <Carte titre="Structure" classe={x.note ? "g6" : "g12"}><dl>{x.structure.map((m) => <span key={m.nom} style={{ display: "contents" }}><dt>{m.nom}</dt><dd>{m.valeur}</dd></span>)}</dl>{x.plan.length > 0 && <><h3 style={{ margin: "16px 0 5px" }}>{x.famille === "archive" ? "Contenu" : "Plan"}</h3><ul className="plan">{x.plan.map((t, i) => <li key={i} style={{ ["--n" as string]: t.niveau }} className="coupe" title={t.texte}>{t.texte}</li>)}</ul></>}</Carte>}
        </div></>}
    </div>
  );
}
