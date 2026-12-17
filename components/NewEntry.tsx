"use client";
import { useMemo, useState } from "react";
import { ProposalView, P } from "./ProposalView";

export default function NewEntry({ ops, canValidate }: { ops: P[]; canValidate: boolean }) {
  const families = useMemo(() => [...new Set(ops.map((o) => o.family))], [ops]);
  const [kind, setKind] = useState<string>(""); const [vals, setVals] = useState<Record<string, string>>({}); const [res, setRes] = useState<P>(null); const [err, setErr] = useState(""); const [mj, setMj] = useState("OD");
  const op = ops.find((o) => o.kind === kind);
  async function run(extra: Record<string, unknown> = {}) {
    setErr(""); const params = { kind, ...Object.fromEntries(Object.entries(vals).filter(([, v]) => v !== "")), ...extra };
    const r = await fetch("/api/propose", { method: "POST", body: JSON.stringify({ params }) }); const j = await r.json();
    if (!r.ok) return setErr(j.error); setRes({ proposal: j, params });
  }
  return (
    <div className="space-y-4 max-w-4xl">
      <h1 className="h1">Nouvelle écriture — formulaires guidés</h1>
      <div className="card space-y-3">
        <div><label className="lbl" htmlFor="kind">Type d'opération</label>
          <select id="kind" className="input" value={kind} onChange={(e) => { setKind(e.target.value); setVals({}); setRes(null); }}>
            <option value="">— choisir —</option>{families.map((f) => <optgroup key={f} label={f}>{ops.filter((o) => o.family === f).map((o) => <option key={o.kind} value={o.kind}>{o.title}</option>)}</optgroup>)}
          </select></div>
        {op && <>
          <p className="text-sm text-mute">{op.description}</p>
          <div className="grid md:grid-cols-2 gap-3">
            {op.fields.map((f: P) => (
              <div key={f.name}><label className="lbl" htmlFor={f.name}>{f.label}</label>
                {f.type === "choice" ? <select id={f.name} className="input" value={vals[f.name] ?? ""} onChange={(e) => setVals({ ...vals, [f.name]: e.target.value })}><option value="">— à préciser —</option>{f.choices.map((c: P) => <option key={c.value} value={c.value}>{c.label}</option>)}</select>
                  : <input id={f.name} className="input" inputMode="decimal" value={vals[f.name] ?? ""} onChange={(e) => setVals({ ...vals, [f.name]: e.target.value })} />}</div>
            ))}
            <div><label className="lbl" htmlFor="date">Date</label><input id="date" type="date" className="input" value={vals.date ?? ""} onChange={(e) => setVals({ ...vals, date: e.target.value })} /></div>
            <div><label className="lbl" htmlFor="reference">Pièce justificative</label><input id="reference" className="input" value={vals.reference ?? ""} onChange={(e) => setVals({ ...vals, reference: e.target.value })} /></div>
          </div>
          <button className="btn btn-primary" onClick={() => run()}>Proposer l'écriture</button>
        </>}
        {err && <p role="alert" className="text-bad">{err}</p>}
      </div>
      <div className="card space-y-2"><div className="h2">Écriture manuelle (lignes libres)</div>
        <div className="flex gap-2 items-end"><div><label className="lbl" htmlFor="mj">Journal</label><select id="mj" className="input" value={mj} onChange={(e) => setMj(e.target.value)}>{["ACH", "VTE", "BQ", "CAI", "OD"].map((j) => <option key={j}>{j}</option>)}</select></div>
          <button className="btn" onClick={() => setRes({ manual: true, params: {}, proposal: { status: "OK", kind: "manual", title: "Écriture manuelle", journal: mj, date: new Date().toISOString().slice(0, 10), reference: "", label: "Écriture manuelle", lines: [{ account: "", label: "", debit: "", credit: "" }, { account: "", label: "", debit: "", credit: "" }], reasoning: ["Saisie libre : le contrôle d'équilibre et des comptes est fait à l'enregistrement."], assumptions: [], warnings: [], review: [], errors: [], questions: [] } })}>Saisir une écriture libre</button></div></div>
      {res?.proposal.status === "NEEDS_INFO" && <div className="card"><div className="h2">Informations manquantes</div><ul className="list-disc ml-5 text-sm">{res.proposal.questions.map((q: P) => <li key={q.id}>{q.text}</li>)}</ul></div>}
      {res && res.proposal.status !== "NEEDS_INFO" && <ProposalView key={res.manual ? "m" + mj : "p"} proposal={res.proposal} params={res.params} onChange={(p) => (res.manual ? setRes({ ...res, proposal: { ...res.proposal, ...p } }) : run(p))} canValidate={canValidate} startEdit={!!res.manual} />}
    </div>
  );
}
