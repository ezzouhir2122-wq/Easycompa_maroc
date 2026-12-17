import { describe, it, expect, beforeAll } from "vitest";
import { prisma } from "@/lib/db";
import { referential } from "@/lib/referential";
import { createDraft, validateEntry, reverseEntry, updateDraft, listEntries, generalLedger, trialBalance, sumEntries, Ctx, LedgerError } from "@/lib/ledger";
import { buildProposal } from "@/lib/engine/ops";

let A: Ctx, B: Ctx, STU: Ctx, fyA: string, fyClosed: string, fyB: string;
const draft = (ctx: Ctx, fy: string, p: Parameters<typeof buildProposal>[0]) => { const r = buildProposal({ date: "2026-03-10", ...p }); return createDraft(ctx, { fiscalYearId: fy, journalCode: r.journal, date: r.date, reference: r.reference, label: r.label, lines: r.lines }); };
const achat = { kind: "achat_marchandises", amount: 500000, amountType: "HT" as const, vatRate: 20, settlement: "CREDIT" as const, reference: "F001" };

beforeAll(async () => {
  const src = await prisma.accountSource.create({ data: { name: "test", kind: "PLAN_COMPTABLE", trust: "COPIE_WEB_NON_OFFICIELLE" } });
  await prisma.account.createMany({ data: referential.all().map((a) => ({ number: a.number, label: a.label, classNo: a.classNo, parentNumber: a.parentNumber, nature: a.nature, normalBalance: a.normalBalance, postable: a.postable, sourceId: src.id, verification: "NON_VERIFIE" })) });
  const mk = async (name: string) => {
    const org = await prisma.organization.create({ data: { name } });
    const u = await prisma.user.create({ data: { email: name + "@t.ma", name, passwordHash: "x" } });
    for (const c of ["ACH", "VTE", "BQ", "CAI", "OD"]) await prisma.journal.create({ data: { orgId: org.id, code: c, label: c } });
    const fy = await prisma.fiscalYear.create({ data: { orgId: org.id, label: "2026", startDate: new Date("2026-01-01"), endDate: new Date("2026-12-31") } });
    return { ctx: { userId: u.id, orgId: org.id, role: "ACCOUNTANT" } as Ctx, fy: fy.id };
  };
  const a = await mk("A"), b = await mk("B");
  A = a.ctx; fyA = a.fy; B = b.ctx; fyB = b.fy;
  STU = { ...A, role: "STUDENT" };
  fyClosed = (await prisma.fiscalYear.create({ data: { orgId: A.orgId, label: "2025", startDate: new Date("2025-01-01"), endDate: new Date("2025-12-31"), status: "CLOSED" } })).id;
});

describe("cycle opération → journal → grand livre → balance", () => {
  it("valide, numérote, et refuse le doublon", async () => {
    const id = await draft(A, fyA, achat);
    await validateEntry(A, id);
    expect((await prisma.journalEntry.findUnique({ where: { id } }))!.seq).toBe(1);
    const dup = await draft(A, fyA, achat);
    await expect(validateEntry(A, dup)).rejects.toThrow(/Doublon/);
    await validateEntry(A, dup, { allowDuplicate: true });
  });
  it("vente + encaissement, puis concordance journal = grand livre = balance", async () => {
    await validateEntry(A, await draft(A, fyA, { kind: "vente_marchandises", amount: 800000, amountType: "HT", vatRate: 20, settlement: "CREDIT", reference: "V001", date: "2026-03-12" }));
    await validateEntry(A, await draft(A, fyA, { kind: "encaissement_client", amount: 960000, settlement: "BANQUE", reference: "R001", date: "2026-03-20" }));
    const j = sumEntries(await listEntries(A, { fiscalYearId: fyA, status: "VALIDATED" }));
    const gl = await generalLedger(A, { fiscalYearId: fyA });
    const tb = await trialBalance(A, { fiscalYearId: fyA });
    expect(j.debit).toBe(j.credit);
    expect(gl.reduce((s, a) => s + a.debit, 0)).toBe(j.debit);
    expect(tb.totals.debit).toBe(j.debit); expect(tb.totals.credit).toBe(j.credit);
    expect(tb.movementsEqual && tb.balancesEqual).toBe(true);
    const b = Object.fromEntries(tb.rows.map((r) => [r.number, r]));
    expect(b["3421"].balDebit).toBe(0); // client soldé : 960 000 facturés - 960 000 encaissés
    expect(b["5141"].balDebit).toBe(960000);
    expect(b["4411"].balCredit).toBe(1200000); // 2 achats de 6 000,00 (dont un doublon autorisé)
  });
  it("les brouillons n'alimentent ni grand livre ni balance", async () => {
    const before = (await trialBalance(A, { fiscalYearId: fyA })).totals.debit;
    await draft(A, fyA, { ...achat, reference: "F777", date: "2026-04-01" });
    expect((await trialBalance(A, { fiscalYearId: fyA })).totals.debit).toBe(before);
  });
});

