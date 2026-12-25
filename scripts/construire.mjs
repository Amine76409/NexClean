// Fabrique les trois morceaux de l'application dans dist/
import { build } from "esbuild";
import { build as vite } from "vite";
import { copyFile, mkdir, rm } from "node:fs/promises";

await rm("dist", { recursive: true, force: true });
await mkdir("dist", { recursive: true });
const commun = { bundle: true, platform: "node", target: "node24", external: ["electron"], logLevel: "warning", legalComments: "none" };
await build({ ...commun, entryPoints: ["src/principal/index.ts"], outfile: "dist/principal.cjs", format: "cjs" });
await build({ ...commun, entryPoints: ["src/principal/pont.ts"], outfile: "dist/pont.cjs", format: "cjs" });
await build({
  ...commun, entryPoints: ["src/moteur/index.ts"], outfile: "dist/moteur.mjs", format: "esm",
  external: ["electron", "@napi-rs/canvas"],
  banner: { js: "import{createRequire as _r}from'node:module';const require=_r(import.meta.url);" },
});
await copyFile("node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs", "dist/pdf.worker.mjs");
await vite({ configFile: "vite.config.ts", logLevel: "warn" });
await copyFile("installateur/nexclean.ico", "dist/nexclean.ico");
console.log("NexClean est construit dans dist/");
