import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { LedgerError } from "./ledger";
export async function handle(fn: () => Promise<unknown>) {
  try { const r = await fn(); return r instanceof Response ? r : NextResponse.json(r); }
  catch (e) {
    if (e instanceof Response) return e;
    if (e instanceof ZodError) return NextResponse.json({ error: "Données invalides : " + e.issues.map((i) => i.path.join(".") + " " + i.message).join("; ") }, { status: 400 });
    if (e instanceof LedgerError) return NextResponse.json({ error: e.message, issues: e.issues }, { status: 422 });
    console.error(e); return NextResponse.json({ error: "Erreur interne" }, { status: 500 });
  }
}
