import { existsSync } from "node:fs";
import { link, rm } from "node:fs/promises";
import { afterEach, beforeEach, expect, test } from "vitest";
import { analyserDoublons, choisir, supprimerDoublons } from "../src/moteur/doublons.ts";
import { atelier, type Atelier } from "./outils.ts";

let a: Atelier;
beforeEach(async () => { a = await atelier(); a.base.garder({ ...a.base.reglages(), tailleDoublons: 1 }); });
afterEach(() => a.fin());
const bloc = (n: number, milieu = 0) => { const b = new Uint8Array(n * 1024).fill(5); b[Math.floor(b.length / 2)] = milieu; return b; };

test("reconnaît les vrais doublons, pas les faux", async () => {
  await a.ecrire("photos/plage.jpg", bloc(300));
  await a.ecrire("Downloads/plage (1).jpg", bloc(300));
  await a.ecrire("photos/presque.jpg", bloc(300, 9)); // meme taille, meme debut, meme fin, mais different au milieu
  await a.ecrire("petit1.txt", "a"); await a.ecrire("petit2.txt", "a"); // trop petits
  await a.ecrire("node_modules/x.jpg", bloc(300)); // dossier ignore
  await link(a.p("photos/plage.jpg"), a.p("photos/lien.jpg")); // meme fichier, deux noms
  const r = await analyserDoublons(a.s, [a.racine, a.p("photos")]);
  expect(r.groupes).toHaveLength(1);
  expect(r.groupes[0]!.copies).toHaveLength(2);
  expect(r.gaspille).toBe(300 * 1024);
  expect(r.groupes[0]!.copies.find((c) => c.garder)!.chemin).toContain("photos");
});

test("supprime la copie, et refuse de tout supprimer", async () => {
  await a.ecrire("a/x.bin", bloc(50)); await a.ecrire("b/x.bin", bloc(50)); await a.ecrire("c/x.bin", bloc(50));
  const r = await analyserDoublons(a.s, [a.racine]), ids = r.groupes[0]!.copies.map((c) => c.id);
  const tout = await supprimerDoublons(a.s, r.analyse, ids);
  expect(tout.nombre).toBe(0);
  expect(tout.ignores).toHaveLength(3);
  const b = await supprimerDoublons(a.s, r.analyse, r.groupes[0]!.copies.filter((c) => !c.garder).map((c) => c.id));
  expect(b.nombre).toBe(2);
  expect(["a", "b", "c"].filter((d) => existsSync(a.p(d, "x.bin")))).toHaveLength(1);
});

test("si la copie à garder disparaît, on ne supprime rien", async () => {
  await a.ecrire("a/x.bin", bloc(50)); await a.ecrire("b/x.bin", bloc(50));
  const r = await analyserDoublons(a.s, [a.racine]), g = r.groupes[0]!.copies;
  await rm(g.find((c) => c.garder)!.chemin);
  const b = await supprimerDoublons(a.s, r.analyse, g.filter((c) => !c.garder).map((c) => c.id));
  expect(b.nombre).toBe(0);
  expect(existsSync(g.find((c) => !c.garder)!.chemin)).toBe(true);
});

test("choisit l'original plutôt que la copie", () => {
  const f = (chemin: string, cree = 1) => ({ chemin, cree });
  expect(choisir([f("C:\\D\\cv - Copie.docx"), f("C:\\D\\cv.docx", 9)]).chemin).toBe("C:\\D\\cv.docx");
  expect(choisir([f("C:\\U\\Downloads\\a.png"), f("C:\\U\\Images\\a.png", 9)]).chemin).toContain("Images");
});
