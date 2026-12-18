import { handle } from "@/lib/api";
import { apiCtx } from "@/lib/session";
import { prisma } from "@/lib/db";
import { searchAccounts } from "@/lib/accountSearch";
export const GET = (req: Request) => handle(async () => {
  await apiCtx(); const u = new URL(req.url); const q = (u.searchParams.get("q") ?? "").trim(); const cls = u.searchParams.get("class"); const parent = u.searchParams.get("parent");
  const rows = await prisma.account.findMany({ where: { ...(cls && { classNo: cls }), ...(parent !== null && parent !== "" && { parentNumber: parent }) }, orderBy: { number: "asc" }, select: { number: true, label: true, classNo: true, nature: true, normalBalance: true, verification: true, parentNumber: true, debitFunction: true, creditFunction: true, examples: true, related: true, fichStatus: true } });
  const out = searchAccounts(rows, q);
  const lean = ({ debitFunction, creditFunction, examples, related, fichStatus, ...a }: (typeof rows)[number]) => a; // eslint-disable-line @typescript-eslint/no-unused-vars
  // Explication affichée pour la meilleure correspondance : numéro exact s'il existe, sinon le premier résultat.
  const b = q ? (out.find((r) => r.number === q) ?? out[0]) : undefined;
  const best = b && { ...lean(b), debitFunction: b.debitFunction, creditFunction: b.creditFunction, examples: JSON.parse(b.examples ?? "[]") as string[], related: JSON.parse(b.related ?? "[]") as string[], generic: b.fichStatus === "GENERIQUE" };
  return { total: out.length, accounts: out.slice(0, 300).map(lean), best: best ?? null };
});
