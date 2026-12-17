import Shell from "@/components/Shell";
import { requireCtx } from "@/lib/session";
import { prisma } from "@/lib/db";
import { notFound } from "next/navigation";
import Link from "next/link";
import { CLASS_TITLES } from "@/lib/referential";

export default async function Page({ params }: { params: Promise<{ number: string }> }) {
  const ctx = await requireCtx(); const { number } = await params;
  const a = await prisma.account.findUnique({ where: { number }, include: { source: true } });
  if (!a) notFound();
  const [children, parentAcc, rel] = await Promise.all([
    prisma.account.findMany({ where: { parentNumber: number }, orderBy: { number: "asc" } }),
    a.parentNumber ? prisma.account.findUnique({ where: { number: a.parentNumber } }) : null,
    prisma.account.findMany({ where: { number: { in: JSON.parse(a.related ?? "[]") } } }),
  ]);
  const ex: string[] = JSON.parse(a.examples ?? "[]"); const pdf = a.verification.startsWith("NUMERO_CONFIRME_PDF") ? a.verification.split(":p")[1] : null;
  return (
    <Shell ctx={ctx}>
      <Link href="/plan-comptable" className="text-sm underline">← Plan comptable</Link>
      <div className="card mt-2 space-y-3">
        <h1 className="h1"><span className="text-brand">{a.number}</span> {a.label}</h1>
        <div className="flex flex-wrap gap-2 text-sm"><span className="badge">Classe {a.classNo} — {CLASS_TITLES[a.classNo]?.slice(0, 40)}</span><span className="badge">Nature : {a.nature}</span><span className="badge">Solde habituel : {a.normalBalance}</span>{!a.postable && <span className="badge b-warn">compte de regroupement</span>}</div>
        <div className="grid md:grid-cols-2 gap-3">
          <div className="rounded-lg bg-card2 p-3"><b>Fonctionne au débit</b><p className="text-sm">{a.debitFunction}</p></div>
          <div className="rounded-lg bg-card2 p-3"><b>Fonctionne au crédit</b><p className="text-sm">{a.creditFunction}</p></div>
        </div>
        {ex.length > 0 && <div><b>Exemples d'utilisation</b><ul className="list-disc ml-5 text-sm">{ex.map((e) => <li key={e}>{e}</li>)}</ul></div>}
        {rel.length > 0 && <div><b>Comptes fréquemment associés</b> : {rel.map((r) => <Link key={r.number} href={`/plan-comptable/${r.number}`} className="underline mr-3">{r.number} {r.label}</Link>)}</div>}
        {parentAcc && <div className="text-sm">Compte parent : <Link className="underline" href={`/plan-comptable/${parentAcc.number}`}>{parentAcc.number} {parentAcc.label}</Link></div>}
        {children.length > 0 && <div><b>Sous-comptes</b><ul className="text-sm columns-1 md:columns-2">{children.map((c) => <li key={c.number}><Link className="underline" href={`/plan-comptable/${c.number}`}>{c.number}</Link> {c.label}</li>)}</ul></div>}
        <div className="text-xs text-mute border-t border-line pt-2">
          <div>Source du libellé : {a.source.name}, page {a.sourcePage}.</div>
          <div>Vérification du numéro : {pdf ? `retrouvé dans Le CGNC_MAROCAINE.pdf, page ${pdf}` : "NON retrouvé dans le PDF fourni — à vérifier"}.</div>
          <div>Fiche de fonctionnement : {a.fichStatus === "GENERIQUE" ? "texte générique par classe (aucune fiche détaillée)" : "rédaction pédagogique non vérifiée contre le PDF « fonctionnement des comptes » (non fourni)"}.</div>
        </div>
      </div>
    </Shell>
  );
}
