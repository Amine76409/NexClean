// Les indices de danger. Ce sont des indices, pas un verdict : l'antivirus decide
import type { Remarque } from "../../commun/contrat.ts";
import { extension } from "../parcours.ts";
import type { TypeReel } from "./types.ts";

const DOUBLE = /\.(pdf|docx?|xlsx?|pptx?|jpe?g|png|gif|txt|mp[34]|zip)\s*\.(exe|scr|com|bat|cmd|vbs|js|jse|wsf|ps1|hta|lnk|pif|msi)$/i;
const INVERSE = /[\u202A-\u202E\u2066-\u2069]/;

export function indicesNom(nom: string): Remarque[] {
  const r: Remarque[] = [];
  if (DOUBLE.test(nom)) r.push({ gravite: "danger", titre: "Double extension", texte: "Le nom imite un document, mais Windows l'exécuterait comme un programme." });
  if (INVERSE.test(nom)) r.push({ gravite: "danger", titre: "Nom piégé", texte: "Un caractère invisible inverse une partie du nom pour cacher la vraie extension." });
  if (/\s{6,}\.\w+$/.test(nom)) r.push({ gravite: "danger", titre: "Extension cachée par des espaces", texte: "La vraie extension est repoussée loin à droite pour que tu ne la voies pas." });
  return r;
}
export function indicesType(nom: string, t: TypeReel): Remarque[] {
  const e = extension(nom), r: Remarque[] = [];
  if (t.id !== "inconnu" && t.id !== "texte" && t.id !== "script" && e && !t.ext.includes(e)) {
    const grave = t.famille === "programme" || t.famille === "raccourci";
    // Beaucoup de formats sont en fait des ZIP ou des programmes renommes sans malice : simple information
    r.push(grave && /^\.(pdf|docx?|xlsx?|pptx?|jpe?g|png|gif|txt|mp[34]|zip|rtf|csv|html?)$/.test(e) ? { gravite: "danger", titre: "Faux type de fichier", texte: `Il se présente comme « ${e} », mais c'est en réalité : ${t.nom}.` } : { gravite: "info", titre: "Extension inhabituelle", texte: `Son contenu correspond à : ${t.nom}. L'extension « ${e} » dit autre chose.` });
  }
  if (t.famille === "programme") r.push({ gravite: "attention", titre: "C'est un programme", texte: "Ne l'ouvre que si tu sais d'où il vient. NexClean ne l'exécute jamais." });
  if (t.famille === "script") r.push({ gravite: "attention", titre: "C'est un script", texte: "Il peut donner des ordres à ton PC si tu l'ouvres. Lis-le avant dans un éditeur de texte." });
  if (t.id === "lnk") r.push({ gravite: "attention", titre: "C'est un raccourci", texte: "Un raccourci reçu par mail ou téléchargé est souvent un piège : il peut lancer une commande." });
  if (t.id === "iso") r.push({ gravite: "attention", titre: "Image disque", texte: "Des pirates utilisent ce format pour contourner les protections de Windows." });
  return r;
}
const COMMANDES: [RegExp, string][] = [
  [/powershell[^\n]{0,200}(-e(nc|ncodedcommand)?\s+[A-Za-z0-9+/=]{40,}|-w(indowstyle)?\s+hidden)/i, "PowerShell lancé en cachette ou avec une commande codée"], [/(downloadstring|downloadfile|invoke-webrequest|bitsadmin|certutil[^\n]{0,60}-urlcache|curl\s+[^\n]*https?:)/i, "Télécharge quelque chose sur Internet"],
  [/(frombase64string|\batob\(|eval\(|invoke-expression|\biex\b)/i, "Exécute un texte codé ou fabriqué"], [/(vssadmin[^\n]{0,40}delete|wbadmin[^\n]{0,30}delete|bcdedit[^\n]{0,60}recoveryenabled)/i, "Supprime les sauvegardes de Windows, comme un rançongiciel"],
  [/(currentversion\\run|schtasks[^\n]{0,60}\/create)/i, "Se lance avec Windows"], [/(add-mppreference|set-mppreference|disablerealtimemonitoring)/i, "Change les réglages de l'antivirus"],
];
export function indicesScript(texte: string): Remarque[] {
  return COMMANDES.filter(([m]) => m.test(texte)).map(([, t]) => ({ gravite: /sauvegardes|antivirus|cachette/.test(t) ? "danger" as const : "attention" as const, titre: t, texte: "Trouvé en lisant le script, sans l'exécuter. Un script normal peut aussi le faire." }));
}
