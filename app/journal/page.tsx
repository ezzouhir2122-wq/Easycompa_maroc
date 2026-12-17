import Shell from "@/components/Shell";
import { Filters, ExportLinks } from "@/components/Filters";
import EntryActions from "@/components/EntryActions";
import { requireCtx } from "@/lib/session";
import { listEntries, sumEntries, Filters as F } from "@/lib/ledger";
import { fmt } from "@/lib/money";
import Link from "next/link";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requireCtx(); const sp = await searchParams;
  const f: F = { fiscalYearId: ctx.fiscalYearId, from: sp.from || undefined, to: sp.to || undefined, journal: sp.journal || undefined, account: sp.account || undefined, q: sp.q || undefined, status: (sp.status as F["status"]) || "ALL" };
  const rows = await listEntries(ctx, f); const t = sumEntries(rows); const canPost = ctx.role === "ADMIN" || ctx.role === "ACCOUNTANT";
  const qs = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]).toString();
  return (
    <Shell ctx={ctx}>
      <div className="flex flex-wrap justify-between items-center gap-2 mb-3"><h1 className="h1">Journal</h1><ExportLinks kind="journal" qs={qs} /></div>
      <Filters action="/journal" v={sp} fields={["from", "to", "journal", "account", "q", "status"]} />
      <div className="card mt-3 overflow-x-auto">
        <table className="tbl"><thead><tr><th>N°</th><th>Date</th><th>Pièce</th><th>Journal</th><th>Compte</th><th>Libellé</th><th className="num">Débit</th><th className="num">Crédit</th><th>Statut</th></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={9} className="text-mute">Aucune écriture pour ces critères.</td></tr>}
            {rows.map((e) => e.lines.map((l, i) => (
              <tr key={e.id + i} className={e.status === "DRAFT" ? "opacity-80" : ""}>
                <td>{i === 0 ? (e.seq ?? "—") : ""}</td><td>{i === 0 ? e.date : ""}</td><td>{i === 0 ? <Link className="underline" href={`/journal/${e.id}`}>{e.reference}</Link> : ""}</td><td>{i === 0 ? e.journal : ""}</td>
                <td><Link className="text-brand" href={`/plan-comptable/${l.account}`}>{l.account}</Link></td><td>{l.accountLabel}{i === 0 && <div className="text-xs text-mute">{e.label}</div>}</td>
                <td className="num">{l.debit ? fmt(l.debit) : ""}</td><td className="num">{l.credit ? fmt(l.credit) : ""}</td>
                <td>{i === 0 && <div className="space-y-1">{e.status === "DRAFT" ? <span className="badge b-warn">provisoire</span> : <span className="badge b-ok">validée</span>}{e.reversedBy && <div className="badge b-bad">contrepassée (n°{e.reversedBy.seq})</div>}{e.reversalOfId && <div className="badge">contrepassation</div>}<EntryActions id={e.id} status={e.status} canPost={canPost} reversed={!!e.reversedBy} isReversal={!!e.reversalOfId} /></div>}</td>
              </tr>
            )))}
            <tr className="font-bold"><td colSpan={6}>Totaux ({rows.length} écritures)</td><td className="num">{fmt(t.debit)}</td><td className="num">{fmt(t.credit)}</td><td>{t.debit === t.credit ? <span className="badge b-ok">équilibré</span> : <span className="badge b-bad">écart</span>}</td></tr>
          </tbody></table>
      </div>
    </Shell>
  );
}
