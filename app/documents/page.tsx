import Shell from "@/components/Shell";
import { requireCtx } from "@/lib/session";
import { prisma } from "@/lib/db";

export default async function Page() {
  const ctx = await requireCtx();
  const [sources, docs] = await Promise.all([
    prisma.accountSource.findMany({ include: { _count: { select: { accounts: true } } }, orderBy: { name: "asc" } }),
    prisma.supportingDocument.findMany({ where: { orgId: ctx.orgId }, orderBy: { uploadedAt: "desc" }, take: 100 }), // isolation par organisation
  ]);
  return (
    <Shell ctx={ctx}>
      <h1 className="h1 mb-3">Documents</h1>
      <div className="card overflow-x-auto mb-3">
        <div className="h2">Sources du référentiel</div>
        <table className="tbl"><thead><tr><th>Document</th><th>Type</th><th>Version</th><th>Fiabilité</th><th className="num">Comptes</th></tr></thead><tbody>
          {sources.map((s) => <tr key={s.id}><td>{s.url ? <a className="underline" href={s.url}>{s.name}</a> : s.name}</td><td>{s.kind}</td><td>{s.version}</td><td><span className={`badge ${s.trust === "OFFICIEL" ? "b-ok" : "b-warn"}`}>{s.trust}</span></td><td className="num">{s._count.accounts}</td></tr>)}
          {!sources.length && <tr><td colSpan={5} className="text-mute">Aucune source importée (npm run import:referentiel).</td></tr>}
        </tbody></table>
      </div>
      <div className="card overflow-x-auto">
        <div className="h2">Justificatifs de {ctx.orgName}</div>
        <table className="tbl"><thead><tr><th>Fichier</th><th>Type</th><th className="num">Taille (o)</th><th>SHA-256</th><th>Importé le</th></tr></thead><tbody>
          {docs.map((d) => <tr key={d.id}><td>{d.fileName}</td><td>{d.mimeType}</td><td className="num">{d.sizeBytes}</td><td className="font-mono text-xs">{d.sha256.slice(0, 12)}…</td><td>{d.uploadedAt.toISOString().slice(0, 10)}</td></tr>)}
          {!docs.length && <tr><td colSpan={5} className="text-mute">Aucun justificatif. L'import de fichiers n'est pas encore branché.</td></tr>}
        </tbody></table>
      </div>
    </Shell>
  );
}
