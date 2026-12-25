import { existsSync } from "node:fs";
import { symlink } from "node:fs/promises";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { analyserNettoyage, nettoyer } from "../src/moteur/nettoyage.ts";
import type { Env } from "../src/moteur/regles.ts";
import { atelier, type Atelier } from "./outils.ts";

vi.mock("../src/moteur/windows.ts", async (o) => ({ ...(await o<object>()), corbeilleWindows: async () => null, viderCorbeille: async () => null }));
let a: Atelier, env: Env;
beforeEach(async () => {
  a = await atelier();
  a.base.garder({ ...a.base.reglages(), ageTemporaires: 1 });
  env = { local: a.p("Local"), roaming: a.p("Roaming"), temp: a.p("Local/Temp"), windows: a.p("Win"), telechargements: a.p("Downloads") };
});
afterEach(() => a.fin());
const dans2h = () => vi.spyOn(Date, "now").mockReturnValue(new Date().getTime() + 2 * 36e5);

test("trouve les caches de chaque profil, sans compter deux fois", async () => {
  await a.ecrire("Local/Google/Chrome/User Data/Default/Cache/Cache_Data/f1", "12345");
  await a.ecrire("Local/Google/Chrome/User Data/Profile 1/Code Cache/js/f2", "123");
  const mdp = await a.ecrire("Local/Google/Chrome/User Data/Default/Login Data", "secret");
  const r = await analyserNettoyage(a.s, env);
  expect(r.categories.find((c) => c.id === "navigateurs")).toMatchObject({ nombre: 2, taille: 8 });
  const b = await nettoyer(a.s, r.analyse, ["navigateurs"]);
  expect(b).toEqual({ nombre: 2, taille: 8, ignores: [] });
  expect(existsSync(mdp)).toBe(true);
  expect(a.base.historique()[0]).toMatchObject({ module: "nettoyage", nombre: 2, taille: 8 });
});

test("garde les fichiers temporaires récents", async () => {
  await a.ecrire("Local/Temp/vieux/x.tmp", "x", 3);
  expect((await analyserNettoyage(a.s, env)).categories[0]!.nombre).toBe(0); // il vient d'arriver ici, meme avec une vieille date
  const h = dans2h();
  await a.ecrire("Local/Temp/neuf.tmp", "y", -0.09); // modifie "maintenant"
  const r = await analyserNettoyage(a.s, env);
  h.mockRestore();
  expect(r.categories[0]!.exemples.map((f) => f.chemin)).toEqual([a.p("Local/Temp/vieux/x.tmp")]);
  await nettoyer(a.s, r.analyse, ["temporaires"]);
  expect(existsSync(a.p("Local/Temp/vieux"))).toBe(false); // dossier vide retire
  expect(existsSync(a.p("Local/Temp"))).toBe(true);
  expect(existsSync(a.p("Local/Temp/neuf.tmp"))).toBe(true);
});

test("ne touche pas à un fichier changé, ni à un dossier remplacé par un lien", async () => {
  await a.ecrire("Local/CrashDumps/a.dmp", "aaa");
  await a.ecrire("Local/CrashDumps/sous/b.dmp", "bbb");
  const precieux = await a.ecrire("Documents/b.dmp", "bbb");
  const r = await analyserNettoyage(a.s, env);
  await a.ecrire("Local/CrashDumps/a.dmp", "changé !");
  const { rename } = await import("node:fs/promises");
  await rename(a.p("Local/CrashDumps/sous"), a.p("ailleurs"));
  await symlink(a.p("Documents"), a.p("Local/CrashDumps/sous"), "junction"); // le piege classique
  const b = await nettoyer(a.s, r.analyse, ["plantages"]);
  expect(b.nombre).toBe(0);
  expect(b.ignores).toHaveLength(2);
  expect(existsSync(precieux)).toBe(true);
});

test("les vieux installateurs vont à la corbeille, le reste n'est pas proposé", async () => {
  await a.ecrire("Downloads/setup.exe", "MZ", 200);
  await a.ecrire("Downloads/photo.jpg", "img", 200);
  await a.ecrire("Downloads/dossier/autre.exe", "MZ", 200);
  const h = vi.spyOn(Date, "now").mockReturnValue(new Date().getTime() + 120 * 864e5);
  const r = await analyserNettoyage(a.s, env);
  h.mockRestore();
  expect(r.categories.find((c) => c.id === "installateurs")!.exemples.map((f) => f.chemin)).toEqual([a.p("Downloads/setup.exe")]);
  await nettoyer(a.s, r.analyse, ["installateurs"]);
  expect(a.corbeille).toEqual([a.p("Downloads/setup.exe")]);
});

test("une analyse inconnue est refusée", async () => {
  await expect(nettoyer(a.s, "faux", ["temporaires"])).rejects.toThrow("expiré");
});
