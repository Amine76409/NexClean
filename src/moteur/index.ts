// L'entree du moteur : chaque demande du contrat va vers sa fonction
import path from "node:path";
import type { Api, Nom } from "../commun/contrat.ts";
import { analyserFichier, analyseRapide, etatDefender } from "./antivirus.ts";
import { avisDocument, demander } from "./assistant.ts";
import { Base } from "./base.ts";
import { changerDemarrage, listerDemarrage } from "./demarrage.ts";
import { analyserDisque, jeter, ouvrirDossier } from "./disque.ts";
import { analyserDoublons, supprimerDoublons } from "./doublons.ts";
import { FOURNISSEURS, modeles } from "./ia.ts";
import { inspecter, inspection } from "./inspecteur/index.ts";
import { desinstaller, listerLogiciels } from "./logiciels.ts";
import { analyserNettoyage, nettoyer, voirCategorie } from "./nettoyage.ts";
import { annuler, appliquer, prevoir } from "./rangement.ts";
import { preparerRapport } from "./rapport.ts";
import { lireSante } from "./sante.ts";
import type { Services } from "./services.ts";
import { chercherSuspects } from "./suspects.ts";
import { arreter, surProgres } from "./taches.ts";
import { gestionnaire, ouvrirCorbeille } from "./windows.ts";

type Port = { on(e: "message", f: (m: { data: Recu }) => void): void; postMessage(m: unknown): void };
type Recu = { type: "appel"; id: number; nom: string; args: unknown } | { type: "service"; id: number; ok?: unknown; erreur?: string };
const port = (process as unknown as { parentPort: Port }).parentPort;

const attente = new Map<number, { ok(v: unknown): void; non(e: Error): void }>();
let n = 0;
const service = <T>(nom: string, arg: string) => new Promise<T>((ok, non) => { const id = ++n; attente.set(id, { ok: ok as (v: unknown) => void, non }); port.postMessage({ type: "service", id, service: nom, arg }); });
const s: Services = { base: new Base(path.join(process.argv[2]!, "nexclean.db")), corbeille: (c) => service("corbeille", c), secret: (x) => service("secret", x), permettre: (c) => service("permettre", c) };
surProgres((progres) => port.postMessage({ type: "progres", progres }));

const routes: { [N in Nom]: (a: Api[N][0]) => Api[N][1] | Promise<Api[N][1]> } = {
  "sante.lire": () => lireSante(),
  "disque.analyser": ({ racine }) => analyserDisque(racine), "disque.ouvrir": ({ analyse, id }) => ouvrirDossier(analyse, id), "disque.corbeille": ({ analyse, id }) => jeter(s, analyse, id),
  "nettoyage.analyser": () => analyserNettoyage(s), "nettoyage.voir": ({ analyse, categorie, debut }) => voirCategorie(analyse, categorie, debut), "nettoyage.nettoyer": ({ analyse, categories }) => nettoyer(s, analyse, categories),
  "doublons.analyser": ({ racines }) => analyserDoublons(s, racines), "doublons.supprimer": ({ analyse, copies }) => supprimerDoublons(s, analyse, copies),
  "rangement.prevoir": ({ racine, methode }) => prevoir(racine, methode), "rangement.appliquer": ({ plan, ids }) => appliquer(s, plan, ids),
  "inspecteur.lire": ({ chemin }) => inspecter(chemin), "inspecteur.avis": ({ id }) => avisDocument(s, inspection(id)),
  "antivirus.etat": () => etatDefender(), "antivirus.fichier": ({ chemin, quarantaine }) => analyserFichier(s, chemin, quarantaine), "antivirus.rapide": () => analyseRapide(s), "antivirus.suspects": () => chercherSuspects(),
  "logiciels.lister": () => listerLogiciels(), "logiciels.desinstaller": ({ id }) => desinstaller(s, id),
  "demarrage.lister": () => listerDemarrage(), "demarrage.changer": ({ id, actif }) => changerDemarrage(s, id, actif),
  "assistant.demander": ({ question, avant }) => demander(s, question, avant),
  "ia.infos": async () => ({ fournisseurs: FOURNISSEURS, cles: Object.fromEntries(await Promise.all(FOURNISSEURS.map(async (f) => [f.id, !!(await s.secret("ia_" + f.id))] as const))) }), "ia.modeles": () => modeles(s),
  "historique.lister": () => s.base.historique(), "historique.annuler": ({ id }) => annuler(s, id), "historique.effacer": () => s.base.effacer(),
  "reglages.lire": () => s.base.reglages(), "reglages.garder": (r) => s.base.garder(r),
  "rapport.preparer": () => preparerRapport(s), "tache.arreter": ({ tache }) => arreter(tache),
};
// Reserve au gardien, absent du contrat de l'interface
const internes: Record<string, () => void> = { "systeme.gestionnaire": gestionnaire, "systeme.corbeille": ouvrirCorbeille };

port.on("message", async ({ data: m }) => {
  if (m.type === "service") { const a = attente.get(m.id); attente.delete(m.id); m.erreur ? a?.non(new Error(m.erreur)) : a?.ok(m.ok); return; }
  try {
    const f = Object.hasOwn(routes, m.nom) ? (routes[m.nom as Nom] as (a: unknown) => unknown) : Object.hasOwn(internes, m.nom) ? internes[m.nom]! : null;
    if (!f) throw new Error("Demande inconnue");
    port.postMessage({ type: "reponse", id: m.id, ok: await f(m.args ?? {}) });
  } catch (e) { port.postMessage({ type: "reponse", id: m.id, erreur: e instanceof Error ? e.message : String(e) }); }
});
