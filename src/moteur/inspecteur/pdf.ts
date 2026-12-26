// Lecture des PDF avec pdf.js, sans jamais executer ce qu'ils contiennent
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { Remarque } from "../../commun/contrat.ts";
import type { Lu } from "./office.ts";

type Item = { str: string; transform: number[]; fontName: string; hasEOL: boolean };
let pret: Promise<typeof import("pdfjs-dist")> | null = null;
const charger = () => (pret ??= import("pdfjs-dist/legacy/build/pdf.mjs").then((m) => {
  const ici = path.dirname(fileURLToPath(import.meta.url));
  if (path.basename(ici) === "dist" || !ici.includes("src")) m.GlobalWorkerOptions.workerSrc = pathToFileURL(path.join(ici, "pdf.worker.mjs")).href;
  return m as unknown as typeof import("pdfjs-dist");
}));

export async function lirePdf(b: Uint8Array): Promise<Lu> {
  const brut = Buffer.from(b.buffer, b.byteOffset, b.byteLength).toString("latin1"), securite: Remarque[] = [];
  if (/\/JavaScript\b|\/JS\s*[(<\d]/.test(brut)) securite.push({ gravite: "attention", titre: "Contient du JavaScript", texte: "Un PDF normal en a rarement besoin, sauf certains formulaires." });
  if (/\/Launch\b/.test(brut)) securite.push({ gravite: "danger", titre: "Essaie de lancer un programme", texte: "Ce PDF contient un ordre pour ouvrir un autre fichier. Ne l'accepte jamais." });
  if (/\/EmbeddedFile\b/.test(brut)) securite.push({ gravite: "attention", titre: "Fichier caché à l'intérieur", texte: "Un autre fichier est joint dans le PDF." });
  const { getDocument } = await charger();
  let d;
  try { d = await getDocument({ data: new Uint8Array(b), useSystemFonts: false, disableFontFace: true, isEvalSupported: false, verbosity: 0 } as Parameters<typeof getDocument>[0]).promise; } catch (e) {
    const protegee = (e as Error).name === "PasswordException";
    return { metadonnees: [], structure: [], plan: [], texte: "", securite: [...securite, { gravite: "info", titre: protegee ? "Protégé par un mot de passe" : "PDF abîmé", texte: protegee ? "NexClean ne peut pas lire son contenu." : "Sa structure est cassée, il ne s'ouvrira peut-être pas." }] };
  }
  try {
    const m = await d.getMetadata().catch(() => null), info = (m?.info ?? {}) as Record<string, string>, metadonnees: Lu["metadonnees"] = [];
    for (const [k, n, p] of [["Title", "Titre"], ["Author", "Auteur", 1], ["Creator", "Créé avec"], ["Producer", "Converti par"]] as const) if (info[k]) metadonnees.push({ nom: n, valeur: String(info[k]).slice(0, 200), prive: !!p });
    const tailles = new Map<number, number>(), polices = new Set<string>(), lignes: { texte: string; taille: number }[] = [];
    let mots = 0, sansTexte = 0;
    const lues = Math.min(d.numPages, 60);
    for (let i = 1; i <= lues; i++) {
      const page = await d.getPage(i), c = await page.getTextContent();
      let ligne = "", t = 0, avant = mots;
      for (const x of c.items as Item[]) {
        if (typeof x.str !== "string") continue;
        const taille = Math.round(Math.hypot(x.transform[2]!, x.transform[3]!) * 2) / 2;
        if (x.str.trim()) { tailles.set(taille, (tailles.get(taille) ?? 0) + x.str.length); polices.add(c.styles[x.fontName]?.fontFamily + x.fontName); mots += x.str.split(/\s+/).filter(Boolean).length; t = Math.max(t, taille); }
        ligne += x.str;
        if (x.hasEOL) { if (ligne.trim()) lignes.push({ texte: ligne.trim(), taille: t }); ligne = ""; t = 0; }
      }
      if (ligne.trim()) lignes.push({ texte: ligne.trim(), taille: t });
      if (mots === avant) sansTexte++;
      page.cleanup();
    }
    const corps = [...tailles].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0, sommaire = (await d.getOutline().catch(() => null)) ?? [];
    // Un titre est une ligne courte ecrite nettement plus gros que le texte normal
    const plan = sommaire.length ? sommaire.map((x) => ({ niveau: 1, texte: x.title.slice(0, 160) })) : lignes.filter((l) => l.taille > corps * 1.18 && l.texte.length < 120).slice(0, 80).map((l) => ({ niveau: l.taille > corps * 1.6 ? 1 : 2, texte: l.texte }));
    const paragraphes: string[] = [];
    let p = "";
    for (const l of lignes) { if (l.taille > corps * 1.18) { if (p) paragraphes.push(p); p = ""; continue; } p += (p ? " " : "") + l.texte; if (/[.!?:]$/.test(l.texte) && l.texte.length < 70) { paragraphes.push(p); p = ""; } }
    if (p) paragraphes.push(p);
    const scan = sansTexte === lues;
    return {
      metadonnees, plan, securite, texte: lignes.map((l) => l.texte).join("\n"),
      structure: [["Pages", d.numPages], ["Mots", mots + (lues < d.numPages ? ` (sur les ${lues} premières pages)` : "")], ["Pages sans texte", sansTexte], ["Taille du texte", corps ? `${corps} pt` : "inconnue"], ["Polices", polices.size], ["Sommaire cliquable", sommaire.length ? "oui" : "non"]].map(([nom, v]) => ({ nom: String(nom), valeur: String(v) })),
      ...(scan ? {} : { mesures: { paragraphes, titres: plan, polices: polices.size, policesPdf: true, tailles, espaces: 0, images: 0, tableaux: 0, suivi: 0, commentaires: 0, titreMeta: !!info.Title } }),
    };
  } finally { await d.loadingTask.destroy(); }
}
