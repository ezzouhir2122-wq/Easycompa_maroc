// Services comptables : écritures, journal, grand livre, balance. Toutes les requêtes sont filtrées par organisation.
import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { checkEntry, Issue } from "./engine/validate";
import { Cents } from "./money";

export type Role = "ADMIN" | "ACCOUNTANT" | "TRAINER" | "STUDENT";
export interface Ctx { userId: string; orgId: string; role: Role }
export class LedgerError extends Error { constructor(msg: string, public issues: Issue[] = []) { super(msg); } }

const CAN_POST: Role[] = ["ADMIN", "ACCOUNTANT"];
const need = (ctx: Ctx, roles: Role[], what: string) => { if (!roles.includes(ctx.role)) throw new LedgerError(`Action réservée aux rôles ${roles.join(", ")} : ${what}.`); };
const iso = (d: Date) => d.toISOString().slice(0, 10);
const day = (s: string) => new Date(s + "T00:00:00.000Z");

export async function audit(db: Prisma.TransactionClient | typeof prisma, ctx: Pick<Ctx, "userId" | "orgId">, action: string, entity: string, entityId?: string, detail: object = {}) {
  await db.auditLog.create({ data: { orgId: ctx.orgId, userId: ctx.userId, action, entity, entityId, detail: JSON.stringify(detail) } });
}

export interface LineInput { account: string; label?: string; debit: Cents; credit: Cents }
export interface DraftInput { fiscalYearId: string; journalCode: string; date: string; reference: string; label: string; lines: LineInput[]; origin?: string; kind?: string; explanation?: unknown }

const dedupKey = (orgId: string, i: Pick<DraftInput, "date" | "reference" | "lines">) =>
  createHash("sha1").update([orgId, i.date, i.reference.trim().toLowerCase(), i.lines.reduce((s, l) => s + l.debit, 0)].join("|")).digest("hex");

async function resolve(db: Prisma.TransactionClient | typeof prisma, ctx: Ctx, i: DraftInput) {
  const fy = await db.fiscalYear.findFirst({ where: { id: i.fiscalYearId, orgId: ctx.orgId } });
  if (!fy) throw new LedgerError("Exercice introuvable pour cette organisation.");
  const journal = await db.journal.findUnique({ where: { orgId_code: { orgId: ctx.orgId, code: i.journalCode } } });
  if (!journal) throw new LedgerError(`Journal ${i.journalCode} introuvable.`);
  const accounts = await db.account.findMany({ where: { number: { in: i.lines.map((l) => l.account) } } });
  const byNum = new Map(accounts.map((a) => [a.number, a]));
  const unknown = i.lines.filter((l) => !byNum.has(l.account)).map((l) => l.account);
  if (unknown.length) throw new LedgerError(`Compte(s) absent(s) du référentiel : ${unknown.join(", ")}.`);
  for (const l of i.lines) if (!Number.isSafeInteger(l.debit) || !Number.isSafeInteger(l.credit) || l.debit < 0 || l.credit < 0) throw new LedgerError("Montants invalides.");
  return { fy, journal, byNum };
}

const linesData = (i: DraftInput, byNum: Map<string, { id: string; label: string }>) =>
  i.lines.map((l, n) => ({ lineNo: n + 1, accountId: byNum.get(l.account)!.id, label: l.label || byNum.get(l.account)!.label, debitCents: BigInt(l.debit), creditCents: BigInt(l.credit) }));

export async function createDraft(ctx: Ctx, i: DraftInput) {
  need(ctx, ["ADMIN", "ACCOUNTANT", "TRAINER", "STUDENT"], "saisie");
  return prisma.$transaction(async (tx) => {
    const { journal, byNum } = await resolve(tx, ctx, i);
    const e = await tx.journalEntry.create({
      data: { orgId: ctx.orgId, fiscalYearId: i.fiscalYearId, journalId: journal.id, date: day(i.date), reference: i.reference, label: i.label, origin: i.origin ?? "MANUAL", kind: i.kind, explanation: i.explanation ? JSON.stringify(i.explanation) : null, dedupKey: dedupKey(ctx.orgId, i), createdById: ctx.userId, lines: { create: linesData(i, byNum) } },
    });
    await audit(tx, ctx, "ENTRY_DRAFT_CREATED", "JournalEntry", e.id, { origin: i.origin ?? "MANUAL" });
    return e.id;
  });
}

async function loadOwned(tx: Prisma.TransactionClient | typeof prisma, ctx: Ctx, id: string) {
  const e = await tx.journalEntry.findFirst({ where: { id, orgId: ctx.orgId }, include: { lines: { include: { account: true }, orderBy: { lineNo: "asc" } }, fiscalYear: true } });
  if (!e) throw new LedgerError("Écriture introuvable.");
  return e;
}

