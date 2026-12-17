import { handle } from "@/lib/api";
import { apiCtx } from "@/lib/session";
import { prisma } from "@/lib/db";
const strip = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export const GET = (req: Request) => handle(async () => {
  await apiCtx(); const u = new URL(req.url); const q = (u.searchParams.get("q") ?? "").trim(); const cls = u.searchParams.get("class"); const parent = u.searchParams.get("parent");
  const rows = await prisma.account.findMany({ where: { ...(cls && { classNo: cls }), ...(parent !== null && parent !== "" && { parentNumber: parent }) }, orderBy: { number: "asc" }, select: { number: true, label: true, classNo: true, nature: true, normalBalance: true, verification: true, parentNumber: true } });
  const t = strip(q); const words = t.split(/\s+/).filter(Boolean);
  const out = !q ? rows : rows.filter((r) => /^\d+$/.test(q) ? r.number.startsWith(q) : words.every((w) => strip(r.label).includes(w)));
  return { total: out.length, accounts: out.slice(0, 300) };
});
