// L'antivirus, c'est Microsoft Defender. NexClean le pilote et explique, mais ne
// decide jamais lui-meme qu'un fichier est un virus
import { existsSync } from "node:fs";
import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import type { Defender, Verdict } from "../commun/contrat.ts";
import type { Services } from "./services.ts";
import { avecTache } from "./taches.ts";
import { lancer, liste, powershell, surWindows } from "./windows.ts";

type Brut = Omit<Defender, "disponible" | "raison" | "historique"> & { mode: string; historique: Defender["historique"] | Defender["historique"][0] | null };

export async function etatDefender(): Promise<Defender> {
  const rien = { actif: false, tempsReel: false, signatures: "", ageSignatures: 0, derniereRapide: 0, derniereComplete: 0, historique: [] };
  if (!surWindows) return { ...rien, disponible: false, raison: "Microsoft Defender existe seulement sur Windows" };
  try {
    const r = await powershell<Brut>(`
      function ms($d){if($d -and $d.Year -gt 2000){([DateTimeOffset]$d).ToUnixTimeMilliseconds()}else{0}}
      $s=Get-MpComputerStatus;$noms=@{};foreach($t in @(Get-MpThreat -ErrorAction SilentlyContinue)){if($t){$noms[[string]$t.ThreatID]=$t.ThreatName}}
      $h=@(Get-MpThreatDetection -ErrorAction SilentlyContinue|Where-Object{$_}|Sort-Object InitialDetectionTime -Descending|Select-Object -First 30|ForEach-Object{@{nom=[string]$noms[[string]$_.ThreatID];quand=(ms $_.InitialDetectionTime);fichier=(@($_.Resources)-join ', ');reussi=[bool]$_.ActionSuccess}})
      @{actif=[bool]$s.AntivirusEnabled;tempsReel=[bool]$s.RealTimeProtectionEnabled;signatures=[string]$s.AntivirusSignatureVersion;ageSignatures=[int][Math]::Min(9999,$s.AntivirusSignatureAge);derniereRapide=(ms $s.QuickScanEndTime);derniereComplete=(ms $s.FullScanEndTime);mode=[string]$s.AMRunningMode;historique=$h}|ConvertTo-Json -Compress -Depth 4`.replace(/\n\s*/g, ";").replace(/^;/, "").replace(/\{;/g, "{"));
    const { mode, historique, ...x } = r;
    return { ...x, disponible: true, historique: liste(historique), ...(x.actif ? {} : { raison: /passive/i.test(mode) ? "Un autre antivirus protège ce PC. Defender est en retrait" : "Defender est désactivé sur ce PC" }) };
  } catch (e) { return { ...rien, disponible: false, raison: "Defender ne répond pas : " + (e instanceof Error ? e.message : String(e)) }; }
}

export async function mpcmdrun(): Promise<string | null> {
  if (!surWindows) return null;
  const p = path.join(process.env.ProgramData || "C:\\ProgramData", "Microsoft", "Windows Defender", "Platform");
  const v = (await readdir(p).catch(() => [])).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
  return [...v.map((x) => path.join(p, x, "MpCmdRun.exe")), path.join(process.env.ProgramFiles || "C:\\Program Files", "Windows Defender", "MpCmdRun.exe")].find((x) => existsSync(x)) ?? null;
}

// lireVerdict comprend la reponse de Defender. Dans le doute : "erreur", jamais "propre"
export function lireVerdict(chemin: string, code: number, sortie: string): Verdict {
  const menace = /^\s*Threat\s*:\s*(.+)$/im.exec(sortie)?.[1]?.trim();
  if (menace) return { chemin, resultat: "menace", menace, detail: "Reconnu par Microsoft Defender." };
  if (code === 0 && /no threats/i.test(sortie)) return { chemin, resultat: "propre", detail: "Defender n'a rien reconnu. Ce n'est pas une garantie à 100 %." };
  return { chemin, resultat: "erreur", detail: /0x[0-9a-f]{8}/i.exec(sortie)?.[0] ? `Defender a renvoyé l'erreur ${/0x[0-9a-f]{8}/i.exec(sortie)![0]}. Il est peut-être désactivé.` : "Defender n'a pas donné de réponse claire." };
}

export const analyserFichier = (s: Services, chemin: string, quarantaine: boolean): Promise<Verdict> => avecTache("antivirus", async (t) => {
  await stat(chemin).catch(() => { throw new Error("Ce fichier n'existe plus"); });
  const mp = await mpcmdrun();
  if (!mp) return { chemin, resultat: "indisponible", detail: "Microsoft Defender n'est pas disponible sur ce PC." };
  t.dire(`Defender analyse ${path.basename(chemin)}`, 0, 0, true);
  const r = await lancer(mp, ["-Scan", "-ScanType", "3", "-File", path.resolve(chemin), ...(quarantaine ? [] : ["-DisableRemediation"])], { delai: 15 * 60_000, signal: t.signal });
  t.verifier();
  const v = lireVerdict(chemin, r.code, r.sortie + r.erreur);
  if (quarantaine) {
    const parti = !existsSync(chemin);
    if (parti) { s.base.noter("antivirus", `${path.basename(chemin)} mis en quarantaine par Defender`, { nombre: 1, taille: 0, ignores: [] }, [{ chemin, raison: v.menace ?? "Menace" }]); return { ...v, resultat: "propre", detail: "Defender l'a mis en quarantaine. Tu peux le voir dans Sécurité Windows." }; }
    if (v.resultat === "menace") return { ...v, detail: "Defender l'a reconnu mais ne l'a pas déplacé. Ouvre Sécurité Windows pour décider." };
  }
  return v;
});

export const analyseRapide = (s: Services): Promise<Verdict> => avecTache("antivirus", async (t) => {
  const mp = await mpcmdrun();
  if (!mp) return { chemin: "", resultat: "indisponible", detail: "Microsoft Defender n'est pas disponible sur ce PC." };
  t.dire("Analyse rapide par Defender, quelques minutes", 0, 0, true);
  const debut = Date.now(), r = await lancer(mp, ["-Scan", "-ScanType", "1"], { delai: 60 * 60_000, signal: t.signal });
  t.verifier();
  const trouves = (await etatDefender()).historique.filter((h) => h.quand >= debut);
  const v: Verdict = trouves.length ? { chemin: "", resultat: "menace", menace: trouves.map((h) => h.nom).join(", "), detail: "Defender s'en occupe. Vérifie dans Sécurité Windows." } : r.code === 0 ? { chemin: "", resultat: "propre", detail: "L'analyse rapide n'a rien trouvé. Elle regarde les endroits où les virus se cachent le plus." } : lireVerdict("", r.code, r.sortie + r.erreur);
  s.base.noter("antivirus", "Analyse rapide : " + (v.resultat === "propre" ? "rien trouvé" : v.menace ?? "pas terminée"), { nombre: trouves.length, taille: 0, ignores: [] }, trouves.map((h) => ({ chemin: h.fichier, raison: h.nom })));
  return v;
});
