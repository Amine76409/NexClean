// Les fichiers a regarder : des indices visibles, dans les endroits a risque
import { open } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import type { AnalyseSuspects, Gravite } from "../commun/contrat.ts";
import { indicesNom, indicesScript, indicesType } from "./inspecteur/securite.ts";
import { typeReel } from "./inspecteur/types.ts";
import { enLigneSeulement, extension, parcourir } from "./parcours.ts";
import { Memoire } from "./services.ts";
import { avecTache, enParallele } from "./taches.ts";
import { authenticode } from "./windows.ts";

const memoire = new Memoire<Map<number, string>>();
export const cheminSuspect = (analyse: string, id: number) => memoire.lire(analyse).get(id);
const PROGRAMME = /^\.(exe|scr|com|pif|msi|dll)$/, SCRIPT = /^\.(bat|cmd|ps1|vbs|vbe|js|jse|wsf|hta)$/;

export const endroits = () => { const m = homedir(), d = process.env.APPDATA || path.join(m, "AppData", "Roaming"); return [path.join(m, "Downloads"), path.join(m, "Desktop"), tmpdir(), path.join(d, "Microsoft", "Windows", "Start Menu", "Programs", "Startup")]; };

export const chercherSuspects = (lieux = endroits()): Promise<AnalyseSuspects> => avecTache("suspects", async (t) => {
  const l: { chemin: string; taille: number; temp: boolean }[] = [];
  let examines = 0;
  for (const d of lieux) await parcourir(d, ({ chemin, stats }) => { examines++; t.dire(chemin); if (stats.size && !enLigneSeulement(stats)) l.push({ chemin, taille: stats.size, temp: d === tmpdir() }); }, { tache: t, profondeur: 4, exclure: (_c, n) => /^(node_modules|\.git|\.venv|venv|site-packages)$/i.test(n) });
  const trouves: { chemin: string; taille: number; raisons: string[]; niveau: Gravite }[] = [], aSigner: string[] = [];
  await enParallele(l, 12, async (f) => {
    t.verifier();
    const nom = path.basename(f.chemin), e = extension(nom), b = Buffer.alloc(Math.min(f.taille, SCRIPT.test(e) ? 200_000 : 1024));
    try { const d = await open(f.chemin, "r"); try { await d.read(b, 0, b.length, 0); } finally { await d.close(); } } catch { return; }
    const type = typeReel(b, nom), r = [...indicesNom(nom), ...indicesType(nom, type).filter((x) => x.gravite === "danger"), ...(SCRIPT.test(e) ? indicesScript(b.toString("utf8")) : [])];
    if (r.length) trouves.push({ chemin: f.chemin, taille: f.taille, raisons: r.map((x) => x.titre), niveau: r.some((x) => x.gravite === "danger") ? "danger" : "attention" });
    else if (type.id === "exe" && PROGRAMME.test(e) && !f.temp) aSigner.push(f.chemin);
  });
  // Un programme non signe est courant : c'est une simple information
  for (let i = 0; i < Math.min(aSigner.length, 300); i += 50) {
    t.dire("Vérification des signatures", i, aSigner.length, true);
    for (const s of await authenticode(aSigner.slice(i, i + 50)).catch(() => [])) if (s.etat !== "Valid" && s.etat !== "Inconnu") trouves.push({ chemin: s.chemin, taille: l.find((x) => x.chemin === s.chemin)?.taille ?? 0, raisons: [s.etat === "NotSigned" ? "Programme sans signature" : "Signature refusée par Windows"], niveau: s.etat === "NotSigned" ? "info" : "danger" });
  }
  const ordre = { danger: 0, attention: 1, info: 2 }, suspects = trouves.sort((a, b) => ordre[a.niveau] - ordre[b.niveau] || a.chemin.localeCompare(b.chemin)).map((x, id) => ({ id, ...x }));
  return { analyse: memoire.ajouter(new Map(suspects.map((x) => [x.id, x.chemin]))), examines, suspects, duree: Date.now() - t.debut };
});
