import { existsSync } from "node:fs";
import { link } from "node:fs/promises";
import { afterEach, beforeEach, expect, test } from "vitest";
import { analyserDisque, cheminDuNoeud, jeter, ouvrirDossier } from "../src/moteur/disque.ts";
import { atelier, type Atelier } from "./outils.ts";

let a: Atelier;
beforeEach(async () => { a = await atelier(); });
afterEach(() => a.fin());
const Ko = (n: number) => new Uint8Array(n * 1024).fill(7);

test("les tailles s'additionnent jusqu'à la racine", async () => {
  await a.ecrire("films/2026/grand.mkv", Ko(900));
  await a.ecrire("films/petit.txt", Ko(10));
  await a.ecrire("notes.txt", Ko(5));
  await link(a.p("films/2026/grand.mkv"), a.p("meme-fichier.mkv")); // deux noms, une seule place
  const r = await analyserDisque(a.racine);
  expect(r.taille).toBe(915 * 1024);
  expect(r.fichiers).toBe(3);
  const films = r.arbre.enfants!.find((x) => x.nom === "films");
  const somme = (n: typeof r.arbre): number => (n.enfants ? n.enfants.reduce((t, e) => t + somme(e), 0) : n.taille);
  expect(somme(r.arbre)).toBe(r.taille);
  expect(r.extensions[0]!.ext).toBe(".mkv");
  if (films) expect(cheminDuNoeud(r.analyse, films.id)).toBe(a.p("films"));
});

test("jette un fichier vu, et refuse un dossier ou un fichier changé", async () => {
  await a.ecrire("a/gros.bin", Ko(800));
  await a.ecrire("a/autre.bin", Ko(700));
  const r = await analyserDisque(a.racine);
  const dossier = r.arbre.enfants![0]!, gros = dossier.enfants!.find((x) => x.nom === "gros.bin")!, autre = dossier.enfants!.find((x) => x.nom === "autre.bin")!;
  await expect(jeter(a.s, r.analyse, dossier.id)).rejects.toThrow("pas un dossier");
  await jeter(a.s, r.analyse, gros.id);
  expect(existsSync(a.p("a/gros.bin"))).toBe(false);
  expect(a.corbeille).toEqual([a.p("a/gros.bin")]);
  expect(ouvrirDossier(r.analyse, dossier.id).taille).toBe(700 * 1024);
  await a.ecrire("a/autre.bin", Ko(701));
  await expect(jeter(a.s, r.analyse, autre.id)).rejects.toThrow("changé");
  expect(existsSync(a.p("a/autre.bin"))).toBe(true);
});
