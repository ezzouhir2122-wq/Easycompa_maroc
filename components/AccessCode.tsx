"use client";
import { useState } from "react";

// Affiche le code d'accès d'un espace personnel : il n'est montré qu'une fois, le stagiaire doit le noter.
export function AccessCodeBox({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="rounded-lg border-2 border-lime p-3 space-y-2" role="alert">
      <div className="font-bold">Votre code d'accès personnel</div>
      <div className="flex flex-wrap items-center gap-2">
        <code className="text-2xl font-extrabold tracking-wider text-lime select-all">{code}</code>
        <button type="button" className="btn" onClick={async () => { await navigator.clipboard.writeText(code); setCopied(true); }}>{copied ? "Copié ✓" : "Copier"}</button>
      </div>
      <p className="text-sm">Notez-le maintenant (cahier, photo, message à vous-même) : <b>il ne sera plus affiché</b>. Il permet de retrouver vos entreprises sur n'importe quel PC, même après « Quitter » ou l'effacement des cookies : page de connexion › « J'ai un code d'accès ».</p>
    </div>
  );
}

export function NewAccessCode() {
  const [code, setCode] = useState(""); const [err, setErr] = useState("");
  return (
    <div className="space-y-2">
      <button type="button" className="btn" onClick={async () => {
        if (code && !confirm("Un nouveau code remplace l'ancien, qui ne fonctionnera plus. Continuer ?")) return;
        const r = await fetch("/api/guest/code", { method: "POST" }); const j = await r.json();
        if (r.ok) { setCode(j.code); setErr(""); } else setErr(j.error);
      }}>{code ? "Générer un autre code" : "Afficher un nouveau code d'accès"}</button>
      {err && <p role="alert" className="text-bad text-sm">{err}</p>}
      {code && <AccessCodeBox code={code} />}
    </div>
  );
}
