import { z } from "zod";
import { handle } from "@/lib/api";
import { apiCtx } from "@/lib/session";
import { parseOperation } from "@/lib/engine/nlp";
import { enrich, toParams, propose, paramsSchema, fromParams } from "@/lib/proposal";
import { askClaude, aiEnabled } from "@/lib/ai";

export const POST = (req: Request) => handle(async () => {
  const ctx = await apiCtx();
  const b = z.object({ text: z.string().min(3).max(1000), params: paramsSchema.optional(), answers: z.record(z.string(), z.any()).optional() }).parse(await req.json());
  let recognized: string[] = []; let raw: Record<string, unknown> | null = (b.params as Record<string, unknown>) ?? null; let usedAi = false;
  if (!raw) {
    const r = parseOperation(b.text); raw = r.params ? fromParams(r.params) : null; recognized = r.recognized;
    if (!raw && aiEnabled()) { // repli IA : propose un type d'opération, le moteur valide
      const kinds = (await import("@/lib/engine/ops")).OPS.map((o) => o.kind).join(", ");
      const out = await askClaude(ctx.userId, `Tu classes une opération comptable marocaine. Réponds UNIQUEMENT par un JSON {"kind": un de [${kinds}]} sans autre texte.`, b.text);
      try { const k = JSON.parse(out ?? "").kind; if (kinds.split(", ").includes(k)) { raw = { kind: k, label: b.text.slice(0, 120) }; usedAi = true; } } catch { /* ignoré */ }
    }
    if (!raw) return { unknown: true, message: "Je n'ai pas reconnu la nature de l'opération. Précisez (achat, vente, règlement, emprunt…) ou utilisez les formulaires guidés de « Nouvelle écriture ».", recognized: [] };
  }
  const merged = { ...raw, ...(b.answers ?? {}) };
  const params = toParams(merged);
  return { params: merged, recognized, usedAi, proposal: await enrich(propose(params)) };
});
