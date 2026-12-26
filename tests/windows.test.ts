// La 2e partie tourne seulement sur un vrai Windows (GitHub la lance a chaque envoi)
import { existsSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { analyserFichier, etatDefender, lireVerdict } from "../src/moteur/antivirus.ts";
import { changerDemarrage, estActif, listerDemarrage } from "../src/moteur/demarrage.ts";
import { decouperCommande, lireDate, listerLogiciels } from "../src/moteur/logiciels.ts";
import { chercherSuspects } from "../src/moteur/suspects.ts";
import { authenticode, corbeilleWindows, powershell } from "../src/moteur/windows.ts";
import { atelier, type Atelier } from "./outils.ts";

let a: Atelier;
beforeEach(async () => { a = await atelier(); });
afterEach(() => a.fin());

test("dans le doute, Defender ne dit jamais « propre »", () => {
  expect(lireVerdict("x", 0, "Scanning x found no threats.").resultat).toBe("propre");
  expect(lireVerdict("x", 2, "Scanning x found 1 threats.\n\nThreat                  : Virus:DOS/EICAR_Test_File\n")).toMatchObject({ resultat: "menace", menace: "Virus:DOS/EICAR_Test_File" });
  expect(lireVerdict("x", 2, "CmdTool: Failed with hr = 0x800106ba").resultat).toBe("erreur");
  expect(lireVerdict("x", 0, "").resultat).toBe("erreur");
});

test("comprend les commandes de désinstallation", () => {
  expect(decouperCommande('"C:\\Program Files\\A\\u.exe" /S')).toEqual({ programme: "C:\\Program Files\\A\\u.exe", options: "/S" });
  expect(decouperCommande("C:\\Program Files\\A B\\u.exe /x")).toEqual({ programme: "C:\\Program Files\\A B\\u.exe", options: "/x" });
  expect(decouperCommande("MsiExec.exe /I{12345678-1234-1234-1234-123456789012}")).toEqual({ programme: "msiexec.exe", options: "/X{12345678-1234-1234-1234-123456789012}" });
  expect(decouperCommande("")).toBeNull();
  expect(new Date(lireDate("20261225")).getMonth()).toBe(11);
  expect(estActif(2) && estActif(6) && estActif(null) && !estActif(3)).toBe(true);
});

test("trouve les fichiers à regarder", async () => {
  await a.ecrire("facture.pdf.exe", "MZ..."); await a.ecrire("photo.jpg", Buffer.from("MZ aaaa")); await a.ecrire("normal.txt", "bonjour");
  await a.ecrire("s.ps1", "vssadmin delete shadows /all");
  const r = await chercherSuspects([a.racine]);
  expect(r.examines).toBe(4);
  expect(r.suspects.filter((s) => s.niveau === "danger")).toHaveLength(3);
});

describe.runIf(process.platform === "win32")("sur un vrai Windows", () => {
  test("PowerShell garde les accents et ne laisse rien s'injecter", async () => {
    const piege = `é ' " ; $(whoami) \u0060n`;
    expect(await powershell("ConvertTo-Json -Compress -InputObject $v.x", { x: piege })).toBe(piege);
    await expect(powershell("throw 'raté'")).rejects.toThrow("raté");
  });
  test("lit les logiciels installés", async () => {
    const l = await listerLogiciels();
    expect(l.length).toBeGreaterThan(3);
    expect(l.every((x) => x.nom && x.id)).toBe(true);
  });
  test("coupe puis réactive un programme au démarrage", async () => {
    const cle = "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run";
    await powershell("if(-not(Test-Path $v.cle)){[void](New-Item -Path $v.cle -Force)};Set-ItemProperty -Path $v.cle -Name 'NexClean essai' -Value $v.c", { cle, c: '"C:\\Windows\\System32\\notepad.exe" /x' });
    try {
      const x = (await listerDemarrage()).find((y) => y.nom === "NexClean essai")!;
      expect(x).toMatchObject({ actif: true, modifiable: true, existe: true, fichier: "C:\\Windows\\System32\\notepad.exe" });
      expect(x.editeur).toMatch(/Microsoft/);
      await changerDemarrage(a.s, x.id, false);
      expect((await listerDemarrage()).find((y) => y.id === x.id)!.actif).toBe(false);
      await changerDemarrage(a.s, x.id, true);
      expect((await listerDemarrage()).find((y) => y.id === x.id)!.actif).toBe(true);
    } finally { await powershell("Remove-ItemProperty -Path $v.cle -Name 'NexClean essai';Remove-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run' -Name 'NexClean essai' -ErrorAction SilentlyContinue", { cle }); }
  });
  test("vérifie une signature et lit la corbeille", async () => {
    const [s] = await authenticode(["C:\\Windows\\explorer.exe"]);
    expect(s).toMatchObject({ etat: "Valid" });
    expect(await corbeilleWindows()).toMatchObject({ taille: expect.any(Number), nombre: expect.any(Number) });
  });
  test("parle à Defender, ou explique pourquoi il ne répond pas", async () => {
    const d = await etatDefender();
    expect(typeof d.disponible).toBe("boolean");
    if (!d.disponible || !d.actif) expect(d.raison).toBeTruthy();
    const f = await a.ecrire("propre.txt", "bonjour"), v = await analyserFichier(a.s, f, false);
    expect(["propre", "erreur", "indisponible"]).toContain(v.resultat);
    expect(existsSync(f)).toBe(true);
    console.log("Defender :", d.disponible, d.actif, d.raison ?? "", "→", v.resultat, v.detail);
  });
});
