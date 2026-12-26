// L'IA est facultative. Eteinte, rien ne sort du PC
import type { InfosIA, Message, Reglages } from "../commun/contrat.ts";
import type { Services } from "./services.ts";

export const FOURNISSEURS: InfosIA["fournisseurs"] = [
  { id: "gemini", nom: "Google Gemini", adresse: "https://generativelanguage.googleapis.com/v1beta/openai", cle: "https://aistudio.google.com/apikey", local: false },
  { id: "mistral", nom: "Mistral AI", adresse: "https://api.mistral.ai/v1", cle: "https://console.mistral.ai/api-keys", local: false },
  { id: "anthropic", nom: "Claude (Anthropic)", adresse: "https://api.anthropic.com/v1", cle: "https://console.anthropic.com/settings/keys", local: false },
  { id: "openai", nom: "OpenAI", adresse: "https://api.openai.com/v1", cle: "https://platform.openai.com/api-keys", local: false },
  { id: "groq", nom: "Groq", adresse: "https://api.groq.com/openai/v1", cle: "https://console.groq.com/keys", local: false },
  { id: "ollama", nom: "Ollama, sur ce PC", adresse: "http://127.0.0.1:11434/v1", cle: "https://ollama.com/download", local: true },
];

async function appel(s: Services, r: Reglages["ia"], chemin: string, corps?: unknown): Promise<unknown> {
  const f = FOURNISSEURS.find((x) => x.id === r.fournisseur);
  if (!f) throw new Error("Fournisseur inconnu");
  const cle = await s.secret("ia_" + f.id);
  if (!cle && !f.local) throw new Error("Il manque la clé. Ajoute-la dans Réglages");
  const h: Record<string, string> = { "Content-Type": "application/json", ...(f.id === "anthropic" ? { "x-api-key": cle, "anthropic-version": "2023-06-01" } : cle ? { Authorization: `Bearer ${cle}` } : {}) };
  let x: Response;
  try { x = await fetch((r.adresse || f.adresse).replace(/\/$/, "") + chemin, { method: corps ? "POST" : "GET", headers: h, body: corps ? JSON.stringify(corps) : undefined, redirect: "error", signal: AbortSignal.timeout(90_000) }); } catch { throw new Error(f.local ? "Ollama ne répond pas. Est-il lancé ?" : "L'IA est injoignable. Vérifie ta connexion"); }
  if (!x.ok) throw new Error(x.status === 401 || x.status === 403 ? "La clé est refusée" : x.status === 404 ? "Ce modèle n'existe pas chez ce fournisseur" : x.status === 429 ? "Trop de demandes, ou plus de crédit. Réessaie plus tard" : `L'IA a répondu avec l'erreur ${x.status}`);
  return x.json();
}
export async function modeles(s: Services): Promise<string[]> {
  const r = (await appel(s, s.base.reglages().ia, "/models")) as { data?: { id: string }[] };
  return (r.data ?? []).map((m) => String(m.id).replace(/^models\//, "")).sort();
}
export async function demanderIA(s: Services, systeme: string, messages: Message[]): Promise<string> {
  const r = s.base.reglages().ia;
  if (!r.active) throw new Error("L'IA est désactivée");
  if (!r.modele) throw new Error("Choisis un modèle dans Réglages");
  const l = messages.slice(-10).map((m) => ({ role: m.role === "moi" ? "user" : "assistant", content: m.texte.slice(0, 16_000) }));
  while (l[0]?.role === "assistant") l.shift();
  const x = (r.fournisseur === "anthropic" ? await appel(s, r, "/messages", { model: r.modele, max_tokens: 2000, system: systeme, messages: l }) : await appel(s, r, "/chat/completions", { model: r.modele, messages: [{ role: "system", content: systeme }, ...l] })) as { content?: { text?: string }[]; choices?: { message?: { content?: string } }[] };
  const t = (x.content?.map((c) => c.text ?? "").join("") || x.choices?.[0]?.message?.content || "").trim();
  if (!t) throw new Error("L'IA n'a rien répondu. Réessaie");
  return t;
}
