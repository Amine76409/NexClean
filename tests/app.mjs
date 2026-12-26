// Ouvre la vraie application et clique dedans, comme un utilisateur
import { mkdir, mkdtemp, readdir, realpath, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import electron from "electron";
import { _electron } from "playwright-core";

const win = process.platform === "win32", d = await realpath(await mkdtemp(path.join(tmpdir(), "nexclean-app-"))), p = (...x) => path.join(d, ...x), vues = process.env.VUES;
const ecrire = async (n, c) => { await mkdir(path.dirname(p(n)), { recursive: true }); await writeFile(p(n), c); };
await ecrire("vrac/plage.jpg", Buffer.alloc(400_000, 3)); await ecrire("vrac/plage (1).jpg", Buffer.alloc(400_000, 3)); await ecrire("vrac/cv.pdf", "%PDF-1.4 essai"); await ecrire("vrac/film.mp4", Buffer.alloc(3_000_000, 1)); await ecrire("vrac/facture.pdf.exe", "MZ essai");
await ecrire("doc.md", "# Mon sujet\n\n" + "Une phrase simple pour voir la note de ce document. ".repeat(14) + "\n\n# La suite\n\nEncore un peu de texte pour finir.");
const maison = p("maison"); await mkdir(path.join(maison, "Downloads"), { recursive: true }); await ecrire("maison/AppData/Local/CrashDumps/vieux.dmp", Buffer.alloc(9000, 1));

const app = await _electron.launch({ executablePath: electron, args: [".", ...(win ? [] : ["--no-sandbox"])], env: { ...process.env, NEXCLEAN_DONNEES: p("donnees"), ...(win ? {} : { HOME: maison }) } });
const erreurs = [];
try {
  const f = await app.firstWindow();
  f.on("console", (m) => m.type() === "error" && erreurs.push(m.text())); f.on("pageerror", (e) => erreurs.push(String(e)));
  await f.setViewportSize({ width: 1440, height: 900 }).catch(() => {});
  const photo = async (n) => { if (vues) { await f.waitForTimeout(500); await f.screenshot({ path: path.join(vues, n + ".png") }); } };
  const aller = (n) => f.getByRole("navigation", { name: "Pages" }).getByRole("button", { name: n, exact: true }).click();
  const choisir = (c) => app.evaluate(({ dialog }, c) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [c] }); }, c);
  const attendre = (t) => f.getByText(t).first().waitFor({ timeout: 90_000 });
  await attendre("libres sur"); await photo("accueil"); console.log("ok accueil");

  // La page ne peut ni lire un dossier non choisi, ni appeler autre chose que le contrat
  const refus = (n, a) => f.evaluate(async ([n, a]) => { try { await window.nexclean.appeler(n, a); return "ACCEPTÉ"; } catch (e) { return e.message; } }, [n, a]);
  assert.match(await refus("rangement.prevoir", { racine: d, methode: "type" }), /Choisis d'abord/);
  assert.match(await refus("constructor", {}), /inconnue/i);
  assert.match(await refus("lien", { adresse: "https://pirate.fr" }), /refusée/);
  assert.equal(await f.evaluate(() => typeof window.require + typeof window.process), "undefinedundefined");
  console.log("ok demandes interdites refusées");

  await aller("Disque"); await choisir(p("vrac")); await f.getByRole("button", { name: "Un dossier" }).first().click();
  await f.locator("canvas").waitFor(); await attendre("film.mp4"); await photo("disque"); console.log("ok disque");

  await aller("Doublons"); await f.getByRole("button", { name: /Autre dossier/ }).click(); await f.getByRole("button", { name: "Chercher les doublons" }).click();
  await attendre("1 groupe"); await f.getByRole("button", { name: "Cocher les copies en trop" }).click(); await photo("doublons");
  assert.equal(await f.locator(".copie input:checked").count(), 1);
  await f.locator(".copie input:not(:checked)").click(); assert.equal(await f.locator(".copie input:checked").count(), 1); // impossible de tout cocher
  await app.evaluate(({ shell }) => { shell.trashItem = async (c) => { const { rmSync } = process.getBuiltinModule("node:fs"); rmSync(c); }; });
  await f.getByRole("button", { name: "Mettre à la corbeille" }).click(); await photo("confirmation"); await f.locator("dialog").getByRole("button", { name: "Mettre à la corbeille" }).click();
  await attendre("1 fichier mis à la corbeille"); assert.equal((await readdir(p("vrac"))).filter((x) => x.startsWith("plage")).length, 1); console.log("ok doublons");

  await aller("Rangement"); await f.getByRole("button", { name: /Autre dossier/ }).click(); await attendre("Voici ce que ça donnerait"); await photo("rangement");
  await f.getByRole("button", { name: "Ranger", exact: true }).click(); await attendre("rangés"); assert.ok((await stat(p("vrac/Vidéos/film.mp4"))).isFile());
  await f.getByRole("button", { name: "Annuler ce rangement" }).click(); await attendre("en place"); assert.ok((await stat(p("vrac/film.mp4"))).isFile()); assert.ok(!(await readdir(p("vrac"))).includes("Vidéos")); console.log("ok rangement et annulation");

  await aller("Inspecteur"); await choisir(p("doc.md")); await f.getByRole("button", { name: "Choisir un fichier" }).click(); await attendre("Présentation"); await photo("inspecteur");
  await choisir(p("vrac/facture.pdf.exe")); await f.getByRole("button", { name: "Autre fichier" }).click(); await attendre("Double extension"); await photo("inspecteur-danger"); console.log("ok inspecteur");

  await aller("Nettoyage"); await f.getByRole("button", { name: "Lancer l'analyse" }).click(); await attendre("Cache des navigateurs"); await photo("nettoyage");
  if (!win) { await f.locator(".pied").getByRole("button", { name: "Nettoyer" }).click(); await f.locator("dialog").getByRole("button", { name: "Nettoyer" }).click(); await attendre("1 fichier nettoyé,"); }
  console.log("ok nettoyage");

  await aller("Assistant"); await f.getByRole("button", { name: "Pourquoi mon PC est lent ?" }).click(); await attendre("Calculé sur ce PC"); await photo("assistant");
  await f.getByRole("button", { name: "Voir le démarrage" }).click(); await (win ? f.getByText(/avec Windows\. Couper/).waitFor({ timeout: 90_000 }) : attendre("Liste indisponible")); await photo("demarrage");
  await aller("Logiciels"); if (win) await attendre(/\d+ logiciels?\./); else await attendre("Liste indisponible"); await photo("logiciels");
  await aller("Antivirus"); await attendre(win ? /Dernière analyse|Defender|antivirus/ : "existe seulement sur Windows"); await f.waitForTimeout(win ? 6000 : 0); await photo("antivirus");
  await aller("Historique"); await attendre("Doublons mis à la corbeille"); await photo("historique");
  await aller("Réglages"); await attendre("Garder les fichiers temporaires"); const x = f.getByLabel("ageTemporaires"); await x.fill("0"); await x.blur(); await attendre("choisis un nombre entre"); await photo("reglages"); console.log("ok pages Windows, historique et réglages");

  await app.evaluate(({ dialog }, c) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: c }); }, p("rapport.pdf"));
  await aller("Tableau de bord"); await f.getByRole("button", { name: "Rapport PDF" }).click(); await attendre("Rapport enregistré"); assert.ok((await stat(p("rapport.pdf"))).size > 5000); await photo("accueil2"); console.log("ok rapport PDF");
  if (vues) await writeFile(path.join(vues, "rapport.pdf"), await (await import("node:fs/promises")).readFile(p("rapport.pdf")));
  assert.deepEqual(erreurs, []);
  console.log("Tout marche.");
} catch (e) { if (vues) await (await app.firstWindow()).screenshot({ path: path.join(vues, "echec.png") }).catch(() => {}); console.error(erreurs); throw e; } finally { await app.close(); await rm(d, { recursive: true, force: true }).catch(() => {}); }
