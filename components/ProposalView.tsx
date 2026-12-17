"use client";
import { useState } from "react";
import { fmt } from "@/lib/money";
import Link from "next/link";

/* eslint-disable @typescript-eslint/no-explicit-any */
export type P = any;
const sideOf = (l: P) => (l.debit > 0 ? "Débit" : "Crédit");

export function ProposalView({ proposal, params, onChange, canValidate, startEdit }: { proposal: P; params: P; onChange: (patch: Record<string, unknown>) => void; canValidate: boolean; startEdit?: boolean }) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string; id?: string } | null>(null);
  const [edit, setEdit] = useState<P[] | null>(startEdit ? proposal.lines : null);
  const [simple, setSimple] = useState(false);
  const [busy, setBusy] = useState(false);
  const td = proposal.lines.reduce((s: number, l: P) => s + l.debit, 0), tc = proposal.lines.reduce((s: number, l: P) => s + l.credit, 0);

  async function save(validate: boolean, allowDuplicate = false) {
    setBusy(true); setMsg(null);
    const body = edit
      ? { manual: { journalCode: proposal.journal, date: proposal.date, reference: proposal.reference, label: proposal.label, lines: edit.map((l: P) => ({ account: l.account, debit: l.debit || "", credit: l.credit || "" })) }, validate, allowDuplicate }
      : { params: { ...params, date: proposal.date, reference: proposal.reference }, validate, allowDuplicate };
    const r = await fetch("/api/entries", { method: "POST", body: JSON.stringify(body) }); const j = await r.json(); setBusy(false);
    if (r.ok) setMsg({ ok: true, id: j.id, text: validate ? "Écriture validée et enregistrée au journal." : "Brouillon enregistré (en attente de validation)." });
    else setMsg({ ok: false, text: j.error + (/Doublon/.test(j.error) ? " Cliquez sur « Valider malgré le doublon » si c'est volontaire." : "") });
  }

  return (
    <section className="card space-y-4" aria-live="polite">
      <div className="flex flex-wrap gap-3 items-end">
        <div className="flex-1 min-w-48"><div className="h2">{proposal.title}</div><div className="text-xs text-mute">Journal {proposal.journal} · écriture provisoire</div></div>
        <div><label className="lbl" htmlFor="pdate">Date</label><input id="pdate" type="date" className="input" value={proposal.date} onChange={(e) => onChange({ date: e.target.value })} /></div>
        <div><label className="lbl" htmlFor="pref">Pièce justificative</label><input id="pref" className="input" placeholder="ex. F001" defaultValue={proposal.reference} onBlur={(e) => e.target.value !== proposal.reference && onChange({ reference: e.target.value })} /></div>
      </div>

      {proposal.calc && proposal.calc.tva + 0 >= 0 && (
        <div className="grid grid-cols-3 gap-2 text-center">
          {[["HT", proposal.calc.ht], [`TVA ${proposal.calc.ratePct} %`, proposal.calc.tva], ["TTC", proposal.calc.ttc]].map(([k, v]) => <div key={k as string} className="rounded-lg bg-card2 p-2"><div className="text-xs text-mute">{k}</div><div className="font-bold num">{fmt(v as number)} DH</div></div>)}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="tbl"><thead><tr><th>Compte</th><th>Libellé</th><th className="num">Débit DH</th><th className="num">Crédit DH</th>{edit && <th />}</tr></thead>
          <tbody>
            {(edit ?? proposal.lines).map((l: P, i: number) => (
              <tr key={i}>
                <td>{edit ? <input aria-label="Compte" className="input !w-24" value={l.account} onChange={(e) => setEdit(edit.map((x: P, j: number) => (j === i ? { ...x, account: e.target.value } : x)))} /> : <Link className="text-brand font-bold" href={`/plan-comptable/${l.account}`}>{l.account}</Link>}</td>
                <td>{l.label}</td>
                <td className="num">{edit ? <input aria-label="Débit" className="input !w-28 text-right" value={l.debit || ""} onChange={(e) => setEdit(edit.map((x: P, j: number) => (j === i ? { ...x, debit: e.target.value } : x)))} /> : l.debit ? fmt(l.debit) : ""}</td>
                <td className="num">{edit ? <input aria-label="Crédit" className="input !w-28 text-right" value={l.credit || ""} onChange={(e) => setEdit(edit.map((x: P, j: number) => (j === i ? { ...x, credit: e.target.value } : x)))} /> : l.credit ? fmt(l.credit) : ""}</td>
                {edit && <td><button className="btn" onClick={() => setEdit(edit.filter((_: P, j: number) => j !== i))} aria-label="Supprimer la ligne">✕</button></td>}
              </tr>
            ))}
            {!edit && <tr className="font-bold"><td colSpan={2}>Total {td === tc ? <span className="badge b-ok">équilibré</span> : <span className="badge b-bad">déséquilibré</span>}</td><td className="num">{fmt(td)}</td><td className="num">{fmt(tc)}</td></tr>}
          </tbody></table>
        {edit && <button className="btn mt-2" onClick={() => setEdit([...edit, { account: "", label: "", debit: "", credit: "" }])}>+ Ligne</button>}
      </div>

      {proposal.assumptions.length > 0 && <div className="rounded-lg border border-warn p-3 text-sm"><b className="text-warn">Hypothèses à confirmer</b><ul className="list-disc ml-5">{proposal.assumptions.map((a: string) => <li key={a}>{a}</li>)}</ul>
        {proposal.calc && params.vatRate > 0 && <div className="mt-2 flex gap-2 items-center"><span>TVA récupérable ?</span><button className="btn" onClick={() => onChange({ vatDeductible: true })}>Oui</button><button className="btn" onClick={() => onChange({ vatDeductible: false })}>Non</button></div>}</div>}
      {proposal.warnings.length > 0 && <ul className="text-sm text-warn list-disc ml-5">{proposal.warnings.map((a: string) => <li key={a}>{a}</li>)}</ul>}
      {proposal.review.length > 0 && <div className="rounded-lg border border-line p-3 text-sm"><b>⚠ Validation comptable humaine requise</b><ul className="list-disc ml-5 text-mute">{proposal.review.map((a: string) => <li key={a}>{a}</li>)}</ul></div>}
      {proposal.errors.length > 0 && <div role="alert" className="rounded-lg border border-bad p-3 text-sm text-bad">{proposal.errors.map((e: string) => <div key={e}>{e}</div>)}</div>}

      <div>
        <div className="h2">Pourquoi cette écriture ?</div>
        <ul className="text-sm list-disc ml-5 mb-2">{proposal.reasoning.map((r: string) => <li key={r}>{r}</li>)}</ul>
        <div className="grid md:grid-cols-2 gap-2">
          {proposal.lines.map((l: P, i: number) => (
            <div key={i} className="rounded-lg bg-card2 p-3 text-sm">
              <div className="font-bold"><span className="text-brand">{l.account}</span> {l.label} <span className="badge">{sideOf(l)}</span></div>
              <div>{l.why}</div>
              <div className="ped-only mt-2 text-mute text-xs space-y-1">
                {l.detail ? <>
                  <div>Nature : {l.detail.nature} · solde habituel : {l.detail.normalBalance}</div>
                  <div>Fonctionne au débit : {l.detail.debitFunction}</div><div>Fonctionne au crédit : {l.detail.creditFunction}</div>
                  <div>Source : plan comptable web p.{l.detail.sourcePage} · {String(l.detail.verification).startsWith("NUMERO_CONFIRME_PDF") ? `numéro retrouvé dans Le CGNC_MAROCAINE.pdf (${String(l.detail.verification).split(":")[1]})` : "non retrouvé dans le PDF"} · fiche : {l.detail.fichStatus === "GENERIQUE" ? "générique par classe" : "rédigée, à valider"}</div>
                </> : null}
              </div>
            </div>
          ))}
        </div>
        {simple && <div className="mt-2 rounded-lg bg-card2 p-3 text-sm"><b>En termes simples :</b> {proposal.lines.map((l: P) => `${l.debit ? "On débite" : "On crédite"} « ${l.label} » de ${fmt(l.debit || l.credit)} DH`).join(" ; ")}. Règle d'or : le total des débits doit toujours être égal au total des crédits. Un compte d'actif ou de charge augmente au débit ; un compte de dette, de capital ou de produit augmente au crédit.</div>}
      </div>

      <div className="flex flex-wrap gap-2 no-print">
        {canValidate && <button className="btn btn-primary" disabled={busy || proposal.status !== "OK" || (!!edit && false)} onClick={() => save(true)}>✔ Valider l'écriture</button>}
        <button className="btn" disabled={busy || proposal.status !== "OK"} onClick={() => save(false)}>Enregistrer en brouillon</button>
        <button className="btn" onClick={() => setEdit(edit ? null : proposal.lines.map((l: P) => ({ ...l, debit: l.debit ? (l.debit / 100).toFixed(2) : "", credit: l.credit ? (l.credit / 100).toFixed(2) : "" })))}>{edit ? "Annuler la modification" : "✎ Modifier"}</button>
        <button className="btn" onClick={() => setSimple(!simple)}>💡 Expliquer simplement</button>
        {msg && !msg.ok && /Doublon/.test(msg.text) && <button className="btn" onClick={() => save(true, true)}>Valider malgré le doublon</button>}
      </div>
      {!canValidate && <p className="text-xs text-mute">Votre rôle ne permet pas de valider : enregistrez en brouillon, un comptable validera.</p>}
      {msg && <p role={msg.ok ? "status" : "alert"} className={msg.ok ? "text-brand" : "text-bad"}>{msg.text} {msg.ok && <Link className="underline" href="/journal">Voir le journal</Link>}</p>}
    </section>
  );
}