export async function updateDraft(ctx: Ctx, id: string, i: DraftInput) {
  need(ctx, ["ADMIN", "ACCOUNTANT", "TRAINER", "STUDENT"], "modification");
  await prisma.$transaction(async (tx) => {
    const e = await loadOwned(tx, ctx, id);
    if (e.status !== "DRAFT") throw new LedgerError("Une écriture validée ne se modifie jamais : utilisez la contrepassation.");
    const { journal, byNum } = await resolve(tx, ctx, i);
    await tx.journalLine.deleteMany({ where: { entryId: id } });
    await tx.journalEntry.update({ where: { id }, data: { fiscalYearId: i.fiscalYearId, journalId: journal.id, date: day(i.date), reference: i.reference, label: i.label, dedupKey: dedupKey(ctx.orgId, i), lines: { create: linesData(i, byNum) } } });
    await audit(tx, ctx, "ENTRY_DRAFT_UPDATED", "JournalEntry", id);
  });
}

export async function deleteDraft(ctx: Ctx, id: string) {
  await prisma.$transaction(async (tx) => {
    const e = await loadOwned(tx, ctx, id);
    if (e.status !== "DRAFT") throw new LedgerError("Une écriture validée ne se supprime pas : utilisez la contrepassation.");
    await tx.journalEntry.delete({ where: { id } });
    await audit(tx, ctx, "ENTRY_DRAFT_DELETED", "JournalEntry", id);
  });
}

export async function validateEntry(ctx: Ctx, id: string, opts: { allowDuplicate?: boolean } = {}) {
  need(ctx, CAN_POST, "validation d'une écriture");
  return prisma.$transaction(async (tx) => {
    const e = await loadOwned(tx, ctx, id);
    if (e.status !== "DRAFT") throw new LedgerError("Cette écriture est déjà validée.");
    const issues = checkEntry(
      { date: iso(e.date), reference: e.reference, lines: e.lines.map((l) => ({ account: l.account.number, debit: Number(l.debitCents), credit: Number(l.creditCents) })) },
      { startDate: iso(e.fiscalYear.startDate), endDate: iso(e.fiscalYear.endDate), status: e.fiscalYear.status },
    );
    const dup = await tx.journalEntry.findFirst({ where: { orgId: ctx.orgId, dedupKey: e.dedupKey, status: "VALIDATED", id: { not: id } } });
    if (dup) issues.push({ level: opts.allowDuplicate ? "WARNING" : "ERROR", code: "DUPLICATE", message: `Doublon potentiel : l'écriture n°${dup.seq} a la même date, pièce et montant.` });
    const errors = issues.filter((x) => x.level === "ERROR");
    if (errors.length) throw new LedgerError("Validation refusée : " + errors.map((x) => x.message).join(" "), issues);
    const last = await tx.journalEntry.aggregate({ where: { fiscalYearId: e.fiscalYearId }, _max: { seq: true } });
    await tx.journalEntry.update({ where: { id }, data: { status: "VALIDATED", seq: (last._max.seq ?? 0) + 1, validatedById: ctx.userId, validatedAt: new Date() } });
    await audit(tx, ctx, "ENTRY_VALIDATED", "JournalEntry", id, { warnings: issues.filter((x) => x.level === "WARNING").map((x) => x.code) });
    return { issues };
  });
}

/** Correction traçable : crée une écriture inverse validée, liée à l'originale. */
export async function reverseEntry(ctx: Ctx, id: string, reason: string, date?: string) {
  need(ctx, CAN_POST, "contrepassation");
  if (!reason.trim()) throw new LedgerError("Le motif de la contrepassation est obligatoire.");
  return prisma.$transaction(async (tx) => {
    const e = await loadOwned(tx, ctx, id);
    if (e.status !== "VALIDATED") throw new LedgerError("Seule une écriture validée peut être contrepassée.");
    if (e.reversalOfId) throw new LedgerError("Une contrepassation ne peut pas être contrepassée.");
    if (await tx.journalEntry.findFirst({ where: { reversalOfId: id } })) throw new LedgerError("Cette écriture a déjà été contrepassée.");
    const d = date ?? iso(e.date);
    const fy = await tx.fiscalYear.findFirst({ where: { orgId: ctx.orgId, startDate: { lte: day(d) }, endDate: { gte: day(d) } } });
    const input: DraftInput = { fiscalYearId: fy?.id ?? "", journalCode: "", date: d, reference: `CP-${e.reference}`, label: `Contrepassation : ${e.label} (${reason})`, lines: [] };
    const issues = checkEntry({ date: d, reference: input.reference, lines: e.lines.map((l) => ({ account: l.account.number, debit: Number(l.creditCents), credit: Number(l.debitCents) })) }, fy ? { startDate: iso(fy.startDate), endDate: iso(fy.endDate), status: fy.status } : null);
    if (issues.some((x) => x.level === "ERROR")) throw new LedgerError("Contrepassation refusée : " + issues.map((x) => x.message).join(" "), issues);
    const last = await tx.journalEntry.aggregate({ where: { fiscalYearId: fy!.id }, _max: { seq: true } });
    const r = await tx.journalEntry.create({
      data: { orgId: ctx.orgId, fiscalYearId: fy!.id, journalId: e.journalId, seq: (last._max.seq ?? 0) + 1, date: day(d), reference: input.reference, label: input.label, status: "VALIDATED", origin: "REVERSAL", dedupKey: `rev:${id}`, reversalOfId: id, createdById: ctx.userId, validatedById: ctx.userId, validatedAt: new Date(),
        lines: { create: e.lines.map((l) => ({ lineNo: l.lineNo, accountId: l.accountId, label: l.label, debitCents: l.creditCents, creditCents: l.debitCents })) } },
    });
    await audit(tx, ctx, "ENTRY_REVERSED", "JournalEntry", id, { reversalId: r.id, reason });
    return r.id;
  });
}

