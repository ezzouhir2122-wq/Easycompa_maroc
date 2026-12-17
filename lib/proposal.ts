import { z } from "zod";
import { prisma } from "./db";
import { buildProposal, Params, Proposal, OP_BY_KIND } from "./engine/ops";
import { parseMad } from "./money";

const num = (v: unknown) => (v === "" || v == null ? undefined : parseMad(v as string));
export const paramsSchema = z.object({
  kind: z.string(), date: z.string().optional(), reference: z.string().max(60).optional(), label: z.string().max(200).optional(),
  amount: z.any().optional(), amountType: z.enum(["HT", "TTC"]).optional(), vatRate: z.coerce.number().min(0).max(100).optional(), vatDeductible: z.coerce.boolean().optional(),
  settlement: z.enum(["CREDIT", "BANQUE", "CAISSE", "EFFET"]).optional(), assetType: z.string().optional(), chargeType: z.string().optional(),
  gross: z.any().optional(), socialWithholding: z.any().optional(), taxWithholding: z.any().optional(), vatCollected: z.any().optional(), vatRecoverableCharges: z.any().optional(), vatRecoverableAssets: z.any().optional(), originalValue: z.any().optional(), accumulatedDepreciation: z.any().optional(),
});
/** Les montants arrivent en DH (texte/nombre) depuis le client ; le moteur travaille en centimes. */
export function toParams(raw: unknown): Params {
  const p = paramsSchema.parse(raw);
  if (!OP_BY_KIND.has(p.kind)) throw new Error("Type d'opération inconnu");
  const o: Record<string, unknown> = { ...p };
  for (const k of ["amount", "gross", "socialWithholding", "taxWithholding", "vatCollected", "vatRecoverableCharges", "vatRecoverableAssets", "originalValue", "accumulatedDepreciation"]) o[k] = num(p[k as keyof typeof p]);
  for (const k of Object.keys(o)) if (o[k] === undefined || o[k] === "") delete o[k];
  return o as unknown as Params;
}
export const toCents = (v: unknown) => parseMad(v as string);

export async function enrich(proposal: Proposal) {
  const accs = await prisma.account.findMany({ where: { number: { in: proposal.lines.map((l) => l.account) } } });
  const m = new Map(accs.map((a) => [a.number, a]));
  return { ...proposal, lines: proposal.lines.map((l) => { const a = m.get(l.account); return { ...l, detail: a && { nature: a.nature, normalBalance: a.normalBalance, debitFunction: a.debitFunction, creditFunction: a.creditFunction, verification: a.verification, sourcePage: a.sourcePage, fichStatus: a.fichStatus } }; }) };
}
export const propose = (params: Params) => buildProposal(params);

const MONEY = ["amount", "gross", "socialWithholding", "taxWithholding", "vatCollected", "vatRecoverableCharges", "vatRecoverableAssets", "originalValue", "accumulatedDepreciation"];
/** Inverse de toParams : centimes -> DH (texte) pour l'aller-retour avec le navigateur. */
export function fromParams(p: Params): Record<string, unknown> {
  const o: Record<string, unknown> = { ...p };
  for (const k of MONEY) if (typeof o[k] === "number") o[k] = ((o[k] as number) / 100).toFixed(2);
  return o;
}
