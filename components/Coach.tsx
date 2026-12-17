"use client";
import { useState } from "react";
/* eslint-disable @typescript-eslint/no-explicit-any */
export default function Coach() {
  const [msgs, setMsgs] = useState<any[]>([{ role: "bot", answer: "Bonjour, je suis Compta Coach. Posez une question en français (ex. « Explique-moi le compte 5141 »). Je cite mes sources et je dis quand je ne suis pas certain. Je ne peux modifier aucune écriture.", sources: [], uncertain: false }]); const [text, setText] = useState(""); const [busy, setBusy] = useState(false);
  async function send(m: string) { if (!m.trim()) return; setMsgs((x) => [...x, { role: "me", answer: m }]); setText(""); setBusy(true); const r = await fetch("/api/coach", { method: "POST", body: JSON.stringify({ message: m }) }); const j = await r.json(); setBusy(false); setMsgs((x) => [...x, { role: "bot", ...(r.ok ? j : { answer: j.error, sources: [] }) }]); }
  async function tr(i: number) { const r = await fetch("/api/coach", { method: "POST", body: JSON.stringify({ message: "traduction", translate: msgs[i].answer }) }); const j = await r.json(); setMsgs((x) => x.map((m, k) => (k === i ? { ...m, translation: j.translation ?? j.message } : m))); }
  return (
    <div className="max-w-3xl space-y-3"><h1 className="h1">Compta Coach</h1>
      <div className="card space-y-3 min-h-64" aria-live="polite">{msgs.map((m, i) => (
        <div key={i} className={m.role === "me" ? "text-right" : ""}><div className={`inline-block rounded-xl p-3 text-sm text-left max-w-[90%] whitespace-pre-line ${m.role === "me" ? "bg-brand text-[var(--on-brand)]" : "bg-card2"}`}>{m.answer}
          {m.role === "bot" && m.sources?.length > 0 && <div className="mt-2 text-xs text-mute">Sources : {m.sources.join(" · ")}</div>}
          {m.role === "bot" && m.uncertain && <div className="text-xs text-warn">Réponse pédagogique non vérifiée contre le PDF « fonctionnement des comptes » : à confirmer.</div>}
          {m.role === "bot" && i > 0 && <div className="mt-1"><button className="underline text-xs" onClick={() => tr(i)}>Traduire en arabe</button></div>}
          {m.translation && <div dir="rtl" className="mt-1 text-sm">{m.translation}</div>}</div></div>))}
        {busy && <div className="text-mute text-sm">…</div>}</div>
      <div className="flex flex-wrap gap-1">{["Pourquoi le fournisseur est-il crédité ?", "Quelle différence entre une charge et une immobilisation ?", "Quel compte utiliser pour un ordinateur ?", "Pourquoi la TVA apparaît-elle au débit ?", "Explique-moi le compte 5141", "Donne-moi un exercice similaire", "Corrige mon écriture : débit 6111 5000 débit 34552 1000 crédit 4411 6000", "Différence entre 4411 et 4417"].map((e) => <button key={e} className="badge hover:border-brand" onClick={() => send(e)}>{e}</button>)}</div>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); send(text); }}><label className="sr-only" htmlFor="cq">Votre question</label><input id="cq" className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Votre question…" /><button className="btn btn-primary" disabled={busy}>Envoyer</button></form></div>
  );
}
