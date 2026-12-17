import Shell from "@/components/Shell";
import { Filters, ExportLinks } from "@/components/Filters";
import { requireCtx } from "@/lib/session";
import { trialBalance, listEntries, sumEntries } from "@/lib/ledger";
import { fmt } from "@/lib/money";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requireCtx(); const sp = await searchParams;
  const f = { fiscalYearId: ctx.fiscalYearId, from: sp.from || undefined, to: sp.to || undefined };
  const tb = await trialBalance(ctx, f); const j = sumEntries(await listEntries(ctx, { ...f, status: "VALIDATED" }));
  const qs = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]).toString();
  const ok = (b: boolean) => <span className={`badge ${b ? "b-ok" : "b-bad"}`}>{b ? "égalité vérifiée" : "ÉCART"}</span>;
  return (
    <Shell ctx={ctx}>
      <div className="flex flex-wrap justify-between items-center gap-2 mb-3"><h1 className="h1">Balance à six colonnes</h1><ExportLinks kind="balance" qs={qs} /></div>
      <Filters action="/balance" v={sp} fields={["from", "to"]} />
      <div className="card mt-3 overflow-x-auto">
        <table className="tbl"><thead><tr><th>Compte</th><th>Intitulé</th><th className="num">Mouvements débit</th><th className="num">Mouvements crédit</th><th className="num">Solde débiteur</th><th className="num">Solde créditeur</th></tr></thead><tbody>
          {tb.rows.map((r) => <tr key={r.number}><td className="font-bold">{r.number}</td><td>{r.label}</td><td className="num">{fmt(r.debit)}</td><td className="num">{fmt(r.credit)}</td><td className="num">{r.balDebit ? fmt(r.balDebit) : ""}</td><td className="num">{r.balCredit ? fmt(r.balCredit) : ""}</td></tr>)}
          <tr className="font-bold"><td colSpan={2}>TOTAUX</td><td className="num">{fmt(tb.totals.debit)}</td><td className="num">{fmt(tb.totals.credit)}</td><td className="num">{fmt(tb.totals.balDebit)}</td><td className="num">{fmt(tb.totals.balCredit)}</td></tr></tbody></table>
      </div>
      <div className="card mt-3 text-sm space-y-1"><div>Mouvements débit = mouvements crédit : {ok(tb.movementsEqual)}</div><div>Soldes débiteurs = soldes créditeurs : {ok(tb.balancesEqual)}</div>
        <div>Concordance journal ↔ balance (même périmètre : exercice, période, écritures validées) : {ok(j.debit === tb.totals.debit && j.credit === tb.totals.credit)} (journal : {fmt(j.debit)} / {fmt(j.credit)})</div></div>
    </Shell>
  );
}
