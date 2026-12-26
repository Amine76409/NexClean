import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, expect, test } from "vitest";
import { avisDocument, demander } from "../src/moteur/assistant.ts";
import { inspecter } from "../src/moteur/inspecteur/index.ts";
import { preparerRapport } from "../src/moteur/rapport.ts";
import { conseils } from "../src/moteur/sante.ts";
import { atelier, type Atelier } from "./outils.ts";

let a: Atelier;
beforeEach(async () => { a = await atelier(); });
afterEach(() => a.fin());
const Go = 1024 ** 3, defender = { disponible: true, actif: true, tempsReel: true, signatures: "1", ageSignatures: 1, derniereRapide: 0, derniereComplete: 0, historique: [] };

test("sans IA, répond avec les vrais chiffres et propose une page", async () => {
  expect(await demander(a.s, "Pourquoi mon PC est lent ?", [])).toMatchObject({ source: "pc", actions: [{ page: "demarrage" }, { page: "disque" }] });
  expect((await demander(a.s, "J'ai plus de place", [])).texte).toMatch(/libres sur/);
  expect((await demander(a.s, "J'ai un virus ?", [])).actions![0]!.page).toBe("antivirus");
  await expect(demander(a.s, "  ", [])).rejects.toThrow();
});

test("les conseils suivent les faits", () => {
  const p = conseils([{ lettre: "C:\\", nom: "", total: 100 * Go, libre: 3 * Go }], { ...defender, tempsReel: false }, { redemarrage: true, demarrage: 20 }, 100);
  expect(Object.fromEntries(p.map((x) => [x.id, x.niveau]))).toEqual({ "disque-C:\\": "grave", defender: "grave", allume: "attention", demarrage: "attention" });
  expect(conseils([], { ...defender, actif: false, raison: "Un autre antivirus protège ce PC" }, null, 1)[0]!.niveau).toBe("inconnu");
});

test("avec IA, le nom du PC et l'auteur du document ne partent pas", async () => {
  const recus: string[] = [];
  const srv = createServer((q, r) => { let b = ""; q.on("data", (x) => (b += x)); q.on("end", () => { recus.push(b); r.setHeader("Content-Type", "application/json"); r.end(JSON.stringify({ choices: [{ message: { content: "Réponse" } }] })); }); });
  await new Promise<void>((ok) => srv.listen(0, "127.0.0.1", ok));
  try {
    const r = a.base.reglages();
    a.base.garder({ ...r, ia: { active: true, fournisseur: "ollama", modele: "essai", adresse: `http://127.0.0.1:${(srv.address() as AddressInfo).port}` } });
    expect((await demander(a.s, "Bonjour", [])).texte).toBe("Réponse");
    expect(recus[0]).not.toContain((await import("node:os")).hostname() + '"');
    expect(await avisDocument(a.s, await inspecter(await a.ecrire("x.md", "# Titre\n\nBonjour tout le monde")))).toBe("Réponse");
    expect(recus[1]).toContain("Bonjour tout le monde");
  } finally { srv.close(); }
});

test("le rapport échappe les noms piégés", async () => {
  a.base.noter("nettoyage", "<img src=x onerror=alert(1)>", { nombre: 1, taille: 2048, ignores: [] }, []);
  const r = await preparerRapport(a.s);
  expect(r.html).not.toContain("<img");
  expect(r.html).toContain("2 Ko");
});
