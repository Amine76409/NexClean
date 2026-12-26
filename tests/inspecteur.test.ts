import { strToU8, zipSync } from "fflate";
import { afterEach, beforeEach, expect, test } from "vitest";
import { inspecter } from "../src/moteur/inspecteur/index.ts";
import { exif } from "../src/moteur/inspecteur/images.ts";
import { atelier, type Atelier } from "./outils.ts";

let a: Atelier;
beforeEach(async () => { a = await atelier(); });
afterEach(() => a.fin());
const titres = (r: Awaited<ReturnType<typeof inspecter>>) => r.securite.map((s) => s.titre);
const zip = (o: Record<string, string>) => zipSync(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, strToU8(v)])));
const p = (t: string, style = "") => `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ""}<w:r><w:t>${t}</w:t></w:r></w:p>`;
const styles = `<w:styles><w:docDefaults><w:rPrDefault><w:rPr><w:sz w:val="22"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:styleId="Titre1"><w:name w:val="heading 1"/></w:style></w:styles>`;
const phrase = "Voici une phrase courte qui explique une idée simple. ";

test("un programme déguisé en PDF est démasqué", async () => {
  const f = await a.ecrire("facture.pdf", Buffer.concat([Buffer.from("MZ"), Buffer.alloc(300, 1)]));
  expect(titres(await inspecter(f))).toContain("Faux type de fichier");
  expect(titres(await inspecter(await a.ecrire("photo.jpg.exe", "MZ....")))).toContain("Double extension");
  expect(titres(await inspecter(await a.ecrire("fac\u202Efdp.exe", "MZ....")))).toContain("Nom piégé");
});

test("un script qui coupe l'antivirus est signalé, pas un script normal", async () => {
  const r = await inspecter(await a.ecrire("x.ps1", "Set-MpPreference -DisableRealtimeMonitoring $true"));
  expect(r.securite[0]).toMatchObject({ gravite: "danger", titre: "Change les réglages de l'antivirus" });
  expect(titres(await inspecter(await a.ecrire("y.ps1", "Write-Host 'bonjour'")))).toEqual(["C'est un script"]);
});

test("Word : titres, auteur et note expliquée", async () => {
  const bon = zip({ "word/document.xml": `<w:document><w:body>${p("Introduction", "Titre1")}${p(phrase.repeat(8))}${p("Suite", "Titre1")}${p(phrase.repeat(8))}</w:body></w:document>`, "word/styles.xml": styles, "docProps/core.xml": "<x><dc:title>Rapport</dc:title><dc:creator>Amine &amp; Co</dc:creator></x>" });
  const r = await inspecter(await a.ecrire("bon.docx", bon));
  expect(r.type).toBe("Document Word");
  expect(r.plan.map((x) => x.texte)).toEqual(["Introduction", "Suite"]);
  expect(r.metadonnees).toContainEqual({ nom: "Auteur", valeur: "Amine & Co", prive: true });
  expect(r.note!.total).toBeGreaterThan(90);
  const mauvais = zip({ "word/document.xml": `<w:document><w:body>${p(phrase.trim().replace(".", ",").repeat(40))}<w:p/><w:p/><w:p/><w:p/><w:p/></w:body></w:document>`, "word/styles.xml": styles.replace("22", "16") });
  const m = await inspecter(await a.ecrire("mauvais.docx", mauvais));
  expect(m.note!.total).toBeLessThan(45);
  expect(m.note!.criteres.filter((x) => x.conseil).length).toBeGreaterThanOrEqual(4);
});

test("Word : macros et modèle distant", async () => {
  const f = zip({ "word/document.xml": "<w:document/>", "word/vbaProject.bin": "x", "word/_rels/settings.xml.rels": '<Relationship Type="http://x/attachedTemplate" Target="http://pirate.fr/a.dotm" TargetMode="External"/>' });
  expect(titres(await inspecter(await a.ecrire("piege.docx", f)))).toEqual(expect.arrayContaining(["Contient des macros", "Modèle chargé depuis Internet"]));
});

