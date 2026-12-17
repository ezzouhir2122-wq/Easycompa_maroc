import Shell from "@/components/Shell";
import AccountBrowser from "@/components/AccountBrowser";
import { requireCtx } from "@/lib/session";
import { CLASS_TITLES } from "@/lib/referential";
import { COMPARISONS } from "@/lib/fiches";
import { prisma } from "@/lib/db";
import Link from "next/link";

export default async function Page() {
  const ctx = await requireCtx();
  const nums = [...new Set(COMPARISONS.flatMap((c) => [c.a, c.b]))];
  const labels = Object.fromEntries((await prisma.account.findMany({ where: { number: { in: nums } } })).map((a) => [a.number, a.label]));
  return (
    <Shell ctx={ctx}>
      <h1 className="h1 mb-1">Plan comptable marocain (CGNC)</h1>
      <p className="text-sm text-mute mb-3">Libellés issus d'une copie web publique du plan comptable ; chaque numéro est recoupé avec <i>Le CGNC_MAROCAINE.pdf</i>. Le « Plan Comptable General Marocain, Définition et fonctionnement des comptes » n'a pas été fourni : les fiches de fonctionnement sont des rédactions pédagogiques <b>à valider</b>.</p>
      <p className="text-sm text-warn mb-3">Divergence à vérifier : la source web décrit la classe 9 comme « comptes de produits et charges réfléchis » (analytique) et la classe 0 comme « comptes spéciaux ».</p>
      <AccountBrowser classes={CLASS_TITLES} />
      <h2 className="h2 mt-6">Comparaisons pédagogiques</h2>
      <div className="grid md:grid-cols-2 gap-3">
        {COMPARISONS.map((c) => (
          <div key={c.title} className="card"><div className="font-bold text-brand">{c.title}</div>
            <div className="text-xs text-mute my-1"><Link className="underline" href={`/plan-comptable/${c.a}`}>{c.a}</Link> {labels[c.a]} — <Link className="underline" href={`/plan-comptable/${c.b}`}>{c.b}</Link> {labels[c.b]}</div>
            <p className="text-sm">{c.text}</p></div>
        ))}
      </div>
    </Shell>
  );
}
