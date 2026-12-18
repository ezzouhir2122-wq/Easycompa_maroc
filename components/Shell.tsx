import Link from "next/link";
import type { AppCtx } from "@/lib/session";
import { Nav, Toolbar } from "./Nav";

export const MENU = [
  ["/", "Tableau de bord"], ["/assistant", "Assistant comptable"], ["/ecritures/nouvelle", "Nouvelle écriture"], ["/plan-comptable", "Plan comptable"],
  ["/journal", "Journal"], ["/grand-livre", "Grand livre"], ["/balance", "Balance"], ["/exercices", "Exercices"], ["/coach", "Compta Coach"], ["/documents", "Documents"], ["/parametres", "Paramètres"],
] as const;

export default function Shell({ ctx, children }: { ctx: AppCtx; children: React.ReactNode }) {
  return (
    <div className="min-h-screen md:flex">
      <aside className="md:w-60 md:min-h-screen border-b md:border-b-0 md:border-r border-line bg-card p-3 md:sticky md:top-0 md:h-screen md:overflow-y-auto">
        <Link href="/" className="block mb-3"><div className="text-lg font-extrabold text-brand">EasyCompta <span className="text-lime">Maroc</span></div><div className="text-[11px] text-mute">Comprendre • Comptabiliser • Maîtriser</div></Link>
        <Nav items={MENU} />
      </aside>
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="flex flex-wrap items-center gap-2 border-b border-line bg-card px-4 py-2 no-print"><Toolbar ctx={{ orgs: ctx.orgs, orgId: ctx.orgId, fiscalYears: ctx.fiscalYears, fiscalYearId: ctx.fiscalYearId, userName: ctx.userName, role: ctx.role, guest: ctx.guest }} /></header>
        <main className="flex-1 p-4 md:p-6 max-w-[1400px] w-full mx-auto">{children}</main>
        <footer className="border-t border-line px-4 py-3 text-xs text-mute flex justify-between flex-wrap gap-2"><span>EasyCompta Maroc — Powered by <b className="text-brand">EasyDigia</b></span><span>© EZZOUHIR ELMUSTAPHA · OFPPT/ISGI Marrakech</span><span>Outil pédagogique : toute écriture sensible est à valider par un comptable.</span></footer>
      </div>
    </div>
  );
}
