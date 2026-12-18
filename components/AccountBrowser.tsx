"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
/* eslint-disable @typescript-eslint/no-explicit-any */
export default function AccountBrowser({ classes }: { classes: Record<string, string> }) {
  const [q, setQ] = useState(""); const [cls, setCls] = useState(""); const [parent, setParent] = useState(""); const [data, setData] = useState<any>({ accounts: [], total: 0 });
  useEffect(() => { const t = setTimeout(async () => { const u = new URLSearchParams({ q, class: cls, ...(parent && !q ? { parent } : {}) }); const r = await fetch("/api/accounts?" + u); if (r.ok) setData(await r.json()); }, 200); return () => clearTimeout(t); }, [q, cls, parent]);
  return (
    <div className="space-y-3">
      <div className="card space-y-2">
        <label className="lbl" htmlFor="q">Numéro (ex. 5141), intitulé (ex. banques) ou description d'une opération (ex. achat d'un ordinateur)</label>
        <input id="q" className="input" value={q} onChange={(e) => { setQ(e.target.value); setParent(""); }} placeholder="5141 · banques · achat d'un ordinateur" />
        <div className="flex flex-wrap gap-1" role="group" aria-label="Classes">
          <button className={`btn ${cls === "" ? "btn-primary" : ""}`} onClick={() => { setCls(""); setParent(""); }}>Toutes</button>
          {Object.entries(classes).map(([c, t]) => <button key={c} title={t} className={`btn ${cls === c ? "btn-primary" : ""}`} onClick={() => { setCls(c); setParent(""); }}>Classe {c}</button>)}
        </div>
        {cls && <p className="text-sm text-mute">Classe {cls} — {classes[cls]}</p>}
        {parent && <button className="btn" onClick={() => setParent(parent.length > 2 ? parent.slice(0, -1) : "")}>↑ Niveau supérieur ({parent})</button>}
      </div>
      {q && !data.best && <div className="card text-sm text-mute" role="status">Aucun compte trouvé pour « {q} ». Essayez un autre mot (ex. « loyer », « client », « emprunt »).</div>}
      {data.best && (
        <div className="card space-y-2" aria-live="polite">
          <div className="text-xs text-mute">{/^\d+$/.test(q.trim()) ? "Explication du compte" : "Compte le plus probable pour votre recherche"}</div>
          <div className="text-lg font-bold"><Link className="text-brand" href={`/plan-comptable/${data.best.number}`}>{data.best.number}</Link> {data.best.label}</div>
          <div className="flex flex-wrap gap-2 text-sm"><span className="badge">Classe {data.best.classNo}</span><span className="badge">Nature : {data.best.nature}</span><span className="badge">Solde habituel : {data.best.normalBalance}</span></div>
          <div className="grid md:grid-cols-2 gap-3">
            <div className="rounded-lg bg-card2 p-3"><b>Fonctionne au débit</b><p className="text-sm">{data.best.debitFunction ?? "—"}</p></div>
            <div className="rounded-lg bg-card2 p-3"><b>Fonctionne au crédit</b><p className="text-sm">{data.best.creditFunction ?? "—"}</p></div>
          </div>
          {data.best.examples.length > 0 && <div><b>Exemples</b><ul className="list-disc ml-5 text-sm">{data.best.examples.map((e: string) => <li key={e}>{e}</li>)}</ul></div>}
          {data.best.related.length > 0 && <div className="text-sm"><b>Comptes associés</b> : {data.best.related.map((n: string) => <button key={n} className="underline mr-3" onClick={() => setQ(n)}>{n}</button>)}</div>}
          {data.best.generic && <p className="text-xs text-warn">Pas de fiche détaillée pour ce compte : explication générique de sa classe.</p>}
          {data.total > 1 && <p className="text-xs text-mute">Autres comptes possibles dans le tableau ci-dessous ({data.total - 1}).</p>}
        </div>
      )}
      <div className="card overflow-x-auto"><div className="text-xs text-mute mb-1">{data.total} compte(s){data.total > 300 ? " (300 premiers)" : ""}</div>
        <table className="tbl"><thead><tr><th>Numéro</th><th>Libellé</th><th>Nature</th><th>Solde habituel</th><th>Vérification</th><th /></tr></thead><tbody>
          {data.accounts.map((a: any) => (
            <tr key={a.number}><td><Link className="text-brand font-bold" href={`/plan-comptable/${a.number}`}>{a.number}</Link></td><td>{a.label}</td><td>{a.nature}</td><td>{a.normalBalance}</td>
              <td>{a.verification.startsWith("NUMERO_CONFIRME_PDF") ? <span className="badge b-ok">n° confirmé PDF</span> : <span className="badge b-warn">web seul</span>}</td>
              <td><button className="btn" onClick={() => { setQ(""); setParent(a.number); }}>Sous-comptes ›</button></td></tr>
          ))}</tbody></table></div>
    </div>
  );
}
