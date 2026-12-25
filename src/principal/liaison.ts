// Lance le moteur dans un autre processus. S'il plante, la fenetre reste ouverte
import { utilityProcess, type UtilityProcess } from "electron";
import type { Api, Nom, Progres } from "../commun/contrat.ts";

type Services = { corbeille(chemin: string): Promise<void>; secret(nom: string): string; permettre(chemin: string): Promise<string> };
type Attente = { ok(v: unknown): void; non(e: Error): void };

export class Liaison {
  private p: UtilityProcess | null = null;
  private attente = new Map<number, Attente>();
  private n = 0;
  private fini = false;
  constructor(private fichier: string, private donnees: string, private progres: (p: Progres) => void, private services: Services) { this.lancer(); }

  private lancer() {
    const p = utilityProcess.fork(this.fichier, [this.donnees], { serviceName: "NexClean moteur", stdio: "inherit" });
    this.p = p;
    p.on("message", (m: { type: string; id: number; ok?: unknown; erreur?: string; progres?: Progres; service?: keyof Services; arg?: string }) => {
      if (m.type === "progres") return this.progres(m.progres!);
      if (m.type === "service") return void this.servir(p, m.id, m.service!, m.arg!);
      const a = this.attente.get(m.id);
      this.attente.delete(m.id);
      m.erreur ? a?.non(new Error(m.erreur)) : a?.ok(m.ok);
    });
    p.on("exit", () => {
      for (const a of this.attente.values()) a.non(new Error("Le moteur s'est arrêté. Il vient de redémarrer, réessaie"));
      this.attente.clear();
      if (!this.fini) setTimeout(() => this.lancer(), 500);
    });
  }

  private async servir(p: UtilityProcess, id: number, nom: keyof Services, arg: string) {
    try { p.postMessage({ type: "service", id, ok: await this.services[nom](arg) }); }
    catch (e) { p.postMessage({ type: "service", id, erreur: e instanceof Error ? e.message : String(e) }); }
  }

  appeler<N extends Nom>(nom: N, args: Api[N][0]): Promise<Api[N][1]> {
    return new Promise((ok, non) => {
      const id = ++this.n;
      this.attente.set(id, { ok: ok as (v: unknown) => void, non });
      this.p!.postMessage({ type: "appel", id, nom, args });
    });
  }
  fermer() { this.fini = true; this.p?.kill(); }
}
