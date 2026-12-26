// L'etat du PC : des faits verifiables, pas un score invente
import { statfs } from "node:fs/promises";
import os from "node:os";
import type { Disque, Point, Sante } from "../commun/contrat.ts";
import { etatDefender } from "./antivirus.ts";
import { liste, powershell, surWindows } from "./windows.ts";

const Go = 1024 ** 3;
export async function lireDisques(): Promise<Disque[]> {
  if (!surWindows) { const s = await statfs("/"); return [{ lettre: "/", nom: "Disque", total: s.blocks * s.bsize, libre: s.bavail * s.bsize }]; }
  const l = liste(await powershell<Disque | Disque[]>("ConvertTo-Json -Compress -InputObject @(Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3'|Where-Object{$_.Size}|ForEach-Object{@{lettre=$_.DeviceID+'\\';nom=[string]$_.VolumeName;total=[int64]$_.Size;libre=[int64]$_.FreeSpace}})"));
  return l.sort((a, b) => a.lettre.localeCompare(b.lettre));
}
type Faits = { redemarrage: boolean; demarrage: number };
const lireFaits = () => powershell<Faits>("$r=(Test-Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\WindowsUpdate\\Auto Update\\RebootRequired') -or (Test-Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Component Based Servicing\\RebootPending');$k=Get-Item 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run' -ErrorAction SilentlyContinue;@{redemarrage=[bool]$r;demarrage=[int]$(if($k){$k.ValueCount}else{0})}|ConvertTo-Json -Compress");

export async function lireSante(): Promise<Sante> {
  const [disques, defender, faits] = await Promise.all([lireDisques(), etatDefender(), surWindows ? lireFaits().catch(() => null) : null]);
  return { systeme: { nom: surWindows ? "Windows " + (Number(os.release().split(".")[2]) >= 22000 ? "11" : "10") : os.type(), version: os.release(), machine: os.hostname(), processeur: os.cpus()[0]?.model.replace(/\s+/g, " ").trim() ?? "", memoire: os.totalmem(), memoireLibre: os.freemem(), allumeDepuis: Date.now() - os.uptime() * 1000 }, disques, points: conseils(disques, defender, faits, os.uptime()) };
}

export function conseils(disques: Disque[], d: Awaited<ReturnType<typeof etatDefender>>, f: Faits | null, allume: number): Point[] {
  const p: Point[] = [], go = (n: number) => `${(n / Go).toFixed(n < 10 * Go ? 1 : 0).replace(".", ",")} Go`;
  for (const x of disques) { const part = x.libre / x.total; p.push({ id: "disque-" + x.lettre, titre: `Disque ${x.lettre.replace("\\", "")}`, texte: `${go(x.libre)} libres sur ${go(x.total)}`, niveau: part < 0.05 || x.libre < 5 * Go ? "grave" : part < 0.15 ? "attention" : "bon", page: "disque" }); }
  if (!d.disponible) p.push({ id: "defender", titre: "Antivirus", texte: d.raison ?? "État inconnu", niveau: "inconnu", page: "antivirus" });
  else if (!d.actif) p.push({ id: "defender", titre: "Antivirus", texte: d.raison!, niveau: /autre antivirus/i.test(d.raison!) ? "inconnu" : "grave", page: "antivirus" });
  else p.push({ id: "defender", titre: "Antivirus", texte: !d.tempsReel ? "La protection en temps réel est coupée" : d.ageSignatures > 7 ? `Defender n'est pas à jour depuis ${d.ageSignatures} jours` : "Defender est actif et à jour", niveau: !d.tempsReel ? "grave" : d.ageSignatures > 7 ? "attention" : "bon", page: "antivirus" });
  const jours = Math.floor(allume / 86400);
  p.push({ id: "allume", titre: "Dernier redémarrage", texte: f?.redemarrage ? "Une mise à jour attend un redémarrage" : jours < 1 ? "Aujourd'hui" : `Il y a ${jours} jour${jours > 1 ? "s" : ""}`, niveau: f?.redemarrage || jours > 14 ? "attention" : "bon" });
  if (f) p.push({ id: "demarrage", titre: "Démarrage", texte: `${f.demarrage} programme${f.demarrage > 1 ? "s" : ""} dans ton registre`, niveau: f.demarrage > 12 ? "attention" : "bon", page: "demarrage" });
  return p;
}
