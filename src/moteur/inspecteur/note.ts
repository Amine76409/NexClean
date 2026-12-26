// La note de presentation. Chaque point est explique : pas de note magique
import type { Critere, Inspection } from "../../commun/contrat.ts";

export type Mesures = {
  paragraphes: string[]; titres: { niveau: number; texte: string }[]; polices: number; policesPdf?: boolean; tailles: Map<number, number>; espaces: number; images: number; tableaux: number; suivi: number; commentaires: number; titreMeta: boolean;
  diapos?: number[]; sansTitre?: number; classeur?: { feuilles: number; cachees: number; sansNom: number; erreurs: number; fusions: number; figees: number; cellules: number };
};
const c = (nom: string, sur: number, part: number, texte: string, conseil?: string): Critere => ({ nom, sur, note: Math.round(sur * Math.max(0, Math.min(1, part))), texte, ...(conseil ? { conseil } : {}) });
const mots = (s: string) => s.split(/\s+/).filter(Boolean).length;
const s = (n: number, un: string, pl = un + "s") => `${n} ${n > 1 ? pl : un}`;

export function noter(m: Mesures): Inspection["note"] {
  const l = m.classeur ? classeur(m.classeur) : m.diapos ? diapos(m) : document(m);
  if (!l) return undefined;
  const sur = l.reduce((n, x) => n + x.sur, 0);
  return { total: Math.round((l.reduce((n, x) => n + x.note, 0) / sur) * 100), criteres: l };
}

