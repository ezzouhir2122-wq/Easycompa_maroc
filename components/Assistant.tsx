"use client";
import { useState } from "react";
import { ProposalView, P } from "./ProposalView";

const EXAMPLES = ["Achat de marchandises à crédit de 5 000 DH HT, TVA 20 %, facture F001.", "Vente de marchandises de 8 000 DH HT réglée par banque.", "Paiement du loyer de 4 000 DH en espèces.", "Achat d'un ordinateur de 7 200 DH TTC par chèque.", "Règlement d'un fournisseur par virement bancaire.", "Encaissement d'un client en espèces.", "Emprunt bancaire de 100 000 DH reçu sur le compte bancaire.", "Versement d'une caution de location de 12 000 DH.", "Paiement d'une facture d'électricité.", "Achat de fournitures de bureau à crédit.", "Achat d'un ordinateur de 6 000 DH"];

export default function Assistant({ canValidate }: { canValidate: boolean }) {
  const [text, setText] = useState(""); const [res, setRes] = useState<P>(null); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false); const [ans, setAns] = useState<Record<string, string>>({});
  async function call(body: object) {
    setBusy(true); setErr("");
    const r = await fetch("/api/assistant", { method: "POST", body: JSON.stringify(body) }); const j = await r.json(); setBusy(false);
    if (!r.ok) return setErr(j.error); setRes(j); setAns({});
  }
  const submit = () => call({ text });
  const patch = (p: Record<string, unknown>) => call({ text, params: res.params, answers: p });
  return (
    <div className="space-y-4 max-w-4xl">
      <div className="card space-y-3">
        <h1 className="h1"><label htmlFor="op">Décris ton opération comptable</label></h1>
        <textarea id="op" className="input min-h-24" value={text} onChange={(e) => setText(e.target.value)} placeholder="Ex. : Achat de marchandises à crédit de 5 000 DH HT, TVA 20 %, facture F001." />
        <div className="flex flex-wrap gap-1">{EXAMPLES.map((e) => <button key={e} className="badge hover:border-brand" onClick={() => setText(e)}>{e.length > 48 ? e.slice(0, 46) + "…" : e}</button>)}</div>
        <button className="btn btn-primary" disabled={busy || text.length < 3} onClick={submit}>{busy ? "Analyse…" : "Proposer l'écriture"}</button>
        <p className="text-xs text-mute">Moteur déterministe : l'interprétation du texte ne remplace pas la vérification comptable. Aucun montant ni taux n'est inventé : les informations manquantes sont demandées.</p>
      </div>
      {err && <p role="alert" className="text-bad">{err}</p>}
      {res?.unknown && <div className="card text-warn">{res.message}</div>}
      {res?.proposal && (
        <>
          <div className="text-xs text-mute">Éléments reconnus : {res.recognized?.join(" · ") || "(saisie complétée par vos réponses)"}{res.usedAi ? " · IA utilisée pour la classification" : ""}</div>
          {res.proposal.status === "NEEDS_INFO" && (
            <form className="card space-y-3" onSubmit={(e) => { e.preventDefault(); call({ text, params: res.params, answers: ans }); }}>
              <div className="h2">Il me manque des informations</div>
              {res.proposal.questions.map((q: P) => (
                <div key={q.id}><label className="lbl" htmlFor={q.id}>{q.text}</label>
                  {q.type === "choice" ? <select id={q.id} required className="input" value={ans[q.id] ?? ""} onChange={(e) => setAns({ ...ans, [q.id]: e.target.value })}><option value="">— choisir —</option>{q.choices.map((c: P) => <option key={c.value} value={c.value}>{c.label}</option>)}</select>
                    : <input id={q.id} required className="input" value={ans[q.id] ?? ""} onChange={(e) => setAns({ ...ans, [q.id]: e.target.value })} inputMode={q.type === "amount" ? "decimal" : undefined} placeholder={q.type === "amount" ? "ex. 6000" : ""} />}
                  <div className="ped-only text-xs text-mute">Pourquoi : {q.why}</div></div>
              ))}
              <button className="btn btn-primary" disabled={busy}>Continuer</button>
            </form>
          )}
          {res.proposal.status !== "NEEDS_INFO" && <ProposalView proposal={res.proposal} params={res.params} onChange={patch} canValidate={canValidate} />}
        </>
      )}
    </div>
  );
}
