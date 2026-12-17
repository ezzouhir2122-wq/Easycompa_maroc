import { z } from "zod";
import { apiCtx } from "@/lib/session";
import { buildTable, toCsv, toPdf, toXlsx } from "@/lib/export";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/ledger";
import { handle } from "@/lib/api";

export const GET = (req: Request, { params }: { params: Promise<{ kind: string }> }) => handle(async () => {
  const ctx = await apiCtx(); const { kind } = await params; const u = new URL(req.url).searchParams;
  const q = z.object({ kind: z.enum(["journal", "grand-livre", "balance"]), format: z.enum(["csv", "xlsx", "pdf"]) }).parse({ kind, format: u.get("format") });
  const org = await prisma.organization.findUniqueOrThrow({ where: { id: ctx.orgId } });
  const t = await buildTable(ctx, q.kind, { fiscalYearId: ctx.fiscalYearId, from: u.get("from") || undefined, to: u.get("to") || undefined, journal: u.get("journal") || undefined, account: u.get("account") || undefined, q: u.get("q") || undefined, status: (u.get("status") as "ALL") || (q.kind === "journal" ? "ALL" : "VALIDATED") }, org.name);
  await audit(prisma, ctx, "EXPORT", q.kind, undefined, { format: q.format });
  const body = q.format === "csv" ? toCsv(t) : q.format === "xlsx" ? await toXlsx(t) : await toPdf(t);
  const type = { csv: "text/csv; charset=utf-8", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", pdf: "application/pdf" }[q.format];
  return new Response(new Uint8Array(typeof body === "string" ? Buffer.from(body) : body), { headers: { "content-type": type, "content-disposition": `attachment; filename="${q.kind}.${q.format}"` } });
});
