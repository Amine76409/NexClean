import { AppWindow, Bot, Copy, FolderTree, HardDrive, History, LayoutDashboard, Minus, Rocket, ScanSearch, Settings, ShieldCheck, Sparkles, Square, X, type LucideIcon } from "lucide-react";
import { StrictMode, useEffect, useState, type FC } from "react";
import { createRoot } from "react-dom/client";
import type { Page } from "../commun/contrat.ts";
import { Confirmation } from "./composants.tsx";
import { appeler, useGarde } from "./outils.ts";
import { Accueil } from "./pages/accueil.tsx";
import { Antivirus } from "./pages/antivirus.tsx";
import { Assistant } from "./pages/assistant.tsx";
import { Demarrage } from "./pages/demarrage.tsx";
import { Disque } from "./pages/disque.tsx";
import { Doublons } from "./pages/doublons.tsx";
import { Historique } from "./pages/historique.tsx";
import { Inspecteur } from "./pages/inspecteur.tsx";
import { Logiciels } from "./pages/logiciels.tsx";
import { Nettoyage } from "./pages/nettoyage.tsx";
import { Rangement } from "./pages/rangement.tsx";
import { Reglages } from "./pages/reglages.tsx";
import "./style.css";

export type Aller = (p: Page) => void;
const PAGES: Record<Page, [string, LucideIcon, FC<{ aller: Aller }>, string?]> = {
  accueil: ["Tableau de bord", LayoutDashboard, Accueil], assistant: ["Assistant", Bot, Assistant],
  nettoyage: ["Nettoyage", Sparkles, Nettoyage, "Faire de la place"], doublons: ["Doublons", Copy, Doublons], disque: ["Disque", HardDrive, Disque], rangement: ["Rangement", FolderTree, Rangement],
  inspecteur: ["Inspecteur", ScanSearch, Inspecteur, "Vérifier"], antivirus: ["Antivirus", ShieldCheck, Antivirus],
  logiciels: ["Logiciels", AppWindow, Logiciels, "Alléger"], demarrage: ["Démarrage", Rocket, Demarrage],
  historique: ["Historique", History, Historique, "NexClean"], reglages: ["Réglages", Settings, Reglages],
};
const TACHES: Page[] = ["nettoyage", "doublons", "disque", "rangement", "antivirus"];

export const Logo = () => <svg className="logo" viewBox="0 0 32 32" aria-hidden><rect x="2" y="2" width="17" height="17" rx="4" fill="#36D9E8" /><rect x="21.5" y="2" width="8.5" height="8.5" rx="2.5" fill="#3c6fb4" /><rect x="21.5" y="13" width="8.5" height="6" rx="2" fill="#35D39A" /><rect x="2" y="21.5" width="8" height="8.5" rx="2.5" fill="#3c6fb4" /><rect x="12.5" y="21.5" width="17.5" height="8.5" rx="2.5" fill="#1F2D43" /></svg>;

function Lien({ p, ici, aller }: { p: Page; ici: Page; aller: Aller }) {
  const [t, Icone] = PAGES[p], [occupe] = useGarde("occupe:" + p, false);
  return <button type="button" aria-current={p === ici ? "page" : undefined} onClick={() => aller(p)}><Icone aria-hidden />{t}{occupe && TACHES.includes(p) && p !== ici && <i title="En cours" />}</button>;
}
function App() {
  const [ici, aller] = useState<Page>("accueil"), P = PAGES[ici][2];
  useEffect(() => { document.title = `${PAGES[ici][0]} · NexClean`; document.querySelector("main")?.scrollTo(0, 0); }, [ici]);
  return (
    <div className="cadre">
      <header className="barre"><Logo />NexClean
        <nav aria-label="Fenêtre"><button type="button" aria-label="Réduire" onClick={() => void appeler("fenetre", "reduire")}><Minus size={15} /></button><button type="button" aria-label="Agrandir" onClick={() => void appeler("fenetre", "agrandir")}><Square size={12} /></button><button type="button" aria-label="Fermer" onClick={() => void appeler("fenetre", "fermer")}><X size={16} /></button></nav></header>
      <nav className="menu" aria-label="Pages">{(Object.keys(PAGES) as Page[]).map((p) => [PAGES[p][3] && <span key={p + "g"}>{PAGES[p][3]}</span>, <Lien key={p} p={p} ici={ici} aller={aller} />])}</nav>
      <main><P key={ici} aller={aller} /></main>
      <Confirmation /><div id="mot" role="status" aria-live="polite" />
    </div>
  );
}
// Un fichier lache n'importe ou ne doit pas remplacer la page
for (const e of ["dragover", "drop"]) addEventListener(e, (x) => x.preventDefault());
createRoot(document.getElementById("app")!).render(<StrictMode><App /></StrictMode>);
