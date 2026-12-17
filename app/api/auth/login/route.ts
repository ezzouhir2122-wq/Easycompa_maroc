import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { checkPassword, signToken, rateLimit } from "@/lib/auth";
import { handle } from "@/lib/api";

export const POST = (req: Request) => handle(async () => {
  const { email, password } = z.object({ email: z.string().email(), password: z.string().min(1) }).parse(await req.json());
  if (!rateLimit("login:" + email.toLowerCase(), 10, 15 * 60_000)) return NextResponse.json({ error: "Trop de tentatives, réessayez dans 15 minutes." }, { status: 429 });
  const u = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
  if (!u || !checkPassword(password, u.passwordHash)) return NextResponse.json({ error: "Identifiants incorrects." }, { status: 401 });
  const res = NextResponse.json({ ok: true });
  res.cookies.set("ec_session", signToken(u.id), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 12 * 3600 });
  return res;
});
