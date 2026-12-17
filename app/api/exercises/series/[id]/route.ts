import PDFDocument from "pdfkit";
import { handle } from "@/lib/api";
import { apiCtx } from "@/lib/session";
import { prisma } from "@/lib/db";
import { LedgerError } from "@/lib/ledger";
import { buildProposal } from "@/lib/engine/ops";
import { fmt } from "@/lib/money";

// Fiche PDF de série (formateur). ?corrige=1 ajoute le corrigé.
export const GET = (req: Request, { params }: { params: Promise<{ id: string }> }) => handle(async () => {
  const ctx = await apiCtx(); const { id } = await params;
  if (ctx.role !== "ADMIN" && ctx.role !== "TRAINER") throw new LedgerError("Réservé aux formateurs.");
  const corrige = new URL(req.url).searchParams.get("corrige") === "1";
  const list = await prisma.exercise.findMany({ where: { orgId: ctx.orgId, OR: [{ seriesId: id }, { id }] }, orderBy: { createdAt: "asc" } });
  if (!list.length) throw new LedgerError("Série introuvable.");
  const s = ctx.settings; const doc = new PDFDocument({ size: "A4", margin: 40 }); const chunks: Buffer[] = []; doc.on("data", (c) => chunks.push(c));
  const done = new Promise<Buffer>((r) => doc.on("end", () => r(Buffer.concat(chunks))));
  doc.fontSize(16).text(`Fiche d'exercices${corrige ? " — CORRIGÉ" : ""} — Comptabilité CGNC`).fontSize(10).fillColor("#444").text([s.filiere && `Filière ${s.filiere}`, s.efp, s.annee && `Année ${s.annee}`].filter(Boolean).join(" · ") || "Coordonnées pédagogiques : voir Paramètres").text("EasyCompta Maroc — Powered by EasyDigia").fillColor("#000").moveDown();
  list.forEach((e, i) => {
    doc.fontSize(12).text(`Exercice ${i + 1} — ${e.title} (niveau ${e.level})`, { underline: true }).fontSize(10).text(e.statement).moveDown(0.5);
    if (corrige) { const p = buildProposal(JSON.parse(e.params)); p.lines.forEach((l) => doc.text(`${l.account}  ${l.label}   D ${l.debit ? fmt(l.debit) : "-"}   C ${l.credit ? fmt(l.credit) : "-"}`)); doc.fontSize(8).fillColor("#555").text(p.reasoning.join(" ")).fillColor("#000"); }
    doc.moveDown();
  });
  doc.end(); const pdf = await done;
  return new Response(new Uint8Array(pdf), { headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="serie${corrige ? "-corrige" : ""}.pdf"` } });
});
