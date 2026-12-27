// Le dialogue avec Windows. Les scripts sont fixes : les valeurs passent par une
// variable, jamais dans le texte du script, donc rien ne peut etre injecte
import { spawn } from "node:child_process";
import path from "node:path";

export const surWindows = process.platform === "win32";
const racine = process.env.SystemRoot || "C:\\Windows";
const PS = path.join(racine, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");

export function lancer(programme: string, args: string[], o: { env?: Record<string, string>; delai?: number; signal?: AbortSignal } = {}): Promise<{ code: number; sortie: string; erreur: string }> {
  return new Promise((ok, non) => {
    const env: NodeJS.ProcessEnv = { ...process.env, ...o.env };
    // PowerShell 7 laisse ses modules dans PSModulePath : le PowerShell de Windows (5.1) ne doit pas les charger
    if (programme === PS) for (const k of Object.keys(env)) if (k.toLowerCase() === "psmodulepath") delete env[k];
    const p = spawn(programme, args, { windowsHide: true, env, timeout: o.delai ?? 60_000, signal: o.signal, stdio: ["ignore", "pipe", "pipe"] });
    const s: Buffer[] = [], e: Buffer[] = [];
    p.stdout.on("data", (x: Buffer) => s.push(x));
    p.stderr.on("data", (x: Buffer) => e.push(x));
    p.on("error", non);
    p.on("close", (code) => ok({ code: code ?? -1, sortie: Buffer.concat(s).toString("utf8"), erreur: Buffer.concat(e).toString("utf8") }));
  });
}

export async function powershell<T>(script: string, valeurs: Record<string, unknown> = {}, delai = 60_000): Promise<T> {
  if (!surWindows) throw new Error("Disponible seulement sur Windows");
  const r = await lancer(PS, ["-NoProfile", "-NonInteractive", "-Command", `$ErrorActionPreference='Stop';$ProgressPreference='SilentlyContinue';[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false);$v=$env:NEXCLEAN_VALEURS|ConvertFrom-Json;${script}`], { env: { NEXCLEAN_VALEURS: JSON.stringify(valeurs) }, delai });
  if (r.code !== 0) throw new Error(r.erreur.split(/\r?\n/).map((x) => x.trim()).filter(Boolean)[0]?.slice(0, 300) || "Windows n'a pas répondu");
  const t = r.sortie.replace(/^\uFEFF/, "").trim();
  return (t ? JSON.parse(t) : null) as T;
}
// ConvertTo-Json renvoie un objet seul au lieu d'une liste d'un element
export const liste = <T>(x: T | T[] | null): T[] => (x == null ? [] : Array.isArray(x) ? x : [x]);

export async function corbeilleWindows(): Promise<{ taille: number; nombre: number } | null> {
  if (!surWindows) return null;
  return powershell(`$s=0;$n=0;foreach($i in (New-Object -ComObject Shell.Application).NameSpace(10).Items()){$n++;$t=$i.ExtendedProperty('Size');if($t){$s+=[int64]$t}};@{taille=$s;nombre=$n}|ConvertTo-Json -Compress`);
}
export const viderCorbeille = () => powershell<null>("Clear-RecycleBin -Force -ErrorAction Stop");

export const gestionnaire = () => { spawn(path.join(racine, "System32", "Taskmgr.exe"), ["/0", "/startup"], { detached: true, stdio: "ignore" }).on("error", () => {}).unref(); };
export const ouvrirCorbeille = () => { spawn(path.join(racine, "explorer.exe"), ["shell:RecycleBinFolder"], { detached: true, stdio: "ignore" }).on("error", () => {}).unref(); };

export type Signature = { chemin: string; etat: string; editeur: string };
// authenticode demande a Windows qui a signe chaque programme
export async function authenticode(chemins: string[]): Promise<Signature[]> {
  if (!surWindows || !chemins.length) return [];
  return liste(await powershell<Signature | Signature[]>(
    `ConvertTo-Json -Compress -InputObject @(foreach($c in $v.chemins){try{$s=Get-AuthenticodeSignature -LiteralPath $c;$n='';if($s.SignerCertificate){$n=$s.SignerCertificate.GetNameInfo('SimpleName',$false)};@{chemin=$c;etat=[string]$s.Status;editeur=$n}}catch{@{chemin=$c;etat='Inconnu';editeur=''}}})`, { chemins }, 120_000));
}
