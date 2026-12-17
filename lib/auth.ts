import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

export const hashPassword = (pw: string) => { const salt = randomBytes(16).toString("hex"); return `${salt}:${scryptSync(pw, salt, 32).toString("hex")}`; };
export const checkPassword = (pw: string, stored: string) => {
  const [salt, h] = stored.split(":"); if (!salt || !h) return false;
  const a = Buffer.from(h, "hex"), b = scryptSync(pw, salt, 32); return a.length === b.length && timingSafeEqual(a, b);
};
const secret = () => {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) { if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET (>= 32 caractères) obligatoire en production."); return "dev-only-secret-dev-only-secret-0000"; }
  return s;
};
const sig = (v: string) => createHmac("sha256", secret()).update(v).digest("base64url");
export const signToken = (userId: string, hours = 12) => { const p = Buffer.from(JSON.stringify({ u: userId, e: Date.now() + hours * 3600_000 })).toString("base64url"); return `${p}.${sig(p)}`; };
export function readToken(t?: string): string | null {
  if (!t) return null; const [p, s] = t.split("."); if (!p || !s || sig(p) !== s) return null;
  try { const { u, e } = JSON.parse(Buffer.from(p, "base64url").toString()); return e > Date.now() ? u : null; } catch { return null; }
}
/** Limiteur simple en mémoire (par instance). */
const hits = new Map<string, number[]>();
export function rateLimit(key: string, max: number, windowMs = 3600_000) {
  const now = Date.now(); const arr = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (arr.length >= max) { hits.set(key, arr); return false; } arr.push(now); hits.set(key, arr); return true;
}
