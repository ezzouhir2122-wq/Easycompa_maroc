import Shell from "@/components/Shell";
import { requireCtx } from "@/lib/session";
import { prisma } from "@/lib/db";
import { notFound } from "next/navigation";
import Link from "next/link";
import { fmt } from "@/lib/money";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx(); const { id } = await params;
  const e = await prisma.journalEntry.findFirst({ where: { id, orgId: ctx.orgId }, include: { journal: true, lines: { include: { account: true }, orderBy: { lineNo: "asc" } }, documents: true, reversedBy: true } });
  if (!e) notFound();
  const logs = await prisma.auditLog.findMany({ where: { orgId: ctx.orgId, entityId: id }, orderBy: { createdAt: "asc" }, include: { user: true } });
  const ex = e.explanation ? JSON.parse(e.explanation) : null;
  return (
    <Shell ctx={ctx}>
      <Link href="/journal" className="text-sm underline">← Journal</Link>
      <div className="card mt-2 space-y-3">
        <h1 className="h1">Écriture {e.seq ? `n°${e.seq}` : "provisoire"} — {e.reference}</h1>
        <div className="text-sm text-mute">{e.date.toISOString().slice(0, 10)} · journal {e.journal.code} · origine {e.origin}{e.kind ? ` (${e.kind})` : ""} · {e.status === "VALIDATED" ? "validée" : "provisoire"}{e.reversedBy ? " · contrepassée" : ""}</div>
        <div>{e.label}</div>
        <table className="tbl"><thead><tr><th>Compte</th><th>Libellé</th><th className="num">Débit</th><th className="num">Crédit</th></tr></thead><tbody>
          {e.lines.map((l) => <tr key={l.id}><td><Link className="text-brand" href={`/plan-comptable/${l.account.number}`}>{l.account.number}</Link></td><td>{l.label}</td><td className="num">{l.debitCents ? fmt(l.debitCents) : ""}</td><td className="num">{l.creditCents ? fmt(l.creditCents) : ""}</td></tr>)}</tbody></table>
        {ex && <div className="text-sm"><b>Raisonnement enregistré</b><ul className="list-disc ml-5">{ex.reasoning?.map((r: string) => <li key={r}>{r}</li>)}</ul>{ex.assumptions?.length > 0 && <div className="text-warn">Hypothèses : {ex.assumptions.join(" ")}</div>}</div>}
        <div><b>Justificatifs</b> : {e.documents.length ? e.documents.map((d) => d.fileName).join(", ") : "aucun (voir menu Documents)"}</div>
        <div><b>Piste d'audit</b><ul className="text-xs text-mute">{logs.map((l) => <li key={l.id}>{l.createdAt.toISOString().replace("T", " ").slice(0, 19)} — {l.action} par {l.user?.name ?? "?"}</li>)}</ul></div>
      </div>
    </Shell>
  );
}
