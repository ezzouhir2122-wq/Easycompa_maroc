"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AccessCodeBox } from "./AccessCode";

// Création d'une entreprise d'entraînement (journaux + exercice ouvert créés automatiquement).
export default function OrgForm() {
  const r = useRouter(); const [name, setName] = useState(""); const [year, setYear] = useState(String(new Date().getFullYear()));
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false); const [code, setCode] = useState("");
  return (
    <form className="space-y-2" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setMsg("");
      const res = await fetch("/api/orgs", { method: "POST", body: JSON.stringify({ name, year }) }); const j = await res.json();
      setBusy(false);
      if (!res.ok) { setMsg(j.error); return; }
      if (j.accessCode) setCode(j.accessCode);
      setMsg(`« ${name} » est créée et sélectionnée : vous pouvez saisir vos écritures.`); setName(""); r.refresh();
    }}>
      <div><label className="lbl" htmlFor="orgName">Nom de l'entreprise</label><input id="orgName" className="input" required minLength={2} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex. SARL Atlas Négoce" /></div>
      <div><label className="lbl" htmlFor="orgYear">Exercice comptable (année)</label><input id="orgYear" className="input !w-32" type="number" required min={2000} max={2100} value={year} onChange={(e) => setYear(e.target.value)} /></div>
      <button className="btn btn-primary" disabled={busy}>{busy ? "Création…" : "Créer mon entreprise"}</button>
      <p role="status" className="text-sm text-mute">{msg}</p>
      {code && <AccessCodeBox code={code} />}
    </form>
  );
}
