import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handle } from "@/lib/api";
import { rateLimit, readToken, signToken } from "@/lib/auth";
import { createTrainingOrg } from "@/lib/orgs";

const YEAR = 365 * 24 * 3600;
// Création d'une entreprise d'entraînement par le stagiaire.
export const POST = (req: Request) => handle(async () => {
  const ctx = await apiCtx();
  const b = z.object({ name: z.string().trim().min(2).max(80), year: z.coerce.number().int().min(2000).max(2100) }).parse(await req.json());
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  if (!rateLimit("org:" + ip, 5)) return NextResponse.json({ error: "Trop de créations, réessayez dans une heure." }, { status: 429 });
  // Sans session = compte démo partagé par tous les visiteurs : on crée un espace personnel pour ce navigateur.
  const shared = !readToken((await cookies()).get("ec_session")?.value);
  const r = await prisma.$transaction((tx) => createTrainingOrg(tx, { userId: ctx.userId, guestFrom: shared ? ctx.userId : undefined, name: b.name, year: b.year }));
  // Le code d'accès n'est affiché qu'une fois : il permet de retrouver l'espace sur un autre appareil.
  const res = NextResponse.json({ ok: true, accessCode: r.accessCode ?? null });
  if (shared) res.cookies.set("ec_session", signToken(r.userId, 24 * 365), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: YEAR });
  res.cookies.set("ec_org", r.orgId, { path: "/", httpOnly: true, sameSite: "lax", maxAge: YEAR });
  res.cookies.set("ec_fy", r.fiscalYearId, { path: "/", httpOnly: true, sameSite: "lax", maxAge: YEAR });
  return res;
});
