import { Bot, Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Message, Page } from "../../commun/contrat.ts";
import { Bouton, Carte, Tete, Vide } from "../composants.tsx";
import { appeler, useAction, useChargement, useGarde } from "../outils.ts";

const IDEES = ["Comment va mon PC ?", "Pourquoi mon PC est lent ?", "Comment libérer de la place ?", "Est-ce que je suis protégé contre les virus ?"];
export function Assistant({ aller }: { aller: (p: Page) => void }) {
  const [l, garder] = useGarde<Message[]>("assistant", []), [t, ecrire] = useState(""), [occupe, lancer] = useAction("assistant"), [r] = useChargement(() => appeler("reglages.lire")), bas = useRef<HTMLDivElement>(null);
  useEffect(() => { bas.current?.scrollIntoView({ block: "end" }); }, [l, occupe]);
  const envoyer = (q: string) => { q = q.trim(); if (!q || occupe) return; void lancer(async () => { const avant = l; garder([...avant, { role: "moi", texte: q }]); ecrire(""); try { const m = await appeler("assistant.demander", { question: q, avant }); garder([...avant, { role: "moi", texte: q }, m]); } catch (e) { garder(avant); ecrire(q); throw e; } }); };
  return (
    <div>
      <Tete titre="Assistant" actions={<Bouton onClick={() => aller("reglages")}>{r?.ia.active ? "Régler l'IA" : "Activer l'IA"}</Bouton>}>{r?.ia.active ? "L'IA reçoit l'état du PC et la liste des dernières opérations, jamais tes fichiers. Elle ne peut rien changer." : "Sans IA, les réponses sont simples et calculées sur ce PC. Rien ne part sur Internet."}</Tete>
      <Carte corps={false} classe="causer"><div className="fils">{!l.length && <Vide Icone={Bot} titre="Que veux-tu savoir ?" action={<div className="actions" style={{ justifyContent: "center" }}>{IDEES.map((q) => <Bouton key={q} onClick={() => envoyer(q)}>{q}</Bouton>)}</div>} />}
        {l.map((m, i) => m.role === "moi" ? <div className="moi" key={i}>{m.texte}</div> : <div className="elle" key={i}>{m.texte.replace(/\*\*(.+?)\*\*/g, "$1")}{m.actions && m.actions.length > 0 && <div className="actions">{m.actions.map((a) => <Bouton key={a.page} genre="petit" onClick={() => aller(a.page)}>{a.texte}</Bouton>)}</div>}<footer>{m.source === "ia" ? "Réponse de l'IA. Elle peut se tromper." : "Calculé sur ce PC, sans IA."}</footer></div>)}
        {occupe && <div className="gris">Réflexion…</div>}<div ref={bas} /></div>
        <form className="ecrire" onSubmit={(e) => { e.preventDefault(); envoyer(t); }}><input value={t} onChange={(e) => ecrire(e.target.value)} placeholder="Pose ta question" aria-label="Ta question" maxLength={4000} /><button className="b fort" disabled={occupe || !t.trim()}><Send aria-hidden />Envoyer</button></form></Carte>
    </div>
  );
}
