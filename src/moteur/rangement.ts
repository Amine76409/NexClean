// Le rangement : NexClean propose un plan, tu valides, et tout peut etre annule
import { constants } from "node:fs";
import { copyFile, lstat, mkdir, readdir, rename, rmdir, unlink, utimes } from "node:fs/promises";
import path from "node:path";
import type { Bilan, Deplacement, Methode, Plan } from "../commun/contrat.ts";
import { empreinte } from "./doublons.ts";
import { extension, inchange, protege, raison } from "./parcours.ts";
import { Memoire, type Services } from "./services.ts";
import { avecTache } from "./taches.ts";

const FAMILLES: Record<string, string> = {
  Images: "jpg jpeg png gif webp bmp tif tiff heic heif svg ico raw cr2 nef arw avif", Vidéos: "mp4 mkv avi mov wmv webm m4v flv mpg mpeg", Musique: "mp3 wav flac aac ogg m4a wma opus",
  Documents: "pdf doc docx odt rtf txt md epub tex", Tableaux: "xls xlsx csv ods tsv", Présentations: "ppt pptx odp key", Archives: "zip rar 7z tar gz bz2 xz iso",
  Installateurs: "exe msi msix appx", Code: "js ts jsx tsx py go java c cpp h cs php html css json xml yml yaml sql sh ps1 bat ipynb", Polices: "ttf otf woff woff2", "3D et création": "psd ai xd fig blend obj stl step fbx",
};
const FAMILLE = new Map(Object.entries(FAMILLES).flatMap(([f, l]) => l.split(" ").map((e) => ["." + e, f] as const)));
export const famille = (nom: string) => FAMILLE.get(extension(nom)) ?? "Autres";
const PROJET = new Set([".git", "package.json", "go.mod", "pyproject.toml", "cargo.toml", ".sln", "pom.xml"]);
const EN_COURS = /\.(crdownload|part|partial|tmp|download)$/i;

type P = { racine: string; methode: Methode; l: (Deplacement & { modifie: number })[] };
const memoire = new Memoire<P>();

export async function prevoir(racine: string, methode: Methode): Promise<Plan> {
  if (!["type", "date", "type-date"].includes(methode)) throw new Error("Méthode inconnue");
  if (protege(racine)) throw new Error("Ce dossier appartient à Windows ou à un programme. Choisis-en un autre");
  const contenu = await readdir(racine, { withFileTypes: true });
  if (contenu.some((e) => PROJET.has(e.name.toLowerCase()) || e.name.toLowerCase().endsWith(".sln"))) throw new Error("Ce dossier contient un projet de code. Le ranger casserait le projet");
  const l: P["l"] = [], laisses: Plan["laisses"] = [], pris = new Map<string, Set<string>>();
  const existants = async (d: string) => { if (!pris.has(d)) pris.set(d, new Set((await readdir(d).catch(() => [])).map((x) => x.toLowerCase()))); return pris.get(d)!; };
  for (const e of contenu.sort((a, b) => a.name.localeCompare(b.name))) {
    if (e.isDirectory()) continue; // les sous-dossiers ne bougent jamais
    const de = path.join(racine, e.name);
    const laisser = !e.isFile() ? "C'est un lien" : /^(desktop\.ini|thumbs\.db|\..*)$/i.test(e.name) ? "Fichier caché" : /\.(lnk|url)$/i.test(e.name) ? "Raccourci" : EN_COURS.test(e.name) ? "Téléchargement en cours" : e.name.startsWith("~$") ? "Document ouvert" : null;
    if (laisser) { laisses.push({ nom: e.name, raison: laisser }); continue; }
    const s = await lstat(de), d = new Date(s.mtimeMs), mois = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const dossier = methode === "type" ? famille(e.name) : methode === "date" ? path.join(String(d.getFullYear()), mois) : path.join(famille(e.name), String(d.getFullYear()));
    const cible = path.join(racine, dossier), noms = await existants(cible), { name, ext } = path.parse(e.name);
    let nom = e.name;
    for (let i = 2; noms.has(nom.toLowerCase()); i++) nom = `${name} (${i})${ext}`; // jamais d'ecrasement
    noms.add(nom.toLowerCase());
    l.push({ id: l.length, de, vers: path.join(cible, nom), nom: e.name, dossier, taille: s.size, modifie: s.mtimeMs });
  }
  return { plan: memoire.ajouter({ racine, methode, l }), racine, methode, laisses, deplacements: l.map(({ modifie: _, ...d }) => d) };
}

// deplacer n'ecrase jamais rien, meme si un fichier apparait au dernier moment
async function deplacer(de: string, vers: string) {
  await mkdir(path.dirname(vers), { recursive: true });
  if (await lstat(vers).then(() => true, () => false)) throw new Error("Un fichier du même nom est déjà là");
  try { await rename(de, vers); } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "EXDEV") throw e;
    const s = await lstat(de); // autre disque : copie, verification, puis suppression
    await copyFile(de, vers, constants.COPYFILE_EXCL);
    if ((await empreinte(de)) !== (await empreinte(vers))) { await unlink(vers); throw new Error("La copie n'est pas identique, l'original est gardé"); }
    await utimes(vers, s.atime, s.mtime);
    await unlink(de);
  }
}

export const appliquer = (s: Services, plan: string, ids: number[]): Promise<Bilan> => avecTache("rangement", async (t) => {
  const p = memoire.lire(plan), v = new Set(ids), b: Bilan = { nombre: 0, taille: 0, ignores: [] }, faits: { chemin: string; vers: string }[] = [];
  const l = p.l.filter((d) => v.has(d.id));
  for (const [i, d] of l.entries()) {
    if (t.signal.aborted) break;
    t.dire(d.nom, i + 1, l.length);
    const non = await inchange(d.de, d.taille, d.modifie);
    if (non) { b.ignores.push({ chemin: d.de, raison: non }); continue; }
    try { await deplacer(d.de, d.vers); b.nombre++; b.taille += d.taille; faits.push({ chemin: d.de, vers: d.vers }); } catch (e) { b.ignores.push({ chemin: d.de, raison: raison(e) }); }
  }
  if (b.nombre || b.ignores.length) s.base.noter("rangement", `Rangement de ${path.basename(p.racine)}`, b, faits, b.nombre > 0);
  return b;
});

export async function annuler(s: Services, id: number): Promise<Bilan> {
  const o = s.base.operation(id);
  if (!o?.annulable) throw new Error("Cette opération ne peut pas être annulée");
  if (o.annulee) throw new Error("Elle est déjà annulée");
  const b: Bilan = { nombre: 0, taille: 0, ignores: [] }, dossiers = new Set<string>();
  for (const d of [...o.details].reverse()) {
    if (!d.vers) continue;
    try { const x = await lstat(d.vers); await deplacer(d.vers, d.chemin); b.nombre++; b.taille += x.size; dossiers.add(path.dirname(d.vers)); } catch (e) { b.ignores.push({ chemin: d.vers, raison: raison(e) }); }
  }
  for (const d of dossiers) for (const x of [d, path.dirname(d)]) if (!o.details.some((k) => path.dirname(k.chemin) === x)) await rmdir(x).catch(() => {}); // seulement s'il est vide
  s.base.annulee(id);
  s.base.noter("rangement", `Annulation : ${o.titre}`, b, []);
  return b;
}
