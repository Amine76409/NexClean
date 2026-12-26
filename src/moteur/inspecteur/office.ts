// Word, PowerPoint et Excel sont des ZIP remplis de XML : on les lit sans Office
import { unzipSync } from "fflate";
import type { Inspection, Remarque } from "../../commun/contrat.ts";
import type { Mesures } from "./note.ts";

export type Lu = Pick<Inspection, "metadonnees" | "structure" | "plan"> & { securite: Remarque[]; texte: string; mesures?: Mesures };
const MAX = 60 * 1024 * 1024;

export function nomsZip(b: Uint8Array): string[] {
  const n: string[] = [];
  try { unzipSync(b, { filter: (f) => { n.push(f.name); return false; } }); } catch { /* archive abimee */ }
  return n;
}
function ouvrirXml(b: Uint8Array) {
  let total = 0;
  // Protection contre les "bombes" : un petit ZIP qui se decompresse en milliards d'octets
  const f = unzipSync(b, { filter: (x) => { if (!/\.(xml|rels)$/i.test(x.name)) return false; total += x.originalSize; if (total > MAX) throw new Error("Ce document est anormalement gros une fois ouvert. NexClean arrête la lecture"); return true; } });
  return (nom: string) => { const x = f[nom]; return x ? new TextDecoder().decode(x) : ""; };
}
const decoder = (s: string) => s.replace(/&(lt|gt|quot|apos|amp|#\d+|#x[\da-f]+);/gi, (_, e: string) => ({ lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" })[e.toLowerCase()] ?? String.fromCodePoint(Math.min(0x10ffff, e[1] === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) || 32));
const balise = (x: string, n: string) => decoder(new RegExp(`<(?:\\w+:)?${n}\\b[^>]*>([^<]*)<`).exec(x)?.[1] ?? "").trim();
const compter = (x: string, m: RegExp) => x.match(m)?.length ?? 0;

export function lireOffice(b: Uint8Array, genre: "docx" | "pptx" | "xlsx", noms: string[]): Lu {
  const lire = ouvrirXml(b), core = lire("docProps/core.xml"), app = lire("docProps/app.xml");
  const metadonnees: Lu["metadonnees"] = [];
  const meta = (nom: string, valeur: string, prive = false) => { if (valeur) metadonnees.push({ nom, valeur, prive }); };
  const date = (s: string) => { const d = new Date(s); return Number.isNaN(+d) ? "" : d.toLocaleString("fr-FR"); };
  meta("Titre", balise(core, "title")); meta("Auteur", balise(core, "creator"), true); meta("Modifié par", balise(core, "lastModifiedBy"), true); meta("Entreprise", balise(app, "Company"), true);
  meta("Créé", date(balise(core, "created"))); meta("Révisions", balise(core, "revision")); meta("Temps d'édition", balise(app, "TotalTime") && balise(app, "TotalTime") + " min", true); meta("Créé avec", balise(app, "Application"));
  const securite: Remarque[] = [];
  if (noms.some((n) => /vbaProject\.bin$/i.test(n))) securite.push({ gravite: "danger", titre: "Contient des macros", texte: "Une macro est un petit programme caché dans le document. N'active jamais le contenu si tu ne connais pas l'expéditeur." });
  if (noms.some((n) => /embeddings\/.+\.(bin|exe|js|vbs|lnk)$/i.test(n))) securite.push({ gravite: "attention", titre: "Objet intégré", texte: "Un autre fichier est caché dans le document. Ne double-clique pas dessus." });
  const rels = noms.filter((n) => n.endsWith(".rels")).map(lire).join("\n");
  if (/attachedTemplate"[^>]*TargetMode="External"|TargetMode="External"[^>]*attachedTemplate"/i.test(rels)) securite.push({ gravite: "danger", titre: "Modèle chargé depuis Internet", texte: "À l'ouverture, le document irait chercher un autre fichier en ligne. C'est une technique d'attaque connue." });
  else if (/oleObject"[^>]*TargetMode="External"/i.test(rels)) securite.push({ gravite: "attention", titre: "Lien vers un objet externe", texte: "Le document peut charger un fichier venu d'ailleurs." });
  return { metadonnees, securite, ...(genre === "docx" ? word(lire, noms) : genre === "pptx" ? powerpoint(lire, noms) : excel(lire, noms)) };
}

function word(lire: (n: string) => string, noms: string[]): Omit<Lu, "metadonnees" | "securite"> {
  const doc = lire("word/document.xml"), styles = lire("word/styles.xml");
  const nomStyle = new Map([...styles.matchAll(/<w:style\b[^>]*w:styleId="([^"]+)"[^>]*>([\s\S]*?)<\/w:style>/g)].map((m) => [m[1]!, /<w:name w:val="([^"]+)"/.exec(m[2]!)?.[1]?.toLowerCase() ?? ""]));
  const defaut = Number(/<w:docDefaults>[\s\S]*?<w:sz w:val="(\d+)"/.exec(styles)?.[1] ?? 22) / 2;
  const plan: Lu["plan"] = [], paragraphes: string[] = [], tailles = new Map<number, number>();
  let vides = 0, suite = 0, videsSuivis = 0;
  for (const m of doc.matchAll(/<w:p\b[^>]*?(?:\/>|>([\s\S]*?)<\/w:p>)/g)) {
    const p = m[1] ?? "", texte = decoder([...p.matchAll(/<w:t\b[^>]*>([^<]*)<\/w:t>|<w:tab\/>|<w:br\/>/g)].map((x) => x[1] ?? " ").join("")).trim();
    if (!texte) { if (!/<w:(drawing|pict|br)\b/.test(p)) { vides++; if (++suite > 1) videsSuivis++; } continue; }
    suite = 0;
    const s = nomStyle.get(/<w:pStyle w:val="([^"]+)"/.exec(p)?.[1] ?? "") ?? "", n = Number(/^heading (\d)/.exec(s)?.[1] ?? (s === "title" ? 1 : 0));
    if (n) plan.push({ niveau: n, texte: texte.slice(0, 160) }); else {
      paragraphes.push(texte);
      for (const r of p.matchAll(/<w:r\b[\s\S]*?<\/w:r>/g)) { const t = Number(/<w:sz w:val="(\d+)"/.exec(r[0])?.[1] ?? defaut * 2) / 2; tailles.set(t, (tailles.get(t) ?? 0) + (/<w:t\b[^>]*>([^<]*)</.exec(r[0])?.[1]?.length ?? 0)); }
    }
  }
  const polices = new Set([...doc.matchAll(/<w:rFonts\b[^>]*w:ascii="([^"]+)"/g)].map((m) => m[1]!)), images = noms.filter((n) => /^word\/media\//.test(n)).length, tableaux = compter(doc, /<w:tbl>/g), suivi = compter(doc, /<w:(ins|del) /g), com = compter(lire("word/comments.xml"), /<w:comment /g);
  const texte = [...plan.map((x) => x.texte), ...paragraphes].join("\n");
  return {
    plan, texte: paragraphes.join("\n"), mesures: { paragraphes, titres: plan, polices: polices.size, tailles, espaces: videsSuivis, images, tableaux, suivi, commentaires: com, titreMeta: !!balise(lire("docProps/core.xml"), "title") },
    structure: [["Mots", String(texte.split(/\s+/).filter(Boolean).length)], ["Titres", String(plan.length)], ["Paragraphes", String(paragraphes.length)], ["Lignes vides", String(vides)], ["Images", String(images)], ["Tableaux", String(tableaux)], ["Polices forcées", String(polices.size)], ["Commentaires", String(com)], ["Modifications suivies", String(suivi)]].map(([nom, valeur]) => ({ nom: nom!, valeur: valeur! })),
  };
}

function powerpoint(lire: (n: string) => string, noms: string[]): Omit<Lu, "metadonnees" | "securite"> {
  const pages = noms.filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => Number(/\d+/.exec(a)) - Number(/\d+/.exec(b)));
  const plan: Lu["plan"] = [], textes: string[] = [], mots: number[] = [], tailles = new Map<number, number>(), polices = new Set<string>();
  let sansTitre = 0, images = 0;
  for (const [i, n] of pages.entries()) {
    const x = lire(n), texte = (z: string) => decoder([...z.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]).join(" ")).trim();
    const formes = [...x.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].map((m) => m[0]), titre = texte(formes.find((f) => /<p:ph[^>]*type="(ctrTitle|title)"/.test(f)) ?? "");
    if (!titre) sansTitre++;
    plan.push({ niveau: 1, texte: titre || `Page ${i + 1}, sans titre` });
    const t = texte(x);
    textes.push(t); mots.push(t.split(/\s+/).filter(Boolean).length); images += compter(x, /<p:pic>/g);
    for (const m of x.matchAll(/<a:rPr\b[^>]*\bsz="(\d+)"/g)) tailles.set(Number(m[1]) / 100, (tailles.get(Number(m[1]) / 100) ?? 0) + 1);
    for (const m of x.matchAll(/<a:latin typeface="([^"+]+)"/g)) polices.add(m[1]!);
  }
  return { plan, texte: textes.join("\n"), mesures: { diapos: mots, sansTitre, images, polices: polices.size, tailles, paragraphes: [], titres: plan, espaces: 0, tableaux: 0, suivi: 0, commentaires: 0, titreMeta: true },
    structure: [{ nom: "Pages", valeur: String(pages.length) }, { nom: "Pages sans titre", valeur: String(sansTitre) }, { nom: "Mots par page", valeur: pages.length ? String(Math.round(mots.reduce((a, b) => a + b, 0) / pages.length)) : "0" }, { nom: "Images", valeur: String(images) }, { nom: "Polices forcées", valeur: String(polices.size) }] };
}

function excel(lire: (n: string) => string, noms: string[]): Omit<Lu, "metadonnees" | "securite"> {
  const wb = lire("xl/workbook.xml"), feuilles = [...wb.matchAll(/<sheet\b([^>]*)\/>/g)].map((m) => ({ nom: decoder(/name="([^"]*)"/.exec(m[1]!)?.[1] ?? ""), cachee: /state="(very)?hidden"/i.test(m[1]!) }));
  let formules = 0, erreurs = 0, cellules = 0, fusions = 0, figees = 0;
  const pages = noms.filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n));
  for (const n of pages) { const x = lire(n); formules += compter(x, /<f[ >]/g); erreurs += compter(x, /<c\b[^>]*t="e"/g); cellules += compter(x, /<c\b/g); fusions += compter(x, /<mergeCell /g); if (/<pane\b[^>]*state="frozen"/.test(x)) figees++; }
  const texte = decoder([...lire("xl/sharedStrings.xml").matchAll(/<t\b[^>]*>([^<]*)<\/t>/g)].map((m) => m[1]).join("\n"));
  return { plan: feuilles.map((f) => ({ niveau: 1, texte: f.nom + (f.cachee ? " (feuille cachée)" : "") })), texte, mesures: { classeur: { feuilles: feuilles.length, cachees: feuilles.filter((f) => f.cachee).length, sansNom: feuilles.filter((f) => /^(feuil|sheet)\d+$/i.test(f.nom)).length, erreurs, fusions, figees, cellules }, paragraphes: [], titres: [], polices: 0, tailles: new Map(), espaces: 0, images: 0, tableaux: 0, suivi: 0, commentaires: 0, titreMeta: true },
    structure: [["Feuilles", feuilles.length], ["Feuilles cachées", feuilles.filter((f) => f.cachee).length], ["Cellules remplies", cellules], ["Formules", formules], ["Cellules en erreur", erreurs], ["Cellules fusionnées", fusions]].map(([nom, v]) => ({ nom: String(nom), valeur: String(v) })) };
}
