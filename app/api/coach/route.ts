import { z } from "zod";
import { handle } from "@/lib/api";
import { apiCtx } from "@/lib/session";
import { coachAnswer } from "@/lib/coach";
import { askClaude, aiEnabled } from "@/lib/ai";

export const POST = (req: Request) => handle(async () => {
  const ctx = await apiCtx();
  const b = z.object({ message: z.string().min(2).max(800), translate: z.string().max(4000).optional() }).parse(await req.json());
  if (b.translate) { // traduction : IA requise, aucun contenu d'écriture n'est envoyé (seulement le texte pédagogique déjà affiché)
    const out = await askClaude(ctx.userId, "Traduis fidèlement en arabe (MSA) ce texte de comptabilité marocaine. Garde les numéros de comptes et les montants tels quels. Réponds uniquement par la traduction.", b.translate, 1200);
    return { translation: out ?? null, message: out ? undefined : "Traduction indisponible : l'IA n'est pas configurée (ANTHROPIC_API_KEY, AI_ALLOW_DATA_SHARING)." };
  }
  const a = await coachAnswer(b.message);
  return { ...a, aiAvailable: aiEnabled() };
});
