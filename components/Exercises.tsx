"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { fmt } from "@/lib/money";
/* eslint-disable @typescript-eslint/no-explicit-any */
const LV = ["", "Débutant", "Intermédiaire", "Professionnel"];

function Attempt({ ex, accounts, onDone }: { ex: any; accounts: { n: string; l: string }[]; onDone: () => void }) {
  const [rows, setRows] = useState([{ account: "", debit: "", credit: "" }, { account: "", debit: "", credit: "" }, { account: "", debit: "", credit: "" }]); const [fb, setFb] = useState<any>(null); const [err, setErr] = useState("");
  const set = (i: number, k: string, v: string) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  return (
    <div className="space-y-2">
      <datalist id="accs">{accounts.map((a) => <option key={a.n} value={a.n}>{a.l}</option>)}</datalist>
      {!fb && <>
        <table className="tbl"><thead><tr><th>Compte</th><th>Débit (DH)</th><th>Crédit (DH)</th></tr></thead><tbody>{rows.map((r, i) => <tr key={i}>
          <td><input aria-label="Compte" list="accs" className="input" value={r.account} onChange={(e) => set(i, "account", e.target.value)} /></td>
          <td><input aria-label="Débit" className="input text-right" inputMode="decimal" value={r.debit} onChange={(e) => set(i, "debit", e.target.value)} /></td>
          <td><input aria-label="Crédit" className="input text-right" inputMode="decimal" value={r.credit} onChange={(e) => set(i, "credit", e.target.value)} /></td></tr>)}</tbody></table>
        <div className="flex gap-2"><button className="btn" onClick={() => setRows([...rows, { account: "", debit: "", credit: "" }])}>+ Ligne</button>
          <button className="btn btn-primary" onClick={async () => { setErr(""); const r = await fetch(`/api/exercises/${ex.id}/attempt`, { method: "POST", body: JSON.stringify({ answer: rows }) }); const j = await r.json(); if (r.ok) { setFb(j); onDone(); } else setErr(j.error); }}>Corriger ma réponse</button></div>
        {err && <p role="alert" className="text-bad">{err}</p>}</>}
      {fb && <div className="rounded-lg bg-card2 p-3 space-y-2 text-sm" aria-live="polite">
        <div className="text-xl font-extrabold text-brand">Note : {fb.score} / 20</div>
        <ul>{fb.lines.map((l: any, i: number) => <li key={i}>{l.ok ? "✅" : "❌"} <b>{l.expected.account}</b> {l.expected.label} — {l.message}</li>)}{fb.extra.map((x: string) => <li key={x}>⚠ {x}</li>)}{!fb.balanced && <li>⚠ Votre écriture n'est pas équilibrée.</li>}</ul>
        <div className="font-bold">Correction</div>
        <table className="tbl"><tbody>{fb.correction.map((l: any, i: number) => <tr key={i}><td>{l.account}</td><td>{l.label}</td><td className="num">{l.debit ? fmt(l.debit) : ""}</td><td className="num">{l.credit ? fmt(l.credit) : ""}</td></tr>)}</tbody></table>
        <ul className="list-disc ml-5 text-mute">{fb.explanation.map((x: string) => <li key={x}>{x}</li>)}</ul></div>}
    </div>
  );
}

export default function Exercises({ exercises, accounts, chapters, trainer, results }: { exercises: any[]; accounts: { n: string; l: string }[]; chapters: Record<string, string>; trainer: boolean; results: any[] }) {
  const r = useRouter(); const [open, setOpen] = useState<string | null>(null); const [level, setLevel] = useState(1); const [sel, setSel] = useState<string[]>(["achats"]); const [count, setCount] = useState(1); const [err, setErr] = useState("");
  const create = async () => { setErr(""); const res = await fetch("/api/exercises", { method: "POST", body: JSON.stringify({ level, chapters: sel, count }) }); const j = await res.json(); if (!res.ok) return setErr(j.error); r.refresh(); setOpen(j.ids[0]); };
  return (
    <div className="space-y-4 max-w-5xl">
      <h1 className="h1">Exercices — mode formation OFPPT</h1>
      <details className="card"><summary className="font-bold cursor-pointer">Notions de base (mode débutant)</summary>
        <div className="grid md:grid-cols-2 gap-2 text-sm mt-2">
          {[["Qu'est-ce qu'un compte ?", "Une fiche qui suit l'évolution d'un élément (banque, client, achats…) avec un numéro CGNC."], ["Débit / crédit", "Le débit est la colonne de gauche, le crédit celle de droite. Ce ne sont ni « bien » ni « mal » : ce sont deux côtés."], ["Partie double", "Chaque opération est écrite deux fois : total des débits = total des crédits."], ["Choisir un numéro", "Le 1er chiffre = la classe (1 financement, 2 immobilisations, 3 actif circulant, 4 dettes circulantes, 5 trésorerie, 6 charges, 7 produits)."], ["Charge ou produit ?", "Charge = consommation qui réduit le résultat (classe 6). Produit = vente/service qui l'augmente (classe 7)."], ["Actif ou passif ?", "Actif = ce que possède l'entreprise ou on lui doit (classes 2, 3, 5). Passif = ce qu'elle doit ou ses ressources (classes 1, 4)."], ["HT, TVA, TTC", "TTC = HT + TVA. Si HT connu : TVA = HT × taux. Si TTC connu : HT = TTC ÷ (1 + taux). Le taux applicable doit être vérifié."], ["Règle pratique", "Actif et charges augmentent au débit ; passif et produits augmentent au crédit."]].map(([t, d]) => <div key={t} className="rounded-lg bg-card2 p-2"><b>{t}</b><br />{d}</div>)}
        </div></details>
      <div className="card space-y-2"><div className="h2">{trainer ? "Créer une série d'exercices" : "Générer un exercice"}</div>
        <div className="flex flex-wrap gap-3 items-end">
          <div><label className="lbl" htmlFor="lv">Niveau</label><select id="lv" className="input" value={level} onChange={(e) => setLevel(+e.target.value)}>{[1, 2, 3].map((l) => <option key={l} value={l}>{l} — {LV[l]}</option>)}</select></div>
          <fieldset><legend className="lbl">Chapitres</legend><div className="flex flex-wrap gap-2">{Object.entries(chapters).map(([k, v]) => <label key={k} className="text-sm flex items-center gap-1"><input type="checkbox" checked={sel.includes(k)} onChange={(e) => setSel(e.target.checked ? [...sel, k] : sel.filter((x) => x !== k))} />{v}</label>)}</div></fieldset>
          {trainer && <div><label className="lbl" htmlFor="cnt">Nombre</label><input id="cnt" type="number" min={1} max={20} className="input !w-20" value={count} onChange={(e) => setCount(+e.target.value)} /></div>}
          <button className="btn btn-primary" disabled={!sel.length} onClick={create}>Générer</button></div>{err && <p role="alert" className="text-bad">{err}</p>}</div>
      {trainer && [...new Set(exercises.filter((e) => e.seriesId).map((e) => e.seriesId))].map((sid, i) => <div key={sid} className="card flex flex-wrap items-center gap-2"><b>Série {i + 1}</b><span className="text-sm text-mute">{exercises.filter((e) => e.seriesId === sid).length} exercices</span><a className="btn" href={`/api/exercises/series/${sid}`}>PDF énoncés</a><a className="btn" href={`/api/exercises/series/${sid}?corrige=1`}>PDF corrigé</a></div>)}
      <div className="space-y-2">
        {exercises.length === 0 && <div className="card text-mute">Aucun exercice. Générez-en un ci-dessus.</div>}
        {exercises.map((e) => (
          <div key={e.id} className="card"><button className="w-full text-left flex justify-between gap-2" aria-expanded={open === e.id} onClick={() => setOpen(open === e.id ? null : e.id)}><span><b>{e.title}</b> <span className="badge">{LV[e.level]}</span> <span className="badge">{chapters[e.chapter]}</span></span><span className="text-xs text-mute">{e.best !== null ? `meilleure note : ${e.best}/20` : "pas encore tenté"}</span></button>
            {open === e.id && <div className="mt-2 space-y-2"><p className="whitespace-pre-line text-sm">{e.statement}</p><Attempt ex={e} accounts={accounts} onDone={() => r.refresh()} />
              {trainer && <a className="btn" href={`/api/exercises/series/${e.seriesId ?? e.id}?corrige=1`}>Fiche PDF + corrigé</a>} {trainer && <a className="btn" href={`/api/exercises/series/${e.seriesId ?? e.id}`}>Fiche PDF (énoncés)</a>}</div>}</div>
        ))}
      </div>
      {trainer && <div className="card overflow-x-auto"><div className="h2">Suivi des résultats</div><table className="tbl"><thead><tr><th>Stagiaire</th><th>Exercice</th><th>Niveau</th><th className="num">Note</th><th>Date</th></tr></thead><tbody>{results.map((a) => <tr key={a.id}><td>{a.user}</td><td>{a.title}</td><td>{LV[a.level]}</td><td className="num">{a.score}/20</td><td>{a.date}</td></tr>)}{results.length === 0 && <tr><td colSpan={5} className="text-mute">Aucune tentative.</td></tr>}</tbody></table></div>}
    </div>
  );
}