// ---------- lectures : une seule source (écritures validées) pour journal, grand livre et balance ----------
export interface Filters { fiscalYearId?: string; from?: string; to?: string; journal?: string; account?: string; q?: string; status?: "DRAFT" | "VALIDATED" | "ALL" }

function where(ctx: Ctx, f: Filters): Prisma.JournalEntryWhereInput {
  return {
    orgId: ctx.orgId,
    ...(f.fiscalYearId && { fiscalYearId: f.fiscalYearId }),
    ...(f.status && f.status !== "ALL" && { status: f.status }),
    ...((f.from || f.to) && { date: { ...(f.from && { gte: day(f.from) }), ...(f.to && { lte: day(f.to) }) } }),
    ...(f.journal && { journal: { code: f.journal } }),
    ...(f.q && { OR: [{ reference: { contains: f.q } }, { label: { contains: f.q } }] }),
    ...(f.account && { lines: { some: { account: { number: { startsWith: f.account } } } } }),
  };
}

export async function listEntries(ctx: Ctx, f: Filters) {
  const rows = await prisma.journalEntry.findMany({ where: where(ctx, { status: "ALL", ...f }), orderBy: [{ date: "asc" }, { seq: "asc" }, { createdAt: "asc" }], include: { journal: true, lines: { include: { account: true }, orderBy: { lineNo: "asc" } }, reversedBy: { select: { id: true, seq: true } } } });
  return rows.map((e) => ({
    id: e.id, seq: e.seq, date: iso(e.date), reference: e.reference, label: e.label, status: e.status, origin: e.origin, journal: e.journal.code, reversedBy: e.reversedBy, reversalOfId: e.reversalOfId,
    lines: e.lines.map((l) => ({ account: l.account.number, accountLabel: l.account.label, label: l.label, debit: Number(l.debitCents), credit: Number(l.creditCents) })),
  }));
}
export type EntryRow = Awaited<ReturnType<typeof listEntries>>[number];
export const sumEntries = (rows: EntryRow[]) => rows.reduce((s, e) => { for (const l of e.lines) { s.debit += l.debit; s.credit += l.credit; } return s; }, { debit: 0, credit: 0 });

export async function generalLedger(ctx: Ctx, f: Filters) {
  const entries = await listEntries(ctx, { ...f, account: undefined, journal: undefined, q: undefined, status: "VALIDATED" });
  const acc = new Map<string, { number: string; label: string; lines: { entryId: string; date: string; reference: string; label: string; debit: number; credit: number; balance: number }[]; debit: number; credit: number }>();
  for (const e of entries) for (const l of e.lines) {
    if (f.account && !l.account.startsWith(f.account)) continue;
    const a = acc.get(l.account) ?? { number: l.account, label: l.accountLabel, lines: [], debit: 0, credit: 0 };
    a.debit += l.debit; a.credit += l.credit;
    a.lines.push({ entryId: e.id, date: e.date, reference: e.reference, label: l.label, debit: l.debit, credit: l.credit, balance: a.debit - a.credit });
    acc.set(l.account, a);
  }
  return [...acc.values()].sort((a, b) => a.number.localeCompare(b.number)).map((a) => ({ ...a, balance: a.debit - a.credit, sense: a.debit === a.credit ? "SOLDE" : a.debit > a.credit ? "DEBITEUR" : "CREDITEUR" as string }));
}

export async function trialBalance(ctx: Ctx, f: Filters) {
  const gl = await generalLedger(ctx, { ...f, account: undefined });
  const rows = gl.map((a) => ({ number: a.number, label: a.label, debit: a.debit, credit: a.credit, balDebit: Math.max(a.debit - a.credit, 0), balCredit: Math.max(a.credit - a.debit, 0) }));
  const t = rows.reduce((s, r) => ({ debit: s.debit + r.debit, credit: s.credit + r.credit, balDebit: s.balDebit + r.balDebit, balCredit: s.balCredit + r.balCredit }), { debit: 0, credit: 0, balDebit: 0, balCredit: 0 });
  return { rows, totals: t, movementsEqual: t.debit === t.credit, balancesEqual: t.balDebit === t.balCredit };
}
