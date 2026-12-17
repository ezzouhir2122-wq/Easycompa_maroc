"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function PedagoForm({ init }: { init: { filiere: string; efp: string; annee: string } }) {
  const r = useRouter(); const [v, setV] = useState(init); const [msg, setMsg] = useState("");
  const F = ({ k, label }: { k: keyof typeof v; label: string }) => <div><label className="lbl" htmlFor={k}>{label}</label><input id={k} className="input" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></div>;
  return (
    <div className="space-y-2">
      <F k="filiere" label="Filière" /><F k="efp" label="Établissement" /><F k="annee" label="Année" />
      <button className="btn btn-primary" onClick={async () => { const res = await fetch("/api/settings", { method: "POST", body: JSON.stringify(v) }); const j = await res.json(); setMsg(res.ok ? "Enregistré." : j.error); r.refresh(); }}>Enregistrer</button>
      <p role="status" className="text-sm text-mute">{msg}</p>
    </div>
  );
}
