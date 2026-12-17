import Shell from "@/components/Shell";
import { Filters, ExportLinks } from "@/components/Filters";
import { requireCtx } from "@/lib/session";
import { generalLedger } from "@/lib/ledger";
import { fmt } from "@/lib/money";
import { prisma } from "@/lib/db";
import Link from "next/link";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requireCtx(); const sp = await searchParams;
  const gl = await generalLedger(ctx, { fiscalYearId: ctx.fiscalYearId, from: sp.from || undefined, to: sp.to || undefined, account: sp.account || undefined });
  const qs = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]).toString();
  void prisma;
  return (
    <Shell ctx={ctx}>
      <div className="flex flex-wrap justify-between items-center gap-2 mb-3"><h1 className="h1">Grand livre</h1><ExportLinks kind="grand-livre" qs={qs} /></div>
      <p className="text-sm text-mute mb-2">Généré automatiquement à partir des écritures <b>validées</b> uniquement. Cliquez sur une pièce pour consulter l'écriture d'origine.</p>
      <Filters action="/grand-livre" v={sp} fields={["from", "to", "account"]} />
      <div className="space-y-4 mt-3">
        {gl.length === 0 && <div className="card text-mute">Aucun mouvement validé.</div>}
        {gl.map((a) => (
          <div key={a.number} className="card overflow-x-auto">
            <div className="font-bold mb-1"><Link className="text-brand" href={`/plan-comptable/${a.number}`}>{a.number}</Link> {a.label}</div>
            <table className="tbl"><thead><tr><th>Date</th><th>Référence</th><th>Libellé</th><th className="num">Débit</th><th className="num">Crédit</th><th className="num">Solde progressif</th><th>Sens</th></tr></thead><tbody>
              {a.lines.map((l, i) => <tr key={i}><td>{l.date}</td><td><Link className="underline" href={`/journal/${l.entryId}`}>{l.reference}</Link></td><td>{l.label}</td><td className="num">{l.debit ? fmt(l.debit) : ""}</td><td className="num">{l.credit ? fmt(l.credit) : ""}</td><td className="num">{fmt(Math.abs(l.balance))}</td><td>{l.balance === 0 ? "—" : l.balance > 0 ? "D" : "C"}</td></tr>)}
              <tr className="font-bold"><td colSpan={3}>Total / solde</td><td className="num">{fmt(a.debit)}</td><td className="num">{fmt(a.credit)}</td><td className="num">{fmt(Math.abs(a.balance))}</td><td>{a.sense === "SOLDE" ? "soldé" : a.sense === "DEBITEUR" ? "Débiteur" : "Créditeur"}</td></tr></tbody></table>
          </div>
        ))}
      </div>
    </Shell>
  );
}
