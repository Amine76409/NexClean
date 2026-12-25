// Le seul passage entre la page et le gardien
import { contextBridge, ipcRenderer, webUtils } from "electron";
import type { Pont, Progres } from "../commun/contrat.ts";

const pont: Pont = {
  async appeler(nom, ...args) {
    const r = await ipcRenderer.invoke("nexclean", nom, args[0]);
    if (r.erreur) throw new Error(r.erreur);
    return r.ok;
  },
  surProgres(f) {
    const g = (_: unknown, p: Progres) => f(p);
    ipcRenderer.on("progres", g);
    return () => ipcRenderer.off("progres", g);
  },
  cheminDe: (f) => webUtils.getPathForFile(f),
};
contextBridge.exposeInMainWorld("nexclean", pont);
