import { z } from "zod";
import { handle } from "@/lib/api";
import { apiCtx } from "@/lib/session";
import { createDraft, validateEntry, LedgerError } from "@/lib/ledger";
import { toParams, propose, toCents } from "@/lib/proposal";

const manual = z.object({ journalCode: z.string(), date: z.string(), reference: z.string().max(60), label: z.string().min(1).max(200), lines: z.array(z.object({ account: z.string(), label: z.string().optional(), debit: z.any(), credit: z.any() })).min(2) });
export const POST = (req: Request) => handle(async () => {
  const ctx = await apiCtx();
  const b = z.object({ params: z.any().optional(), manual: manual.optional(), validate: z.boolean().optional(), allowDuplicate: z.boolean().optional(), edited: manual.optional() }).parse(await req.json());
  let input;
  if (b.manual) {
    input = { fiscalYearId: ctx.fiscalYearId, journalCode: b.manual.journalCode, date: b.manual.date, reference: b.manual.reference, label: b.manual.label, origin: "MANUAL", lines: b.manual.lines.map((l) => ({ account: l.account, label: l.label, debit: l.debit ? toCents(l.debit) : 0, credit: l.credit ? toCents(l.credit) : 0 })) };
  } else {
    // Le serveur RECALCULE la proposition : les lignes envoyées par le navigateur ne sont jamais crues.
    const p = propose(toParams(b.params));
    if (p.status !== "OK") throw new LedgerError("Proposition incomplète ou bloquée : " + (p.errors.join(" ") || "informations manquantes."));
    input = { fiscalYearId: ctx.fiscalYearId, journalCode: p.journal, date: p.date, reference: p.reference, label: p.label, origin: "ASSISTANT", kind: p.kind, explanation: { reasoning: p.reasoning, assumptions: p.assumptions, review: p.review, lines: p.lines.map((l) => ({ account: l.account, why: l.why })) }, lines: p.lines.map((l) => ({ account: l.account, label: l.label, debit: l.debit, credit: l.credit })) };
  }
  const id = await createDraft(ctx, input);
  const issues = b.validate ? (await validateEntry(ctx, id, { allowDuplicate: b.allowDuplicate })).issues : [];
  return { id, validated: !!b.validate, issues };
});
