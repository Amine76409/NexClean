import { mkdir, mkdtemp, realpath, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Services } from "../src/moteur/services.ts";
import { Base } from "../src/moteur/base.ts";

// atelier cree un vrai dossier avec de vrais fichiers, efface a la fin du test
export async function atelier() {
  const racine = await realpath(await mkdtemp(path.join(tmpdir(), "nexclean-")));
  const base = new Base(":memory:");
  const corbeille: string[] = [];
  const s: Services = { base, corbeille: async (c) => { await rm(c, { recursive: true }); corbeille.push(c); }, secret: async () => "", permettre: async (c) => c };
  return {
    racine, base, s, corbeille,
    p: (...x: string[]) => path.join(racine, ...x),
    async ecrire(nom: string, contenu: string | Uint8Array, jours = 0) {
      const f = path.join(racine, nom);
      await mkdir(path.dirname(f), { recursive: true });
      await writeFile(f, contenu);
      if (jours) { const t = new Date(Date.now() - jours * 864e5); await utimes(f, t, t); }
      return f;
    },
    fin: async () => { base.fermer(); await rm(racine, { recursive: true, force: true }); },
  };
}
export type Atelier = Awaited<ReturnType<typeof atelier>>;
