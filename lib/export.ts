import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import { fmt } from "./money";
import { Ctx, Filters, generalLedger, listEntries, trialBalance } from "./ledger";

export interface Table { title: string; subtitle: string; headers: string[]; numeric: boolean[]; rows: string[][]; foot?: string[] }
const cents = (n: number) => (n ? fmt(n) : "");

export async function buildTable(ctx: Ctx, kind: string, f: Filters, orgName: string): Promise<Table> {
  const sub = `${orgName} — édité le ${new Date().toISOString().slice(0, 10)} — EasyCompta Maroc, Powered by EasyDigia`;
  if (kind === "journal") {
    const rows = await listEntries(ctx, f); let d = 0, c = 0; const out: string[][] = [];
    for (const e of rows) for (const l of e.lines) { d += l.debit; c += l.credit; out.push([e.date, e.reference, e.journal, l.account, l.accountLabel, cents(l.debit), cents(l.credit), e.status === "VALIDATED" ? "validée" : "provisoire"]); }
    return { title: "Journal", subtitle: sub, headers: ["Date", "Pièce", "Journal", "Compte", "Libellé", "Débit", "Crédit", "Statut"], numeric: [false, false, false, false, false, true, true, false], rows: out, foot: ["", "", "", "", "Totaux", fmt(d), fmt(c), ""] };
  }
  if (kind === "grand-livre") {
    const gl = await generalLedger(ctx, f); const out: string[][] = [];
    for (const a of gl) { for (const l of a.lines) out.push([`${a.number} ${a.label}`, l.date, l.reference, l.label, cents(l.debit), cents(l.credit), fmt(Math.abs(l.balance)), l.balance >= 0 ? "D" : "C"]); out.push([`Total ${a.number}`, "", "", "", fmt(a.debit), fmt(a.credit), fmt(Math.abs(a.balance)), a.balance >= 0 ? "D" : "C"]); }
    return { title: "Grand livre (écritures validées)", subtitle: sub, headers: ["Compte", "Date", "Référence", "Libellé", "Débit", "Crédit", "Solde progressif", "Sens"], numeric: [false, false, false, false, true, true, true, false], rows: out };
  }
  const tb = await trialBalance(ctx, f);
  return { title: "Balance à six colonnes", subtitle: sub, headers: ["Compte", "Intitulé", "Mvts débit", "Mvts crédit", "Solde débiteur", "Solde créditeur"], numeric: [false, false, true, true, true, true],
    rows: tb.rows.map((r) => [r.number, r.label, fmt(r.debit), fmt(r.credit), cents(r.balDebit), cents(r.balCredit)]), foot: ["", "TOTAUX", fmt(tb.totals.debit), fmt(tb.totals.credit), fmt(tb.totals.balDebit), fmt(tb.totals.balCredit)] };
}

export const toCsv = (t: Table) => "\ufeff" + [t.headers, ...t.rows, ...(t.foot ? [t.foot] : [])].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"`).join(";")).join("\r\n"); // préfixe ' : anti-injection de formules

export async function toXlsx(t: Table): Promise<Buffer> {
  const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet(t.title.slice(0, 30));
  ws.addRow([t.title]).font = { bold: true, size: 14 }; ws.addRow([t.subtitle]); ws.addRow([]);
  ws.addRow(t.headers).font = { bold: true };
  const num = (s: string) => (s === "" ? "" : Number(s.replace(/\s|\u202f|\u00a0/g, "").replace(",", ".")));
  const push = (r: string[]) => ws.addRow(r.map((c, i) => (t.numeric[i] ? num(c) : /^[=+\-@]/.test(c) ? "'" + c : c)));
  t.rows.forEach(push); if (t.foot) push(t.foot).font = { bold: true };
  t.numeric.forEach((n, i) => { if (n) ws.getColumn(i + 1).numFmt = "#,##0.00"; ws.getColumn(i + 1).width = n ? 16 : 24; });
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export function toPdf(t: Table): Promise<Buffer> {
  return new Promise((resolve) => {
    const doc = new PDFDocument({ size: "A4", layout: "landscape", margin: 30 }); const chunks: Buffer[] = [];
    doc.on("data", (c) => chunks.push(c)); doc.on("end", () => resolve(Buffer.concat(chunks)));
    const W = doc.page.width - 60; const wts = t.headers.map((_, i) => (t.numeric[i] ? 1 : 1.6)); const sum = wts.reduce((a, b) => a + b, 0); const cw = wts.map((w) => (w / sum) * W);
    doc.fontSize(14).text(t.title); doc.fontSize(8).fillColor("#555").text(t.subtitle).fillColor("#000").moveDown();
    const row = (r: string[], bold = false) => {
      if (doc.y > doc.page.height - 50) doc.addPage();
      const y = doc.y; let x = 30; doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(7.5);
      r.forEach((c, i) => { doc.text(String(c), x, y, { width: cw[i] - 4, align: t.numeric[i] ? "right" : "left", lineBreak: false, ellipsis: true }); x += cw[i]; });
      doc.y = y + 11;
    };
    row(t.headers, true); doc.moveTo(30, doc.y).lineTo(30 + W, doc.y).stroke(); doc.moveDown(0.2); t.rows.forEach((r) => row(r)); if (t.foot) { doc.moveTo(30, doc.y).lineTo(30 + W, doc.y).stroke(); row(t.foot, true); }
    doc.end();
  });
}
