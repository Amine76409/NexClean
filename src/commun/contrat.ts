// Le contrat entre l'interface et le moteur. Ce qui n'est pas ici n'existe pas.

export type Progres = { tache: string; texte: string; fait: number; total: number };

// ---------- Etat du PC ----------
export type Disque = { lettre: string; nom: string; total: number; libre: number };
export type Point = { id: string; titre: string; texte: string; niveau: "bon" | "attention" | "grave" | "inconnu"; page?: Page };
export type Sante = { systeme: { nom: string; version: string; machine: string; processeur: string; memoire: number; memoireLibre: number; allumeDepuis: number }; disques: Disque[]; points: Point[] };

// ---------- Disque ----------
export type Noeud = { id: number; nom: string; taille: number; fichiers: number; dossier: boolean; ext: string; enfants?: Noeud[]; reste?: boolean };
export type Extension = { ext: string; taille: number; nombre: number };
export type GrosFichier = { id: number; nom: string; chemin: string; taille: number; modifie: number; ext: string };
export type AnalyseDisque = { analyse: string; racine: string; taille: number; fichiers: number; dossiers: number; refuses: number; duree: number; arbre: Noeud; extensions: Extension[]; gros: GrosFichier[] };

// ---------- Nettoyage ----------
export type FichierVu = { id: number; chemin: string; taille: number; modifie: number };
export type Categorie = { id: string; nom: string; explication: string; prudence: "sur" | "verifier"; vers: "supprimer" | "corbeille"; taille: number; nombre: number; exemples: FichierVu[]; note?: string };
export type AnalyseNettoyage = { analyse: string; categories: Categorie[]; duree: number };
export type Bilan = { nombre: number; taille: number; ignores: { chemin: string; raison: string }[] };

// ---------- Doublons ----------
export type Copie = { id: number; chemin: string; modifie: number; garder: boolean };
export type Groupe = { id: number; empreinte: string; taille: number; copies: Copie[] };
export type AnalyseDoublons = { analyse: string; groupes: Groupe[]; examines: number; gaspille: number; enLigne: number; duree: number };

// ---------- Rangement ----------
export type Methode = "type" | "date" | "type-date";
export type Deplacement = { id: number; de: string; vers: string; nom: string; dossier: string; taille: number };
export type Plan = { plan: string; racine: string; methode: Methode; deplacements: Deplacement[]; laisses: { nom: string; raison: string }[] };

// ---------- Inspecteur ----------
export type Gravite = "info" | "attention" | "danger";
export type Remarque = { gravite: Gravite; titre: string; texte: string };
export type Critere = { nom: string; note: number; sur: number; texte: string; conseil?: string };
export type Inspection = {
  id: string; chemin: string; nom: string; taille: number; type: string; famille: string; cree: number; modifie: number;
  sha256: string; entropie: number; apercu?: string;
  metadonnees: { nom: string; valeur: string; prive?: boolean }[];
  securite: Remarque[]; structure: { nom: string; valeur: string }[]; plan: { niveau: number; texte: string }[];
  note?: { total: number; criteres: Critere[] }; extrait: string;
};

// ---------- Antivirus ----------
export type Defender = { disponible: boolean; raison?: string; actif: boolean; tempsReel: boolean; signatures: string; ageSignatures: number; derniereRapide: number; derniereComplete: number; historique: { nom: string; quand: number; fichier: string; reussi: boolean }[] };
export type Verdict = { chemin: string; resultat: "propre" | "menace" | "erreur" | "indisponible"; menace?: string; detail: string };
export type Suspect = { id: number; chemin: string; taille: number; raisons: string[]; niveau: Gravite };
export type AnalyseSuspects = { analyse: string; examines: number; suspects: Suspect[]; duree: number };

// ---------- Logiciels et demarrage ----------
export type Logiciel = { id: string; nom: string; version: string; editeur: string; installe: number; taille: number; portee: "utilisateur" | "machine" | "store"; desinstallable: boolean };
export type Lancement = { id: string; nom: string; commande: string; fichier: string; source: string; actif: boolean; modifiable: boolean; editeur: string; signature: string; existe: boolean };

