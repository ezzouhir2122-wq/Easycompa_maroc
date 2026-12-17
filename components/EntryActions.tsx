"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
export default function EntryActions({ id, status, canPost, reversed, isReversal }: { id: string; status: string; canPost: boolean; reversed: boolean; isReversal: boolean }) {
  const r = useRouter(); const [err, setErr] = useState("");
  const call = async (url: string, method: string, body?: object) => { setErr(""); const res = await fetch(url, { method, body: body && JSON.stringify(body) }); const j = await res.json(); if (!res.ok) { setErr(j.error); return false; } r.refresh(); return true; };
  return (
    <span className="flex flex-wrap gap-1 items-center no-print">
      {status === "DRAFT" && canPost && <button className="btn btn-primary" onClick={async () => { const ok = await call(`/api/entries/${id}/validate`, "POST", {}); if (!ok && confirm("Validation refusée. Si c'est un doublon volontaire, valider quand même ?")) call(`/api/entries/${id}/validate`, "POST", { allowDuplicate: true }); }}>Valider</button>}
      {status === "DRAFT" && <button className="btn btn-danger" onClick={() => confirm("Supprimer ce brouillon ?") && call(`/api/entries/${id}/validate`, "DELETE")}>Supprimer</button>}
      {status === "VALIDATED" && canPost && !reversed && !isReversal && <button className="btn" onClick={() => { const reason = prompt("Motif de la contrepassation (obligatoire) :"); if (reason) call(`/api/entries/${id}/reverse`, "POST", { reason }); }}>Contrepasser</button>}
      {err && <span role="alert" className="text-bad text-xs">{err}</span>}
    </span>
  );
}
