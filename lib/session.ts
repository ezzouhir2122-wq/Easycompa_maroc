import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "./db";
import { readToken } from "./auth";
import type { Ctx, Role } from "./ledger";
import { GUEST_DOMAIN } from "./orgs";

export interface AppCtx extends Ctx { shared: boolean; guest: boolean; userName: string; email: string; orgName: string; fiscalYearId: string; fiscalYears: { id: string; label: string; status: string }[]; orgs: { id: string; name: string }[]; settings: Record<string, string> }

export async function getCtx(): Promise<AppCtx | null> {
  const c = await cookies();
  const uid = readToken(c.get("ec_session")?.value);
  // Mode démo : sans session, on entre avec ce compte (variable absente = connexion obligatoire).
  const demo = process.env.DEMO_AUTOLOGIN_EMAIL?.trim().toLowerCase();
  if (!uid && !demo) return null;
  const user = await prisma.user.findUnique({ where: uid ? { id: uid } : { email: demo }, include: { memberships: { include: { org: true } } } });
  if (!user || !user.memberships.length) return null;
  const m = user.memberships.find((x) => x.orgId === c.get("ec_org")?.value) ?? user.memberships[0];
  const fys = await prisma.fiscalYear.findMany({ where: { orgId: m.orgId }, orderBy: { startDate: "desc" } });
  const fy = fys.find((f) => f.id === c.get("ec_fy")?.value) ?? fys.find((f) => f.status === "OPEN") ?? fys[0];
  return { userId: user.id, shared: !uid, guest: user.email.endsWith("@" + GUEST_DOMAIN), userName: user.name, email: user.email, orgId: m.orgId, orgName: m.org.name, role: m.role as Role, fiscalYearId: fy?.id ?? "", fiscalYears: fys.map((f) => ({ id: f.id, label: f.label, status: f.status })), orgs: user.memberships.map((x) => ({ id: x.orgId, name: x.org.name })), settings: JSON.parse(m.org.settings || "{}") };
}
export async function requireCtx(): Promise<AppCtx> { const c = await getCtx(); if (!c) redirect("/login"); return c; }
export async function apiCtx(): Promise<AppCtx> { const c = await getCtx(); if (!c) throw new Response(JSON.stringify({ error: "Non authentifié" }), { status: 401 }); return c; }
