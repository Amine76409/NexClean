// Fabrique NexClean-Installation.exe : l'application, puis l'installateur NSIS
import { packager } from "@electron/packager";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { cp, mkdir, readdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";

const { version } = JSON.parse(readFileSync("package.json", "utf8"));
await rm("sortie", { recursive: true, force: true });
await mkdir("sortie/app", { recursive: true });
await cp("dist", "sortie/app/dist", { recursive: true });
await writeFile("sortie/app/package.json", JSON.stringify({ name: "nexclean", productName: "NexClean", version, main: "dist/principal.cjs" }));
const [dossier] = await packager({
  dir: "sortie/app", out: "sortie", platform: "win32", arch: "x64", name: "NexClean", executableName: "NexClean", overwrite: true, asar: false, icon: "installateur/nexclean.ico", appVersion: version, appCopyright: "Amine Kouaidi",
  electronVersion: JSON.parse(readFileSync("node_modules/electron/package.json", "utf8")).version, electronLanguages: ["fr", "en-US"], win32metadata: { CompanyName: "Amine Kouaidi", FileDescription: "NexClean", ProductName: "NexClean" },
});
// Le chemin des fichiers est fait par Node, avec les bons separateurs pour le systeme (antislash sur Windows)
const source = path.resolve(dossier), contenu = await readdir(source).catch(() => []);
console.log(`Application emballee dans ${source} : ${contenu.length} elements`);
if (!contenu.length) throw new Error("Le dossier de l'application est vide : l'installateur ne peut pas etre fabrique");
const nsis = [process.env["ProgramFiles(x86)"] && path.join(process.env["ProgramFiles(x86)"], "NSIS", "makensis.exe"), "/usr/bin/makensis"].find((x) => x && existsSync(x)) ?? "makensis";
execFileSync(nsis, ["-V2", "-INPUTCHARSET", "UTF8", `-DVERSION=${version}`, `-DSOURCE=${source}`, `-DFICHIERS=${path.join(source, "*.*")}`, `-DSORTIE=${path.resolve("sortie/NexClean-Installation.exe")}`, "installateur/nexclean.nsi"].map((x) => (process.platform === "win32" ? x.replace(/^-/, "/") : x)), { stdio: "inherit" });
console.log(`sortie/NexClean-Installation.exe, ${Math.round((await stat("sortie/NexClean-Installation.exe")).size / 1048576)} Mo`);
