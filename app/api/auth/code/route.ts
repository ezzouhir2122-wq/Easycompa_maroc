import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { handle } from "@/lib/api";
import { rateLimit, signToken } from "@/lib/auth";
import { findByAccessCode } from "@/lib/orgs";

// Connexion à un espace personnel de stagiaire avec son code d'accès (autre PC, cookies effacés, après « Quitter »).
export const POST = (req: Request) => handle(async () => {
  const { code } = z.object({ code: z.string().trim().min(1).max(40) }).parse(await req.json());
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  if (!rateLimit("code:" + ip, 10, 15 * 60_000)) return NextResponse.json({ error: "Trop de tentatives, réessayez dans 15 minutes." }, { status: 429 });
  const u = await findByAccessCode(prisma, code);
  if (!u) return NextResponse.json({ error: "Code d'accès incorrect." }, { status: 401 });
  const res = NextResponse.json({ ok: true });
  res.cookies.set("ec_session", signToken(u.id, 24 * 365), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 365 * 24 * 3600 });
  for (const c of ["ec_org", "ec_fy"]) res.cookies.delete(c);
  return res;
});
