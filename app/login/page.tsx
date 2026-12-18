"use client";
import { useState } from "react";
export default function Login() {
  const [err, setErr] = useState("");
  const [codeErr, setCodeErr] = useState("");
  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4">
      <form className="card w-full max-w-sm space-y-3" onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const r = await fetch("/api/auth/login", { method: "POST", body: JSON.stringify({ email: f.get("email"), password: f.get("password") }) }); if (r.ok) location.href = "/"; else setErr((await r.json()).error); }}>
        <div><div className="text-2xl font-extrabold text-brand">EasyCompta <span className="text-lime">Maroc</span></div><div className="text-xs text-mute">Comprendre • Comptabiliser • Maîtriser — Powered by EasyDigia</div></div>
        <div><label className="lbl" htmlFor="email">E-mail</label><input id="email" name="email" type="email" required className="input" defaultValue="comptable@demo.ma" /></div>
        <div><label className="lbl" htmlFor="pw">Mot de passe</label><input id="pw" name="password" type="password" required className="input" /></div>
        {err && <p role="alert" className="text-bad text-sm">{err}</p>}
        <button className="btn btn-primary w-full justify-center">Se connecter</button>
        <p className="text-xs text-mute">Démo fictive : admin@, comptable@, formateur@, etudiant@ <b>demo.ma</b> — mot de passe indiqué dans le README.</p>
      </form>
      <form id="code" className="card w-full max-w-sm space-y-3 mt-4" onSubmit={async (e) => { e.preventDefault(); setCodeErr(""); const f = new FormData(e.currentTarget); const r = await fetch("/api/auth/code", { method: "POST", body: JSON.stringify({ code: f.get("code") }) }); if (r.ok) location.href = "/"; else setCodeErr((await r.json()).error); }}>
        <div className="font-bold">J&apos;ai un code d&apos;accès</div>
        <p className="text-xs text-mute">Stagiaire : saisissez le code reçu à la création de votre entreprise pour retrouver votre espace sur ce PC.</p>
        <div><label className="lbl" htmlFor="ac">Code d&apos;accès</label><input id="ac" name="code" required autoComplete="off" spellCheck={false} className="input font-mono uppercase" placeholder="XXXXXX-XXXXX-XXXXX" /></div>
        {codeErr && <p role="alert" className="text-bad text-sm">{codeErr}</p>}
        <button className="btn btn-primary w-full justify-center">Retrouver mon espace</button>
      </form>
      <p className="text-xs text-mute mt-4">© EZZOUHIR ELMUSTAPHA · OFPPT/ISGI Marrakech</p>
    </div>
  );
}
