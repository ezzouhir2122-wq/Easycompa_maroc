import Shell from "@/components/Shell";
import { requireCtx } from "@/lib/session";
import { prisma } from "@/lib/db";
import { listEntries, sumEntries } from "@/lib/ledger";
import { fmt } from "@/lib/money";
import Link from "next/link";

export default async function Page() {
  const ctx = await requireCtx();
  const all = await listEntries(ctx, { fiscalYearId: ctx.fiscalYearId, status: "ALL" });
  const val = all.filter((e) => e.status === "VALIDATED"); const drafts = all.filter((e) => e.status === "DRAFT");
  const lastMonth = val.length ? val[val.length - 1].date.slice(0, 7) : new Date().toISOString().slice(0, 7);
  const month = val.filter((e) => e.date.startsWith(lastMonth)); const tot = sumEntries(val);
  const used = new Set(val.flatMap((e) => e.lines.map((l) => l.account)));
  const unver = await prisma.account.count({ where: { number: { in: [...used] }, NOT: { verification: { startsWith: "NUMERO_CONFIRME_PDF" } } } });
  const alerts: string[] = [];
  if (drafts.length) alerts.push(`${drafts.length} écriture(s) provisoire(s) en attente de validation.`);
  if (tot.debit !== tot.credit) alerts.push("Écart débit/crédit sur les écritures validées : contrôle impératif.");
  if (unver) alerts.push(`${unver} compte(s) utilisé(s) non retrouvé(s) dans le PDF CGNC fourni.`);
  const fy = ctx.fiscalYears.find((f) => f.id === ctx.fiscalYearId); if (fy?.status === "CLOSED") alerts.push("Exercice clôturé : aucune nouvelle écriture possible.");
  const attempts = await prisma.exerciseAttempt.findMany({ where: { userId: ctx.userId }, orderBy: { createdAt: "desc" } });
  const avg = attempts.length ? attempts.reduce((s, a) => s + a.score, 0) / attempts.length : null;
  const Stat = ({ k, v, sub }: { k: string; v: string | number; sub?: string }) => <div className="card"><div className="text-xs text-mute">{k}</div><div className="text-2xl font-extrabold text-brand num">{v}</div>{sub && <div className="text-xs text-mute">{sub}</div>}</div>;
  return (
    <Shell ctx={ctx}>
      <h1 className="h1 mb-1">Tableau de bord</h1>
      <p className="text-sm text-mute mb-3">{ctx.orgName} · exercice {fy?.label} {ctx.orgs.length && (ctx.settings.note ? "· " + ctx.settings.note : "")}</p>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat k={`Écritures validées (${lastMonth})`} v={month.length} sub={`${val.length} sur l'exercice`} />
        <Stat k="Mouvements débit" v={fmt(tot.debit) + " DH"} /><Stat k="Mouvements crédit" v={fmt(tot.credit) + " DH"} />
        <Stat k="Comptes utilisés" v={used.size} /><Stat k="En attente de validation" v={drafts.length} />
        <Stat k="Progression pédagogique" v={avg === null ? "—" : `${avg.toFixed(1)}/20`} sub={`${attempts.length} exercice(s) réalisé(s)`} />
      </div>
      <div className="grid md:grid-cols-3 gap-3 mt-3">
        <div className="card"><div className="h2">Accès rapides</div><div className="flex flex-col gap-2"><Link className="btn btn-primary" href="/assistant">Saisir une opération</Link><Link className="btn" href="/plan-comptable">Plan comptable</Link><Link className="btn" href="/exercices">S'exercer</Link></div></div>
        <div className="card"><div className="h2">Alertes comptables</div>{alerts.length ? <ul className="list-disc ml-5 text-sm text-warn">{alerts.map((a) => <li key={a}>{a}</li>)}</ul> : <p className="text-sm text-mute">Aucune alerte.</p>}</div>
        <div className="card"><div className="h2">Dernières opérations</div><ul className="text-sm space-y-1">{[...all].reverse().slice(0, 6).map((e) => <li key={e.id}><Link className="underline" href={`/journal/${e.id}`}>{e.date} · {e.reference}</Link> <span className={`badge ${e.status === "DRAFT" ? "b-warn" : "b-ok"}`}>{e.status === "DRAFT" ? "provisoire" : "validée"}</span></li>)}{all.length === 0 && <li className="text-mute">Aucune opération.</li>}</ul></div>
      </div>
    </Shell>
  );
}
