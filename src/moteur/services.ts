import type { Base } from "./base.ts";

// Ce que le moteur demande au gardien, car seul Electron sait le faire
export type Services = {
  base: Base;
  corbeille(chemin: string): Promise<void>;
  secret(nom: string): Promise<string>;
  permettre(chemin: string): Promise<string>;
};

let n = 0;
export const nouvelId = () => `${Date.now().toString(36)}-${++n}`;

// Memoire garde les dernieres analyses. L'interface ne renvoie que des numeros :
// elle ne peut pas demander de supprimer un chemin qui n'a pas ete montre
export class Memoire<T> {
  private m = new Map<string, T>();
  ajouter(v: T): string { const id = nouvelId(); this.m.set(id, v); if (this.m.size > 3) this.m.delete(this.m.keys().next().value!); return id; }
  lire(id: string): T { const v = this.m.get(id); if (!v) throw new Error("Cette analyse a expiré, relance-la"); return v; }
}
