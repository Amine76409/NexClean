// Les programmes lances avec Windows. NexClean les active ou les coupe comme le
// fait le Gestionnaire des taches : rien n'est supprime, tout est reversible
import type { Lancement } from "../commun/contrat.ts";
import type { Services } from "./services.ts";
import { authenticode, liste, powershell } from "./windows.ts";

type Brut = { nom: string; commande: string; fichier: string; source: "HKCU" | "HKLM" | "HKLM32" | "dossier" | "dossier-commun"; etat: number | null; existe: boolean };
const SOURCES = { HKCU: "Registre, ton compte", HKLM: "Registre, tout le PC", HKLM32: "Registre, tout le PC", dossier: "Dossier Démarrage", "dossier-commun": "Dossier Démarrage commun" };
let connus = new Map<string, Lancement & { brut: Brut }>();

// Windows note 02 ou 06 pour actif, 03 ou 07 pour coupe. Rien = actif
export const estActif = (etat: number | null) => etat == null || etat % 2 === 0;

const SCRIPT = `
  $l=[Collections.ArrayList]@();$ap='Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\';
  function etat($ruche,$cle,$nom){$p=Get-ItemProperty -LiteralPath ($ruche+':\\'+$ap+$cle) -ErrorAction SilentlyContinue;if($p -and $p.PSObject.Properties[$nom]){[int]$p.PSObject.Properties[$nom].Value[0]}else{$null}};
  function fichier($c){$c=[Environment]::ExpandEnvironmentVariables($c).Trim();if($c -match '^"([^"]+)"'){$matches[1]}elseif($c -match '^(.+?\\.(exe|bat|cmd|vbs|js|ps1|com|lnk))(\\s|$)'){$matches[1]}else{($c -split ' ')[0]}};
  foreach($r in @(@('HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run','HKCU','HKCU','Run'),@('HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run','HKLM','HKLM','Run'),@('HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Run','HKLM32','HKLM','Run32'))){
  $k=Get-Item -LiteralPath $r[0] -ErrorAction SilentlyContinue;if($k){foreach($n in $k.GetValueNames()){$c=[string]$k.GetValue($n);if($n -and $c){$f=fichier $c;[void]$l.Add(@{nom=$n;commande=$c;fichier=$f;source=$r[1];etat=(etat $r[2] $r[3] $n);existe=[bool](Get-Command $f -ErrorAction SilentlyContinue)})}}}};
  $w=New-Object -ComObject WScript.Shell;
  foreach($d in @(@([Environment]::GetFolderPath('Startup'),'dossier','HKCU'),@([Environment]::GetFolderPath('CommonStartup'),'dossier-commun','HKLM'))){if($d[0]){foreach($x in @(Get-ChildItem -LiteralPath $d[0] -File -Force -ErrorAction SilentlyContinue|Where-Object{$_.Name -ne 'desktop.ini'})){$f=$x.FullName;if($x.Extension -eq '.lnk'){try{$t=$w.CreateShortcut($x.FullName).TargetPath;if($t){$f=$t}}catch{}};[void]$l.Add(@{nom=$x.Name;commande=$x.FullName;fichier=$f;source=$d[1];etat=(etat $d[2] 'StartupFolder' $x.Name);existe=(Test-Path -LiteralPath $f)})}}};
  ConvertTo-Json -Compress -InputObject @($l)`.replace(/\n\s*/g, "");

export async function listerDemarrage(): Promise<Lancement[]> {
  const l = liste(await powershell<Brut | Brut[]>(SCRIPT));
  const s = new Map((await authenticode([...new Set(l.filter((x) => x.existe && /^[a-z]:\\/i.test(x.fichier)).map((x) => x.fichier))].slice(0, 80)).catch(() => [])).map((x) => [x.chemin, x]));
  connus = new Map(l.map((b) => {
    const id = `${b.source}|${b.nom}`, g = s.get(b.fichier);
    return [id, { id, nom: b.nom.replace(/\.(lnk|url)$/i, ""), commande: b.commande, fichier: b.fichier, source: SOURCES[b.source], actif: estActif(b.etat), modifiable: b.source === "HKCU" || b.source === "dossier", editeur: g?.editeur ?? "", signature: g?.etat ?? "", existe: b.existe, brut: b }];
  }));
  return [...connus.values()].map(({ brut: _, ...x }) => x).sort((a, b) => Number(b.actif) - Number(a.actif) || a.nom.localeCompare(b.nom));
}

export async function changerDemarrage(s: Services, id: string, actif: boolean): Promise<Lancement> {
  const x = connus.get(id);
  if (!x) throw new Error("Programme introuvable, actualise la liste");
  if (!x.modifiable) throw new Error("Celui-ci concerne tout le PC. Change-le dans le Gestionnaire des tâches");
  const etat = await powershell<number>(`
    $c='HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\'+$v.cle;if(-not(Test-Path -LiteralPath $c)){[void](New-Item -Path $c -Force)};
    $b=New-Object byte[] 12;if($v.actif){$b[0]=2}else{$b[0]=3;[BitConverter]::GetBytes([DateTime]::UtcNow.ToFileTimeUtc()).CopyTo($b,4)};
    Set-ItemProperty -LiteralPath $c -Name $v.nom -Value $b -Type Binary;[int](Get-ItemProperty -LiteralPath $c).PSObject.Properties[$v.nom].Value[0]`.replace(/\n\s*/g, ""), { cle: x.brut.source === "HKCU" ? "Run" : "StartupFolder", nom: x.brut.nom, actif });
  if (estActif(etat) !== actif) throw new Error("Windows n'a pas gardé le changement");
  x.actif = actif;
  s.base.noter("demarrage", `${x.nom} ${actif ? "activé" : "coupé"} au démarrage`, { nombre: 1, taille: 0, ignores: [] }, [{ chemin: x.commande }]);
  const { brut: _, ...propre } = x;
  return propre;
}
