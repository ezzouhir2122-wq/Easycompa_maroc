// IA facultative (Claude). Désactivée par défaut ; ne reçoit des données qu'avec AI_ALLOW_DATA_SHARING=true. Le moteur recalcule tout.
import { rateLimit } from "./auth";
export const aiEnabled = () => !!process.env.ANTHROPIC_API_KEY && process.env.AI_ALLOW_DATA_SHARING === "true";
export async function askClaude(userId: string, system: string, user: string, maxTokens = 700): Promise<string | null> {
  if (!aiEnabled()) return null;
  if (!rateLimit("ai:" + userId, Number(process.env.AI_RATE_LIMIT_PER_HOUR ?? 30))) throw new Error("Limite de requêtes IA atteinte pour cette heure.");
  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "content-type": "application/json", "x-api-key": process.env.ANTHROPIC_API_KEY!, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: process.env.ANTHROPIC_MODEL ?? "claude-sonnet-5-5", max_tokens: maxTokens, system, messages: [{ role: "user", content: user }] }), signal: AbortSignal.timeout(20000) });
    if (!r.ok) return null;
    const j = await r.json(); return j.content?.[0]?.text ?? null;
  } catch { return null; } // IA indisponible : les fonctions déterministes continuent
}
