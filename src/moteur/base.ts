// Le stockage local : reglages et historique, dans un fichier SQLite
import { DatabaseSync } from "node:sqlite";
import type { Bilan, Operation, Reglages } from "../commun/contrat.ts";

export const DEFAUT: Reglages = {
  ageTemporaires: 24, ageTelechargements: 90, tailleDoublons: 100, exclusions: ["node_modules", ".git", ".venv", "venv"],
  ia: { active: false, fournisseur: "gemini", modele: "", adresse: "" },
};

type Details = Operation["details"];

export class Base {
  private db: DatabaseSync;
  constructor(fichier: string) {
    this.db = new DatabaseSync(fichier);
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS reglages(cle TEXT PRIMARY KEY, valeur TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS operations(id INTEGER PRIMARY KEY, quand INTEGER, module TEXT, titre TEXT, nombre INTEGER, taille INTEGER, annulable INTEGER, annulee INTEGER DEFAULT 0, details TEXT);`);
  }
  fermer() { this.db.close(); }

  reglages(): Reglages {
    const l = this.db.prepare("SELECT valeur FROM reglages WHERE cle='tout'").get() as { valeur: string } | undefined;
    if (!l) return structuredClone(DEFAUT);
    try {
      const r = JSON.parse(l.valeur);
      return verifier({ ...DEFAUT, ...r, ia: { ...DEFAUT.ia, ...r.ia } });
    } catch { return structuredClone(DEFAUT); }
  }
  garder(r: Reglages): Reglages {
    const ok = verifier(r);
    this.db.prepare("INSERT INTO reglages VALUES('tout',?) ON CONFLICT(cle) DO UPDATE SET valeur=excluded.valeur").run(JSON.stringify(ok));
    return ok;
  }

  // noter est appele par chaque action qui change quelque chose sur le disque
  noter(module: string, titre: string, b: Bilan, details: Details, annulable = false): number {
    const r = this.db.prepare("INSERT INTO operations(quand,module,titre,nombre,taille,annulable,details) VALUES(?,?,?,?,?,?,?)")
      .run(Date.now(), module, titre, b.nombre, b.taille, annulable ? 1 : 0, JSON.stringify([...details, ...b.ignores].slice(0, 20000)));
    return Number(r.lastInsertRowid);
  }
  historique(): Operation[] {
    return (this.db.prepare("SELECT * FROM operations ORDER BY quand DESC, id DESC LIMIT 300").all() as Record<string, unknown>[]).map((o) => ({ ...lire(o), details: lire(o).details.slice(0, 400) }));
  }
  operation(id: number): Operation | null {
    const o = this.db.prepare("SELECT * FROM operations WHERE id=?").get(id) as Record<string, unknown> | undefined;
    return o ? lire(o) : null;
  }
  annulee(id: number) { this.db.prepare("UPDATE operations SET annulee=1 WHERE id=?").run(id); }
  effacer() { this.db.exec("DELETE FROM operations"); }
  liberes(depuis: number): number {
    return Number((this.db.prepare("SELECT coalesce(sum(taille),0) t FROM operations WHERE quand>=? AND module IN ('nettoyage','doublons','disque')").get(depuis) as { t: number }).t);
  }
}

const lire = (o: Record<string, unknown>): Operation => ({ id: Number(o.id), quand: Number(o.quand), module: String(o.module), titre: String(o.titre), nombre: Number(o.nombre), taille: Number(o.taille), annulable: !!o.annulable, annulee: !!o.annulee, details: JSON.parse(String(o.details)) });

export function verifier(r: Reglages): Reglages {
  const entre = (nom: string, v: number, a: number, b: number) => { if (!Number.isFinite(v) || v < a || v > b) throw new Error(`${nom} : choisis un nombre entre ${a} et ${b}`); return Math.round(v); };
  if (!Array.isArray(r.exclusions) || r.exclusions.some((x) => typeof x !== "string" || x.length > 260) || r.exclusions.length > 200) throw new Error("La liste des dossiers ignorés est incorrecte");
  const a = String(r.ia.adresse ?? "").trim();
  if (a) {
    const u = URL.canParse(a) ? new URL(a) : null;
    if (!u || !(u.protocol === "https:" || (u.protocol === "http:" && ["127.0.0.1", "localhost"].includes(u.hostname)))) throw new Error("L'adresse de l'IA doit commencer par https:// (ou http:// sur ce PC)");
  }
  return {
    ageTemporaires: entre("Âge des fichiers temporaires", r.ageTemporaires, 1, 8760), ageTelechargements: entre("Âge des téléchargements", r.ageTelechargements, 7, 3650),
    tailleDoublons: entre("Taille minimum des doublons", r.tailleDoublons, 1, 1_000_000), exclusions: [...new Set(r.exclusions.map((x) => x.trim()).filter(Boolean))],
    ia: { active: !!r.ia.active, fournisseur: String(r.ia.fournisseur), modele: String(r.ia.modele ?? "").trim().slice(0, 120), adresse: a },
  };
}
