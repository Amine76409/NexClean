// Les regles du nettoyage. Chaque regle dit ou chercher et pourquoi c'est sans risque
import path from "node:path";
import type { Categorie } from "../commun/contrat.ts";
import type { Trouve } from "./parcours.ts";

export type Env = { local: string; roaming: string; temp: string; windows: string; telechargements: string };
export type Racine = { dossier: string; garder?: (t: Trouve) => boolean };
export type Regle = Pick<Categorie, "id" | "nom" | "explication" | "prudence" | "vers"> & { racines: (e: Env) => Racine[]; age?: "temporaires" | "telechargements"; note?: string; vider?: boolean };

const j = path.join;
// "*" remplace un dossier, par exemple chaque profil de Chrome
const navigateur = (base: string) => ["Cache", "Code Cache", "GPUCache", "DawnWebGPUCache", "DawnGraphiteCache"].map((x) => ({ dossier: j(base, "*", x) }));
const appli = (base: string) => ["Cache", "Code Cache", "GPUCache"].map((x) => ({ dossier: j(base, x) }));
const installateur = /\.(exe|msi|msix|msixbundle|appx|appxbundle)$/i;

export const REGLES: Regle[] = [
  { id: "temporaires", nom: "Fichiers temporaires", explication: "Restes laissés par les programmes. Les plus récents sont gardés, car ils servent peut-être encore.", prudence: "sur", vers: "supprimer", age: "temporaires", vider: true,
    racines: (e) => [{ dossier: e.temp }, { dossier: j(e.local, "Temp") }] },
  { id: "navigateurs", nom: "Cache des navigateurs", explication: "Copies de pages déjà vues dans Chrome, Edge, Brave, Opera et Firefox. Tes mots de passe, favoris et onglets ne bougent pas. Les sites s'ouvrent un peu moins vite la première fois.", prudence: "sur", vers: "supprimer", note: "Ferme tes navigateurs pour en libérer plus.",
    racines: (e) => [...navigateur(j(e.local, "Google", "Chrome", "User Data")), ...navigateur(j(e.local, "Microsoft", "Edge", "User Data")), ...navigateur(j(e.local, "BraveSoftware", "Brave-Browser", "User Data")), ...navigateur(j(e.local, "Opera Software")), { dossier: j(e.local, "Mozilla", "Firefox", "Profiles", "*", "cache2") }] },
  { id: "applications", nom: "Cache des applications", explication: "Copies gardées par Discord, Spotify, VS Code, Slack et Teams. Elles se refont toutes seules.", prudence: "sur", vers: "supprimer",
    racines: (e) => [...appli(j(e.roaming, "discord")), ...appli(j(e.roaming, "Code")), { dossier: j(e.roaming, "Code", "CachedData") }, ...appli(j(e.roaming, "Slack")), { dossier: j(e.local, "Spotify", "Data") }, { dossier: j(e.local, "Packages", "MSTeams_8wekyb3d8bbwe", "LocalCache", "Microsoft", "MSTeams", "EBWebView", "Default", "Cache") }] },
  { id: "graphiques", nom: "Cache graphique des jeux", explication: "Fichiers préparés par la carte graphique. Un jeu peut mettre plus de temps à démarrer la prochaine fois.", prudence: "sur", vers: "supprimer",
    racines: (e) => [{ dossier: j(e.local, "D3DSCache") }, { dossier: j(e.local, "NVIDIA", "DXCache") }, { dossier: j(e.local, "NVIDIA", "GLCache") }, { dossier: j(e.local, "AMD", "DxCache") }, { dossier: j(e.local, "AMD", "DxcCache") }] },
  { id: "plantages", nom: "Rapports de plantage", explication: "Traces écrites quand un programme plante. Inutiles si tu ne cherches pas à comprendre un plantage.", prudence: "sur", vers: "supprimer",
    racines: (e) => [{ dossier: j(e.local, "CrashDumps") }, { dossier: j(e.local, "Microsoft", "Windows", "WER", "ReportArchive") }, { dossier: j(e.local, "Microsoft", "Windows", "WER", "ReportQueue") }] },
  { id: "developpement", nom: "Cache des outils de code", explication: "Paquets déjà téléchargés par npm, pip, Go et Yarn. Ils seront téléchargés à nouveau si un projet en a besoin.", prudence: "verifier", vers: "supprimer", note: "À garder si tu codes souvent sans Internet.",
    racines: (e) => [{ dossier: j(e.local, "npm-cache", "_cacache") }, { dossier: j(e.local, "pip", "cache") }, { dossier: j(e.local, "go-build") }, { dossier: j(e.local, "Yarn", "Cache") }] },
  { id: "installateurs", nom: "Vieux installateurs", explication: "Programmes d'installation oubliés dans Téléchargements. Vérifie la liste : ils vont à la corbeille, tu peux les récupérer.", prudence: "verifier", vers: "corbeille", age: "telechargements",
    racines: (e) => [{ dossier: e.telechargements, garder: (t) => installateur.test(t.nom) }] },
];
