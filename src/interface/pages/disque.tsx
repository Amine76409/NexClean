import { ChevronRight, File, Files, Folder, FolderOpen, HardDrive, ScanSearch, Trash2 } from "lucide-react";
import { useState } from "react";
import type { AnalyseDisque, Noeud } from "../../commun/contrat.ts";
import { Avance, Bouton, Carte, confirmer, Fichier, Onglets, Tete, Vide } from "../composants.tsx";
import { couleur, Mosaique } from "../mosaique.tsx";
import { appeler, dire, dossierDe, duree, jour, nomDe, s, taille, useAction, useChargement, useGarde } from "../outils.ts";

export function Disque() {
  const [a, garder] = useGarde<AnalyseDisque | null>("disque", null), [fil, suivre] = useGarde<Noeud[]>("disque:fil", []), [choisi, choisir] = useState<Noeud | null>(null), [vue, voir] = useState<"carte" | "gros">("carte"), [occupe, lancer] = useAction("disque"), [sante] = useChargement(() => appeler("sante.lire"));
  const analyser = (racine: string) => void lancer(async () => { const r = await appeler("disque.analyser", { racine }); garder(r); suivre([r.arbre]); choisir(null); });
  const parcourir = async () => { const c = await appeler("choisir.dossier", { titre: "Choisir le dossier à analyser" }); if (c) analyser(c); };
  const entrer = (n: Noeud) => { if (n.dossier && a) void lancer(async () => { const x = await appeler("disque.ouvrir", { analyse: a.analyse, id: n.id }), i = fil.findIndex((k) => k.id === n.id); suivre(i >= 0 ? [...fil.slice(0, i), x] : [...fil, x]); choisir(null); }); };
  const jeter = async (id: number, nom: string, t: number) => {
    if (!a || !(await confirmer({ titre: `Mettre « ${nom} » à la corbeille ?`, texte: `${taille(t)}. La place sera libérée quand tu videras la corbeille.`, oui: "Mettre à la corbeille", danger: true }))) return;
    await lancer(async () => { await appeler("disque.corbeille", { analyse: a.analyse, id }); const n: Noeud[] = []; for (const f of fil) n.push(await appeler("disque.ouvrir", { analyse: a.analyse, id: f.id })); suivre(n); garder({ ...a, taille: a.taille - t, fichiers: a.fichiers - 1, gros: a.gros.filter((g) => g.id !== id) }); choisir(null); dire("Fichier mis à la corbeille"); });
  };
  const ici = fil.at(-1), boutons = <>{sante?.disques.map((d) => <Bouton key={d.lettre} Icone={HardDrive} disabled={occupe} onClick={() => analyser(d.lettre)}>{d.lettre.replace("\\", "")}</Bouton>)}<Bouton Icone={FolderOpen} disabled={occupe} onClick={() => void parcourir()}>Un dossier</Bouton></>;
  return (
    <div>
      <Tete titre="Disque" actions={a && <><Onglets choix={{ carte: "Carte", gros: "Plus gros fichiers" }} actif={vue} changer={voir} />{boutons}</>}>{a ? `${a.racine} : ${taille(a.taille)}, ${s(a.fichiers, "fichier")}, lu en ${duree(a.duree)}.${a.refuses ? ` ${s(a.refuses, "élément protégé", "éléments protégés")} par Windows non compté${a.refuses > 1 ? "s" : ""}.` : ""}` : "Une carte de tout ce qui prend de la place. Plus un bloc est grand, plus le fichier est gros."}</Tete>
      {occupe && !ici && <Avance tache="disque" texte="Lecture du disque" />}
      {occupe && ici && !choisi && <div style={{ marginBottom: 14 }}><Avance tache="disque" texte="Lecture en cours" /></div>}
      {!a && !occupe && <Carte><Vide Icone={HardDrive} titre="Quel disque veux-tu voir ?" action={<div className="actions">{boutons}</div>}>Un disque entier prend une à trois minutes. Rien n'est modifié pendant la lecture.</Vide></Carte>}
      {a && ici && vue === "carte" && <div className="disque">
        <section className="carte"><header style={{ paddingBottom: 10 }}><h2 className="coupe">{ici.nom}</h2><span className="mono gris">{taille(ici.taille)}</span></header>
          <div className="defile arbre">{ici.enfants?.map((n) => <button type="button" key={n.id} className={choisi?.id === n.id ? "vu" : ""} style={{ ["--p" as string]: ici.taille ? n.taille / ici.taille : 0 }} title={n.nom} onClick={() => (n.reste ? undefined : choisir(n))} onDoubleClick={() => entrer(n)}>{n.dossier ? <Folder aria-hidden /> : n.reste ? <Files aria-hidden /> : <File aria-hidden style={{ color: couleur(n.ext) }} />}<span className="coupe">{n.nom}</span><span className="mono gris">{taille(n.taille)}</span></button>)}</div></section>
        <section className="carte"><div className="fil">{fil.map((n, i) => <span key={n.id} style={{ display: "contents" }}>{i > 0 && <ChevronRight size={14} className="gris" />}<button type="button" onClick={() => entrer(n)}>{n.nom}</button></span>)}</div>
          <Mosaique noeud={ici} choisi={choisi?.id ?? null} choisir={choisir} entrer={entrer} />
          <div className="choisi">{choisi ? <><div className="n coupe" style={{ flex: 1 }}><b>{choisi.nom}</b><br /><small className="gris">{taille(choisi.taille)}{choisi.dossier && `, ${s(choisi.fichiers, "fichier")}`}</small></div>{choisi.dossier ? <Bouton genre="petit" Icone={FolderOpen} onClick={() => entrer(choisi)}>Entrer</Bouton> : <Bouton genre="petit danger" Icone={Trash2} onClick={() => void jeter(choisi.id, choisi.nom, choisi.taille)}>Corbeille</Bouton>}</> : <span className="gris">Clique sur un bloc pour le choisir, double-clique pour entrer dans un dossier.</span>}</div></section>
        <section className="carte"><header style={{ paddingBottom: 10 }}><h2>Par type</h2></header><div className="defile">{a.extensions.map((e) => <div className="ext" key={e.ext} title={s(e.nombre, "fichier")}><i style={{ ["--c" as string]: couleur(e.ext) }} /><span className="coupe">{e.ext}</span><span className="mono gris">{taille(e.taille)}</span></div>)}</div></section>
      </div>}
      {a && vue === "gros" && <Carte corps={false}>{a.gros.length ? a.gros.map((g) => <div className="ligne" key={g.id}><span className="pt" style={{ ["--c" as string]: couleur(g.ext) }} /><div className="n"><div className="coupe">{nomDe(g.chemin)}</div><small className="mono coupe">{dossierDe(g.chemin)}</small></div><span className="gris">{jour(g.modifie)}</span><span className="t">{taille(g.taille)}</span><Fichier chemin={g.chemin} /><Bouton genre="petit danger" aria-label={`Mettre ${g.nom} à la corbeille`} Icone={Trash2} onClick={() => void jeter(g.id, g.nom, g.taille)} /></div>) : <Vide Icone={ScanSearch} titre="Aucun fichier de plus de 20 Mo" />}</Carte>}
    </div>
  );
}
