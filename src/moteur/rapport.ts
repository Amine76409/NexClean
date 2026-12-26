// Le rapport : une page claire, transformee en PDF par le gardien
import type { Services } from "./services.ts";
import { lireSante } from "./sante.ts";

const e = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
export const octets = (n: number) => { const u = ["octets", "Ko", "Mo", "Go", "To"]; let i = 0; while (n >= 1024 && i < 4) { n /= 1024; i++; } return `${n.toLocaleString("fr-FR", { maximumFractionDigits: n < 10 && i ? 1 : 0 })} ${u[i]}`; };
const MOTS = { bon: "Bon", attention: "À voir", grave: "Important", inconnu: "Inconnu" };

export async function preparerRapport(s: Services): Promise<{ titre: string; html: string }> {
  const x = await lireSante(), h = s.base.historique(), mois = h.filter((o) => o.quand > Date.now() - 30 * 864e5), jour = new Date(), date = jour.toLocaleDateString("fr-FR", { dateStyle: "long" });
  const ligne = (...c: string[]) => `<tr>${c.map((t) => `<td>${e(t)}</td>`).join("")}</tr>`;
  return { titre: `NexClean rapport ${jour.getFullYear()}-${String(jour.getMonth() + 1).padStart(2, "0")}-${String(jour.getDate()).padStart(2, "0")}`, html: `<!doctype html><html lang="fr"><meta charset="utf-8"><style>
@page{size:A4;margin:18mm}body{font:11pt/1.5 "Segoe UI",Arial,sans-serif;color:#111B2B}h1{font-size:22pt;margin:0}h2{font-size:13pt;margin:22pt 0 6pt}p{margin:0 0 4pt}small{color:#5b6778}
table{width:100%;border-collapse:collapse}td{padding:5pt 6pt 5pt 0;border-bottom:.6pt solid #d5dbe4;vertical-align:top}td:last-child{text-align:right;white-space:nowrap}tr{break-inside:avoid}
.b{height:9pt;background:#e5eaf1;border-radius:3pt;overflow:hidden;margin:3pt 0 8pt}.b i{display:block;height:100%;background:#13a5b5}</style>
<small>NexClean</small><h1>Rapport de maintenance</h1><p><small>${e(date)} · ${e(x.systeme.nom)} · ${e(x.systeme.processeur)}</small></p>
<h2>Disques</h2>${x.disques.map((d) => `<p>${e(d.lettre)} ${e(d.nom)} · ${octets(d.libre)} libres sur ${octets(d.total)}</p><div class="b"><i style="width:${Math.round((1 - d.libre / d.total) * 100)}%"></i></div>`).join("")}
<h2>État du PC</h2><table>${x.points.map((p) => ligne(p.titre, p.texte, MOTS[p.niveau])).join("")}</table>
<h2>Les 30 derniers jours</h2><p>${mois.length} opération${mois.length > 1 ? "s" : ""}, ${octets(s.base.liberes(Date.now() - 30 * 864e5))} supprimés ou mis à la corbeille.</p>
${mois.length ? `<table>${mois.slice(0, 60).map((o) => ligne(new Date(o.quand).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }), o.titre + (o.annulee ? " (annulé)" : ""), o.taille ? octets(o.taille) : `${o.nombre}`)).join("")}</table>` : ""}
<p style="margin-top:18pt"><small>Un fichier mis à la corbeille prend encore de la place tant qu'elle n'est pas vidée.</small></p></html>` };
}