function document(m: Mesures): Critere[] | null {
  const total = m.paragraphes.reduce((n, p) => n + mots(p), 0);
  if (total < 40) return null; // trop court pour etre juge
  const r: Critere[] = [], voulu = total < 350 ? 1 : Math.ceil(total / 400);
  r.push(m.titres.length >= voulu ? c("Titres", 25, 1, `${s(m.titres.length, "titre")} pour ${total} mots : on s'y retrouve.`) : c("Titres", 25, m.titres.length / voulu, m.titres.length ? `Seulement ${s(m.titres.length, "titre")} pour ${total} mots.` : `Aucun vrai titre pour ${total} mots.`, "Ajoute un titre à chaque grande idée. Dans Word, utilise les styles Titre 1 et Titre 2 plutôt que du gras."));
  const longs = m.paragraphes.filter((p) => mots(p) > 130).length;
  r.push(c("Paragraphes", 20, longs === 1 ? 0.6 : 1 - (longs / Math.max(1, m.paragraphes.length)) * 2, longs ? `${s(longs, "paragraphe")} de plus de 130 mots.` : "Des paragraphes faciles à lire.", longs ? "Coupe-les en deux, ou transforme les énumérations en liste." : undefined));
  const phrases = m.paragraphes.join(" ").split(/[.!?]+\s/).filter((p) => mots(p) > 2), moy = phrases.length ? Math.round(phrases.reduce((n, p) => n + mots(p), 0) / phrases.length) : 0;
  r.push(c("Longueur des phrases", 15, moy <= 20 ? 1 : 1 - (moy - 20) / 20, `${moy} mots par phrase en moyenne.`, moy > 20 ? "Vise moins de 20 mots par phrase." : undefined));
  const corps = [...m.tailles].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
  if (corps) r.push(c("Taille du texte", 15, corps >= 10.5 && corps <= 13 ? 1 : corps >= 9.5 && corps <= 14 ? 0.7 : 0.25, `Le texte principal est en ${corps} pt.`, corps < 10.5 ? "Passe à 11 ou 12 pt, c'est plus confortable." : corps > 13 ? "12 pt suffit pour un document à lire de près." : undefined));
  const max = m.policesPdf ? 5 : 2; // un PDF compte le gras et l'italique comme des polices a part
  r.push(c("Polices", 10, m.polices <= max ? 1 : 1 - (m.polices - max) / 4, m.polices > max ? `${m.polices} polices différentes.` : "Peu de polices, c'est cohérent.", m.polices > max ? "Garde une police pour le texte et une pour les titres." : undefined));
  const sales = [m.espaces > 2 && "des lignes vides pour faire de l'espace", m.suivi > 0 && "des modifications suivies encore visibles", m.commentaires > 0 && s(m.commentaires, "commentaire"), !m.titreMeta && "pas de titre dans les propriétés", / {2,}\S/.test(m.paragraphes.join("\n")) && "des espaces en double"].filter((x): x is string => !!x);
  r.push(c("Finitions", 15, 1 - sales.length * 0.3, sales.length ? "Il reste " + sales.join(", ") + "." : "Rien qui traîne.", sales.length ? "Fais un dernier passage avant de l'envoyer." : undefined));
  return r;
}
function diapos(m: Mesures): Critere[] | null {
  const n = m.diapos!.length;
  if (!n) return null;
  const lourdes = m.diapos!.filter((x) => x > 60).length, min = m.tailles.size ? Math.min(...m.tailles.keys()) : 0;
  return [
    c("Texte par page", 35, 1 - (lourdes / n) * 1.5, lourdes ? `${s(lourdes, "page")} avec plus de 60 mots.` : "Peu de texte par page : le public peut t'écouter.", lourdes ? "Garde une idée par page et dis le reste à l'oral." : undefined),
    c("Titres", 25, 1 - m.sansTitre! / n, m.sansTitre ? `${s(m.sansTitre, "page")} sans titre.` : "Chaque page a un titre.", m.sansTitre ? "Écris l'idée principale en titre." : undefined),
    ...(min ? [c("Taille du texte", 20, min >= 18 ? 1 : min >= 14 ? 0.6 : 0.2, `Le plus petit texte est en ${min} pt.`, min < 18 ? "Rien en dessous de 18 pt : le fond de la salle ne lira pas." : undefined)] : []),
    c("Images", 10, m.images / Math.max(1, n * 0.4), `${s(m.images, "image")} pour ${s(n, "page")}.`, m.images < n * 0.4 ? "Un schéma ou une photo aide souvent plus qu'une liste." : undefined),
    c("Polices", 10, m.polices <= 2 ? 1 : 1 - (m.polices - 2) / 4, m.polices > 2 ? `${m.polices} polices différentes.` : "Des polices cohérentes.", m.polices > 2 ? "Deux polices suffisent." : undefined),
  ];
}
function classeur(k: NonNullable<Mesures["classeur"]>): Critere[] | null {
  if (!k.cellules) return null;
  return [
    c("Erreurs de calcul", 40, 1 - k.erreurs / 5, k.erreurs ? `${s(k.erreurs, "cellule")} en erreur.` : "Aucune cellule en erreur.", k.erreurs ? "Cherche les #REF!, #N/A et #DIV/0! et corrige la formule." : undefined),
    c("Noms des feuilles", 20, 1 - k.sansNom / k.feuilles, k.sansNom ? `${s(k.sansNom, "feuille")} avec un nom par défaut.` : "Les feuilles ont de vrais noms.", k.sansNom ? "Remplace « Feuil1 » par un nom qui dit ce qu'il y a dedans." : undefined),
    c("Cellules fusionnées", 20, 1 - k.fusions / 20, k.fusions ? `${s(k.fusions, "fusion")}.` : "Aucune fusion : tri et filtres marchent bien.", k.fusions > 3 ? "Les fusions gênent le tri. Utilise « Centrer sur plusieurs colonnes »." : undefined),
    c("En-têtes figés", 20, k.figees || k.cellules < 200 ? 1 : 0.3, k.figees ? "Les titres restent visibles quand on descend." : k.cellules < 200 ? "Petit tableau, pas besoin de figer." : "Les titres disparaissent quand on descend.", k.figees || k.cellules < 200 ? undefined : "Affichage, puis Figer les volets."),
  ];
}
