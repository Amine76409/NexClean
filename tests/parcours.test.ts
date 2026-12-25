import { symlink } from "node:fs/promises";
import path from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { dedans, inchange, parcourir } from "../src/moteur/parcours.ts";
import { DEFAUT, verifier } from "../src/moteur/base.ts";
import { arreter, avecTache } from "../src/moteur/taches.ts";
import { atelier, type Atelier } from "./outils.ts";

let a: Atelier;
beforeEach(async () => { a = await atelier(); });
afterEach(() => a.fin());

test("parcourt sans jamais suivre un lien", async () => {
  await a.ecrire("dedans/a.txt", "a");
  await a.ecrire("dehors/secret.txt", "b");
  await symlink(a.p("dehors"), a.p("dedans/lien"), "junction");
  const vus: string[] = [];
  const c = await parcourir(a.p("dedans"), (t) => vus.push(t.nom));
  expect(vus).toEqual(["a.txt"]);
  expect(c).toEqual({ fichiers: 1, dossiers: 1, refuses: 0 });
  expect(await dedans(a.p("dedans/lien/secret.txt"), a.p("dedans"))).toBe(false);
  expect(await dedans(a.p("dedans/a.txt"), a.p("dedans"))).toBe(true);
  expect(await dedans(a.p("dedans", "..", "dehors", "secret.txt"), a.p("dedans"))).toBe(false);
});

test("voit qu'un fichier a changé", async () => {
  const f = await a.ecrire("x.txt", "un", 1);
  let t = 0;
  await parcourir(a.racine, (x) => { t = x.stats.mtimeMs; });
  expect(await inchange(f, 2, t)).toBeNull();
  await a.ecrire("x.txt", "deux");
  expect(await inchange(f, 2, t)).toMatch(/changé/);
  expect(await inchange(path.join(a.racine, "rien"), 2, t)).toMatch(/existe plus/);
});

test("une analyse s'arrête quand on le demande", async () => {
  for (let i = 0; i < 40; i++) await a.ecrire(`d${i}/x.txt`, "x");
  await expect(avecTache("essai", async (t) => { arreter("essai"); await parcourir(a.racine, () => {}, { tache: t }); })).rejects.toThrow("arrêtée");
  await avecTache("essai", async () => {}); // et on peut la relancer
});

test("garde l'historique et refuse les réglages impossibles", () => {
  const id = a.base.noter("nettoyage", "Essai", { nombre: 2, taille: 50, ignores: [{ chemin: "c", raison: "utilisé" }] }, [{ chemin: "a" }]);
  expect(a.base.operation(id)?.details).toHaveLength(2);
  expect(a.base.liberes(0)).toBe(50);
  expect(() => verifier({ ...DEFAUT, ageTemporaires: 0 })).toThrow();
  expect(() => verifier({ ...DEFAUT, ia: { ...DEFAUT.ia, adresse: "http://pirate.fr" } })).toThrow();
  a.base.garder({ ...DEFAUT, tailleDoublons: 7 });
  expect(a.base.reglages().tailleDoublons).toBe(7);
});