test("PowerPoint trop chargé et Excel en erreur", async () => {
  const s = (t: string, titre = "") => `<p:sld>${titre ? `<p:sp><p:ph type="title"/><a:t>${titre}</a:t></p:sp>` : ""}<p:sp><a:rPr sz="1100"/><a:t>${t}</a:t></p:sp></p:sld>`;
  const r = await inspecter(await a.ecrire("p.pptx", zip({ "ppt/slides/slide1.xml": s("mot ".repeat(90)), "ppt/slides/slide2.xml": s("court", "Plan") })));
  expect(r.note!.criteres.find((c) => c.nom === "Taille du texte")!.conseil).toContain("18 pt");
  expect(r.plan[1]!.texte).toBe("Plan");
  const x = await inspecter(await a.ecrire("t.xlsx", zip({ "xl/workbook.xml": '<sheets><sheet name="Feuil1"/><sheet name="Budget" state="hidden"/></sheets>', "xl/worksheets/sheet1.xml": '<c r="A1" t="e"><f>1/0</f></c><c/>' })));
  expect(x.structure).toContainEqual({ nom: "Cellules en erreur", valeur: "1" });
});

function pdf(lignes: [string, number][], extra = "") {
  const flux = lignes.map(([t, s], i) => `BT /F1 ${s} Tf 50 ${780 - i * 24} Td (${t}) Tj ET`).join("\n");
  const o = [`<< /Type /Catalog /Pages 2 0 R ${extra} >>`, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>", "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>", `<< /Length ${flux.length} >>\nstream\n${flux}\nendstream`];
  let s = "%PDF-1.4\n"; const pos: number[] = [];
  o.forEach((x, i) => { pos.push(s.length); s += `${i + 1} 0 obj\n${x}\nendobj\n`; });
  return s + `xref\n0 6\n0000000000 65535 f \n${pos.map((n) => String(n).padStart(10, "0") + " 00000 n \n").join("")}trailer << /Size 6 /Root 1 0 R >>\nstartxref\n${s.length}\n%%EOF`;
}
test("PDF : texte, titres et JavaScript caché", async () => {
  const l: [string, number][] = [["Mon grand titre", 22], ...Array.from({ length: 12 }, (): [string, number] => [phrase.normalize("NFD").replace(/[^\x20-\x7e]/g, ""), 11])];
  const r = await inspecter(await a.ecrire("a.pdf", pdf(l, "/OpenAction << /S /JavaScript /JS (app.alert\\(1\\)) >>")));
  expect(titres(r)).toContain("Contient du JavaScript");
  expect(r.plan[0]!.texte).toBe("Mon grand titre");
  expect(r.structure).toContainEqual({ nom: "Pages", valeur: "1" });
  expect(r.structure).toContainEqual({ nom: "Taille du texte", valeur: "11 pt" });
  expect(r.note).toBeDefined();
  expect(titres(await inspecter(await a.ecrire("casse.pdf", "%PDF-1.4 rien")))).toContain("PDF abîmé");
});

test("une photo avec position GPS est signalée", () => {
  const t = Buffer.alloc(80); t.write("II"); t.writeUInt16LE(42, 2); t.writeUInt32LE(8, 4); t.writeUInt16LE(1, 8);
  t.writeUInt16LE(0x8825, 10); t.writeUInt16LE(4, 12); t.writeUInt32LE(1, 14); t.writeUInt32LE(40, 18); t.writeUInt16LE(4, 40);
  const b = Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.from("Exif\0\0"), t]);
  expect(exif(b)?.gps).toBe(true);
  for (let i = 0; i < b.length; i++) exif(b.subarray(0, i)); // une image coupee ne fait rien planter
});

test("une archive avec un chemin piégé est signalée", async () => {
  const r = await inspecter(await a.ecrire("a.zip", zip({ "../../demarrage.bat": "x", "lisezmoi.txt": "y" })));
  expect(titres(r)).toEqual(expect.arrayContaining(["Archive piégée", "L'archive contient des programmes"]));
  await expect(inspecter("pas/absolu")).rejects.toThrow();
  await expect(inspecter(a.racine)).rejects.toThrow("dossier");
});
