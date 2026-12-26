// Les logiciels installes, et leur vrai programme de desinstallation
import { existsSync } from "node:fs";
import type { Logiciel } from "../commun/contrat.ts";
import type { Services } from "./services.ts";
import { liste, powershell } from "./windows.ts";

type Brut = { cle: string; nom: string; version: string; editeur: string; date: string; ko: number; commande: string; dossier: string; portee: Logiciel["portee"]; paquet?: string };
let connus = new Map<string, Brut>();

export function lireDate(d: string): number {
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(d ?? "");
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime() : 0;
}
// decouperCommande separe le programme de ses options : "C:\A B\u.exe" /x
export function decouperCommande(c: string): { programme: string; options: string } | null {
  const t = c.trim();
  const msi = /msiexec(?:\.exe)?\s+.*?(\{[0-9A-F-]{36}\})/i.exec(t);
  if (msi) return { programme: "msiexec.exe", options: `/X${msi[1]}` };
  const q = /^"([^"]+)"\s*(.*)$/.exec(t) ?? /^(.+?\.(?:exe|cmd|bat))(?:\s+(.*))?$/i.exec(t);
  return q ? { programme: q[1]!, options: q[2] ?? "" } : null;
}

export async function listerLogiciels(): Promise<Logiciel[]> {
  const r = liste(await powershell<Brut | Brut[]>(`
    $l=[Collections.ArrayList]@();
    foreach($r in @(@('HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall','utilisateur'),@('HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall','machine'),@('HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall','machine'))){
    foreach($k in @(Get-ChildItem -LiteralPath $r[0] -ErrorAction SilentlyContinue)){$p=Get-ItemProperty -LiteralPath $k.PSPath -ErrorAction SilentlyContinue;
    if(-not $p.DisplayName -or $p.SystemComponent -eq 1 -or $p.ParentKeyName){continue};
    [void]$l.Add(@{cle=$k.Name;nom=[string]$p.DisplayName;version=[string]$p.DisplayVersion;editeur=[string]$p.Publisher;date=[string]$p.InstallDate;ko=[int64]$(if($p.EstimatedSize){$p.EstimatedSize}else{0});commande=[string]$p.UninstallString;dossier=[string]$p.InstallLocation;portee=$r[1]})}};
    $noms=@{};try{foreach($a in Get-StartApps){$f=($a.AppID -split '!')[0];if(-not $noms[$f]){$noms[$f]=$a.Name}}}catch{};
    try{foreach($a in Get-AppxPackage|Where-Object{$_.SignatureKind -eq 'Store' -and -not $_.IsFramework -and -not $_.NonRemovable}){$n=$noms[$a.PackageFamilyName];if($n){[void]$l.Add(@{cle=$a.PackageFullName;nom=[string]$n;version=[string]$a.Version;editeur=(($a.Publisher -split ',')[0] -replace '^CN=','');date='';ko=0;commande='';dossier=[string]$a.InstallLocation;portee='store';paquet=$a.PackageFullName})}}}catch{};
    ConvertTo-Json -Compress -InputObject @($l)`.replace(/\n\s*/g, ""), {}, 90_000));
  const uniques = new Map<string, Brut>();
  for (const x of r) { const k = `${x.nom}|${x.version}`.toLowerCase(); if (!uniques.has(k)) uniques.set(k, x); }
  connus = new Map([...uniques.values()].map((x) => [x.cle, x]));
  return [...connus.values()].map((x) => ({ id: x.cle, nom: x.nom, version: x.version, editeur: /^[0-9A-F-]{36}$/i.test(x.editeur) ? "Microsoft Store" : x.editeur, installe: lireDate(x.date), taille: x.ko * 1024, portee: x.portee, desinstallable: !!x.paquet || !!decouperCommande(x.commande) })).sort((a, b) => a.nom.localeCompare(b.nom));
}

export async function desinstaller(s: Services, id: string): Promise<void> {
  const x = connus.get(id);
  if (!x) throw new Error("Logiciel introuvable, actualise la liste");
  if (x.paquet) await powershell("Remove-AppxPackage -Package $v.paquet", { paquet: x.paquet }, 180_000);
  else {
    const c = decouperCommande(x.commande);
    if (!c || (c.programme !== "msiexec.exe" && !existsSync(c.programme))) throw new Error("Son programme de désinstallation est introuvable. Essaie depuis les paramètres Windows");
    // Start-Process ouvre le vrai desinstalleur : c'est lui qui demande confirmation
    await powershell("if($v.options){Start-Process -FilePath $v.programme -ArgumentList $v.options}else{Start-Process -FilePath $v.programme}", c, 180_000);
  }
  s.base.noter("logiciels", x.paquet ? `${x.nom} désinstallé` : `Désinstallation lancée : ${x.nom}`, { nombre: 1, taille: 0, ignores: [] }, [{ chemin: x.dossier || x.nom }]);
}
