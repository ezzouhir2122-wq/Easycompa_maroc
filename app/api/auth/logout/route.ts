import { NextResponse } from "next/server";
export async function POST() { const r = NextResponse.json({ ok: true }); for (const c of ["ec_session", "ec_org", "ec_fy"]) r.cookies.delete(c); return r; }