// ---------- Historique et reglages ----------
export type Operation = { id: number; quand: number; module: string; titre: string; nombre: number; taille: number; annulable: boolean; annulee: boolean; details: { chemin: string; vers?: string; raison?: string }[] };
export type Reglages = {
  ageTemporaires: number; ageTelechargements: number; tailleDoublons: number; exclusions: string[];
  ia: { active: boolean; fournisseur: string; modele: string; adresse: string };
};
export type InfosIA = { fournisseurs: { id: string; nom: string; adresse: string; cle: string; local: boolean }[]; cles: Record<string, boolean> };
export type Message = { role: "moi" | "ia"; texte: string; source?: "ia" | "pc"; actions?: { texte: string; page: Page }[] };

export type Page = "accueil" | "nettoyage" | "doublons" | "rangement" | "inspecteur" | "antivirus" | "logiciels" | "demarrage" | "disque" | "assistant" | "historique" | "reglages";
export type Outil = "applications" | "gestionnaire" | "defender" | "stockage" | "mises-a-jour" | "corbeille";

// Chaque ligne : ce que l'interface envoie, puis ce qu'elle recoit
export interface Api {
  "sante.lire": [void, Sante];
  "disque.analyser": [{ racine: string }, AnalyseDisque];
  "disque.ouvrir": [{ analyse: string; id: number }, Noeud];
  "disque.corbeille": [{ analyse: string; id: number }, Bilan];
  "nettoyage.analyser": [void, AnalyseNettoyage];
  "nettoyage.voir": [{ analyse: string; categorie: string; debut: number }, FichierVu[]];
  "nettoyage.nettoyer": [{ analyse: string; categories: string[] }, Bilan];
  "doublons.analyser": [{ racines: string[] }, AnalyseDoublons];
  "doublons.supprimer": [{ analyse: string; copies: number[] }, Bilan];
  "rangement.prevoir": [{ racine: string; methode: Methode }, Plan];
  "rangement.appliquer": [{ plan: string; ids: number[] }, Bilan];
  "inspecteur.lire": [{ chemin: string }, Inspection];
  "inspecteur.avis": [{ id: string }, string];
  "antivirus.etat": [void, Defender];
  "antivirus.fichier": [{ chemin: string; quarantaine: boolean }, Verdict];
  "antivirus.rapide": [void, Verdict];
  "antivirus.suspects": [void, AnalyseSuspects];
  "logiciels.lister": [void, Logiciel[]];
  "logiciels.desinstaller": [{ id: string }, void];
  "demarrage.lister": [void, Lancement[]];
  "demarrage.changer": [{ id: string; actif: boolean }, Lancement];
  "assistant.demander": [{ question: string; avant: Message[] }, Message];
  "ia.infos": [void, InfosIA];
  "ia.modeles": [void, string[]];
  "historique.lister": [void, Operation[]];
  "historique.annuler": [{ id: number }, Bilan];
  "historique.effacer": [void, void];
  "reglages.lire": [void, Reglages];
  "reglages.garder": [Reglages, Reglages];
  "rapport.preparer": [void, { titre: string; html: string }];
  "tache.arreter": [{ tache: string }, void];
}
export type Nom = keyof Api;

// Ce que fait le gardien lui-meme, sans passer par le moteur
export interface ApiGardien {
  "fenetre": ["reduire" | "agrandir" | "fermer", void];
  "choisir.dossier": [{ titre: string }, string | null];
  "choisir.fichier": [void, string | null];
  "dossiers.connus": [void, { nom: string; chemin: string }[]];
  "montrer": [{ chemin: string }, void];
  "outil": [Outil, void];
  "lien": [{ adresse: string }, void];
  "secret.garder": [{ nom: string; valeur: string }, void];
  "rapport.pdf": [void, string | null];
}
export type NomGardien = keyof ApiGardien;
type Tout = Api & ApiGardien;

export interface Pont {
  appeler<N extends keyof Tout>(nom: N, ...args: Tout[N][0] extends void ? [] : [Tout[N][0]]): Promise<Tout[N][1]>;
  surProgres(f: (p: Progres) => void): () => void;
  cheminDe(f: File): string;
}
