"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export function Nav({ items }: { items: readonly (readonly [string, string])[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Menu principal" className="flex md:flex-col gap-1 overflow-x-auto">
      {items.map(([href, label], i) => {
        const on = href === "/" ? path === "/" : path.startsWith(href);
        return <Link key={href} href={href} aria-current={on ? "page" : undefined} className={`rounded-lg px-3 py-2 text-sm whitespace-nowrap ${on ? "bg-brand text-[var(--on-brand)] font-bold" : "hover:bg-card2"}`}>{i + 1}. {label}</Link>;
      })}
    </nav>
  );
}

export function Toolbar({ ctx }: { ctx: { orgs: { id: string; name: string }[]; orgId: string; fiscalYears: { id: string; label: string; status: string }[]; fiscalYearId: string; userName: string; role: string; guest?: boolean } }) {
  const router = useRouter();
  const [theme, setTheme] = useState("dark"); const [ped, setPed] = useState(false);
  useEffect(() => { setTheme(document.documentElement.dataset.theme ?? "dark"); setPed(document.documentElement.dataset.ped === "1"); }, []);
  const set = async (body: object) => { await fetch("/api/context", { method: "POST", body: JSON.stringify(body) }); router.refresh(); };
  return (
    <>
      <label className="sr-only" htmlFor="org">Entreprise</label>
      <select id="org" className="input !w-auto" value={ctx.orgId} onChange={(e) => set({ orgId: e.target.value })}>{ctx.orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
      <label className="sr-only" htmlFor="fy">Exercice</label>
      <select id="fy" className="input !w-auto" value={ctx.fiscalYearId} onChange={(e) => set({ fiscalYearId: e.target.value })}>{ctx.fiscalYears.map((f) => <option key={f.id} value={f.id}>Exercice {f.label}{f.status === "CLOSED" ? " (clôturé)" : ""}</option>)}</select>
      <span className="flex-1" />
      <button className="btn" aria-pressed={ped} onClick={() => { const v = !ped; setPed(v); localStorage.setItem("ec_ped", v ? "1" : "0"); if (v) document.documentElement.dataset.ped = "1"; else delete document.documentElement.dataset.ped; }}>🎓 Mode pédagogique : {ped ? "activé" : "désactivé"}</button>
      <button className="btn" onClick={() => { const t = theme === "dark" ? "light" : "dark"; setTheme(t); document.documentElement.dataset.theme = t; localStorage.setItem("ec_theme", t); }}>{theme === "dark" ? "☀ Mode clair" : "🌙 Mode sombre"}</button>
      <span className="text-xs text-mute">{ctx.userName} · {ctx.role}</span>
      <button className="btn" onClick={async () => { if (ctx.guest && !confirm("Avez-vous noté votre code d'accès ? Sans lui, vous ne pourrez plus retrouver vos entreprises (Paramètres › Afficher un nouveau code d'accès). Quitter quand même ?")) return; await fetch("/api/auth/logout", { method: "POST" }); router.push("/login"); router.refresh(); }}>Quitter</button>
    </>
  );
}