describe("intégrité", () => {
  it("écriture déséquilibrée refusée à la validation", async () => {
    const id = await createDraft(A, { fiscalYearId: fyA, journalCode: "OD", date: "2026-05-01", reference: "X1", label: "x", lines: [{ account: "6111", debit: 100, credit: 0 }, { account: "4411", debit: 0, credit: 90 }] });
    await expect(validateEntry(A, id)).rejects.toThrow(/déséquilibrée/);
  });
  it("compte inexistant refusé", async () => {
    await expect(createDraft(A, { fiscalYearId: fyA, journalCode: "OD", date: "2026-05-01", reference: "X2", label: "x", lines: [{ account: "9999", debit: 100, credit: 0 }, { account: "4411", debit: 0, credit: 100 }] })).rejects.toThrow(/absent/);
  });
  it("exercice clôturé refusé", async () => {
    const id = await draft(A, fyClosed, { ...achat, date: "2025-06-01", reference: "OLD" });
    await expect(validateEntry(A, id)).rejects.toThrow(/clôturé/);
  });
  it("écriture validée : ni modification ni suppression, correction par contrepassation traçable", async () => {
    const id = await draft(A, fyA, { ...achat, reference: "F900", date: "2026-06-01" });
    await validateEntry(A, id);
    await expect(updateDraft(A, id, { fiscalYearId: fyA, journalCode: "ACH", date: "2026-06-01", reference: "F900", label: "x", lines: [] })).rejects.toThrow(/contrepassation/);
    const before = (await trialBalance(A, { fiscalYearId: fyA })).totals;
    const rid = await reverseEntry(A, id, "erreur de saisie");
    await expect(reverseEntry(A, id, "bis")).rejects.toThrow(/déjà/);
    const rev = await prisma.journalEntry.findUnique({ where: { id: rid }, include: { lines: true } });
    expect(rev!.reversalOfId).toBe(id);
    const tb = await trialBalance(A, { fiscalYearId: fyA });
    expect(tb.totals.debit - before.debit).toBe(600000 * 1); // le doublon de l'ordre a ajouté 600 000 de mouvements
    expect(tb.rows.find((r) => r.number === "6111")!.balDebit).toBe(1000000); // 2 × 5 000 restants, F900 annulée
    expect(await prisma.auditLog.count({ where: { action: "ENTRY_REVERSED", orgId: A.orgId } })).toBe(1);
  });
  it("un étudiant ne valide pas", async () => {
    await expect(validateEntry(STU, await draft(A, fyA, { ...achat, reference: "S1", date: "2026-07-01" }))).rejects.toBeInstanceOf(LedgerError);
  });
});

describe("isolation entre entreprises", () => {
  it("B ne voit ni ne touche les données de A", async () => {
    expect(await listEntries(B, { fiscalYearId: fyB })).toHaveLength(0);
    expect((await trialBalance(B, {})).rows).toHaveLength(0);
    const idA = (await listEntries(A, { fiscalYearId: fyA }))[0].id;
    await expect(validateEntry(B, idA)).rejects.toThrow(/introuvable/);
    await expect(reverseEntry(B, idA, "x")).rejects.toThrow(/introuvable/);
    await expect(createDraft(B, { fiscalYearId: fyA, journalCode: "OD", date: "2026-05-01", reference: "Z", label: "z", lines: [] })).rejects.toThrow(/Exercice introuvable/);
  });
});
