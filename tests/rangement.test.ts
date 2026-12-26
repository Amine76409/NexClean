import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { afterEach, beforeEach, expect, test } from "vitest";
import { annuler, appliquer, prevoir } from "../src/moteur/rangement.ts";
import { atelier, type Atelier } from "./outils.ts";

let a: Atelier;
beforeEach(async () => { a = await atelier(); });
afterEach(() => a.fin());

test("range, puis remet tout exactement comme avant", async () => {
  await a.ecrire("vac/photo.JPG", "1"); await a.ecrire("vac/cv.pdf", "2"); await a.ecrire("vac/son.mp3", "3");
  await a.ecrire("vac/raccourci.lnk", "l"); await a.ecrire("vac/film.mkv.crdownload", "p"); await a.ecrire("vac/perso/a.txt", "x");
  const avant = (await readdir(a.p("vac"), { recursive: true })).sort();
  const p = await prevoir(a.p("vac"), "type");
  expect(p.deplacements.map((d) => d.dossier).sort()).toEqual(["Documents", "Images", "Musique"]);
  expect(p.laisses.map((x) => x.raison).sort()).toEqual(["Raccourci", "Téléchargement en cours"]);
  expect(existsSync(a.p("vac/Images"))).toBe(false); // prevoir ne touche a rien
  const b = await appliquer(a.s, p.plan, p.deplacements.map((d) => d.id));
  expect(b.nombre).toBe(3);
  expect(existsSync(a.p("vac/Images/photo.JPG"))).toBe(true);
  const o = a.base.historique()[0]!;
  await annuler(a.s, o.id);
  expect((await readdir(a.p("vac"), { recursive: true })).sort()).toEqual(avant);
  await expect(annuler(a.s, o.id)).rejects.toThrow("déjà");
});

test("n'écrase jamais un fichier du même nom", async () => {
  await a.ecrire("d/a.png", "nouveau"); await a.ecrire("d/Images/a.png", "ancien");
  const p = await prevoir(a.p("d"), "type");
  expect(p.deplacements[0]!.vers).toBe(a.p("d/Images/a (2).png"));
  await a.ecrire("d/Images/a (2).png", "arrivé entre-temps");
  const b = await appliquer(a.s, p.plan, [0]);
  expect(b.ignores[0]!.raison).toMatch(/même nom/);
  expect(await readFile(a.p("d/Images/a.png"), "utf8")).toBe("ancien");
  expect(await readFile(a.p("d/a.png"), "utf8")).toBe("nouveau");
});

test("refuse de ranger un projet de code", async () => {
  await a.ecrire("app/package.json", "{}");
  await expect(prevoir(a.p("app"), "type")).rejects.toThrow("projet");
});

test("range par date", async () => {
  await a.ecrire("d/a.txt", "x");
  const m = new Date(), p = await prevoir(a.p("d"), "date");
  expect(p.deplacements[0]!.dossier).toContain(`${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, "0")}`);
});
