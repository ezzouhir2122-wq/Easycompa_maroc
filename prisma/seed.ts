// Données de démonstration FICTIVES : Société Démo Maroc SARL. Aucune donnée réelle.
import { prisma } from "../lib/db";
import { referential, REF_SOURCE, PDF_SOURCE, CLASS_TITLES } from "../lib/referential";
import { FICHES, GENERIC } from "../lib/fiches";
import { OPS, buildProposal, Params } from "../lib/engine/ops";
import { hashPassword } from "../lib/auth";
import { createDraft, validateEntry, Ctx } from "../lib/ledger";

const DEMO_PASSWORD = "Demo2026!";

async function main() {
  await prisma.auditLog.deleteMany(); await prisma.exercise.deleteMany(); await prisma.journalEntry.deleteMany();
  await prisma.account.deleteMany(); await prisma.accountSource.deleteMany(); await prisma.accountingRule.deleteMany(); await prisma.taxRule.deleteMany();
  await prisma.membership.deleteMany(); await prisma.user.deleteMany(); await prisma.organization.deleteMany();

  const src = await prisma.accountSource.create({ data: { name: REF_SOURCE, kind: "PLAN_COMPTABLE", trust: "COPIE_WEB_NON_OFFICIELLE", version: "web-2026-12", url: "https://mkonsulting.ma/pdf/Plan%20Comptable%20marocain.pdf" } });
  await prisma.accountSource.create({ data: { name: PDF_SOURCE, kind: "PLAN_COMPTABLE", trust: "OFFICIEL", version: "pdf-2023", url: null } });
  await prisma.account.createMany({ data: referential.all().map((a) => {
    const f = FICHES[a.number]; const g = GENERIC[a.classNo];
    return { number: a.number, label: a.label, classNo: a.classNo, parentNumber: a.parentNumber, nature: a.nature, normalBalance: a.normalBalance, postable: a.postable, sourceId: src.id, sourcePage: a.page,
      verification: a.pdfPage ? `NUMERO_CONFIRME_PDF:p${a.pdfPage}` : "WEB_SEULEMENT", debitFunction: f?.debit ?? g?.debit, creditFunction: f?.credit ?? g?.credit,
      examples: f ? JSON.stringify(f.examples) : null, related: f ? JSON.stringify(f.related) : null, fichStatus: f ? "REDIGEE_A_VALIDER" : "GENERIQUE" };
  }) });
  await prisma.accountingRule.createMany({ data: OPS.map((o) => ({ kind: o.kind, family: o.family, title: o.title, description: o.description, accounts: JSON.stringify(o.accounts) })) });
  await prisma.taxRule.createMany({ data: [20, 10, 0].map((r) => ({ code: `TVA_${r}`, label: r ? `TVA ${r} %` : "Sans TVA / exonéré", ratePercent: r, verified: false, legalRef: "CGI — réforme LF 2024 achevée au 01/01/2026 : taux 20 % et 10 % (7 % et 14 % supprimés)", note: "Taux proposé comme choix ; jamais appliqué sans choix explicite." })) });

  const org = await prisma.organization.create({ data: { name: "Société Démo Maroc SARL", currency: "MAD", isDemo: true, settings: JSON.stringify({ filiere: "GEOGRH202", efp: "EFP ISGI Marrakech", annee: "2026/2027", note: "Données fictives" }) } });
  const users: Record<string, string> = {};
  for (const [email, name, role] of [["admin@demo.ma", "Admin Démo", "ADMIN"], ["comptable@demo.ma", "Comptable Démo", "ACCOUNTANT"], ["formateur@demo.ma", "Formateur Démo", "TRAINER"], ["etudiant@demo.ma", "Stagiaire Démo", "STUDENT"]]) {
    const u = await prisma.user.create({ data: { email, name, passwordHash: hashPassword(DEMO_PASSWORD) } });
    await prisma.membership.create({ data: { userId: u.id, orgId: org.id, role } }); users[role] = u.id;
  }
  for (const [code, label] of [["ACH", "Journal des achats"], ["VTE", "Journal des ventes"], ["BQ", "Journal de banque"], ["CAI", "Journal de caisse"], ["OD", "Opérations diverses"]]) await prisma.journal.create({ data: { orgId: org.id, code, label } });
  const fy = await prisma.fiscalYear.create({ data: { orgId: org.id, label: "2026", startDate: new Date("2026-01-01"), endDate: new Date("2026-12-31") } });
  await prisma.fiscalYear.create({ data: { orgId: org.id, label: "2025", startDate: new Date("2025-01-01"), endDate: new Date("2025-12-31"), status: "CLOSED" } });

  const ctx: Ctx = { userId: users.ACCOUNTANT, orgId: org.id, role: "ACCOUNTANT" };
  const V = { vatRate: 20 };
  const ops: Params[] = [
    { kind: "apport_capital", amount: 50000000, settlement: "BANQUE", date: "2026-01-02", reference: "AC-001" },
    { kind: "emprunt_recu", amount: 10000000, date: "2026-01-05", reference: "EMP-01" },
    { kind: "caution_versee", amount: 1200000, settlement: "BANQUE", date: "2026-01-06", reference: "CAUT-01" },
    { kind: "achat_immobilisation", assetType: "informatique", amount: 720000, amountType: "TTC", ...V, settlement: "BANQUE", date: "2026-01-08", reference: "FA-101" },
    { kind: "achat_immobilisation", assetType: "mobilier", amount: 1500000, amountType: "HT", ...V, settlement: "CREDIT", date: "2026-01-10", reference: "FA-102" },
    { kind: "achat_marchandises", amount: 5000000, amountType: "HT", ...V, settlement: "CREDIT", date: "2026-01-12", reference: "F001" },
    { kind: "achat_marchandises", amount: 3200000, amountType: "HT", ...V, settlement: "CREDIT", date: "2026-01-20", reference: "F002" },
    { kind: "vente_marchandises", amount: 8000000, amountType: "HT", ...V, settlement: "CREDIT", date: "2026-01-25", reference: "V001" },
    { kind: "vente_marchandises", amount: 2500000, amountType: "HT", ...V, settlement: "BANQUE", date: "2026-01-28", reference: "V002" },
    { kind: "achat_charge", chargeType: "loyer", amount: 400000, vatRate: 0, settlement: "CAISSE", date: "2026-01-31", reference: "LOY-01" },
    { kind: "achat_charge", chargeType: "electricite_eau", amount: 180000, amountType: "TTC", vatRate: 20, settlement: "BANQUE", date: "2026-02-02", reference: "EL-01" },
    { kind: "achat_fournitures_bureau", amount: 120000, amountType: "HT", ...V, settlement: "CREDIT", date: "2026-02-03", reference: "F003" },
    { kind: "paiement_fournisseur", amount: 6000000, settlement: "BANQUE", date: "2026-02-05", reference: "VIR-01" },
    { kind: "encaissement_client", amount: 4800000, settlement: "BANQUE", date: "2026-02-10", reference: "ENC-01" },
    { kind: "vente_marchandises", amount: 1200000, amountType: "HT", ...V, settlement: "CAISSE", date: "2026-02-12", reference: "V003" },
    { kind: "virement_caisse_banque", amount: 1000000, date: "2026-02-15", reference: "DEP-01" },
    { kind: "virement_banque_caisse", amount: 300000, date: "2026-02-16", reference: "RET-01" },
    { kind: "achat_marchandises", amount: 2000000, amountType: "HT", ...V, settlement: "BANQUE", date: "2026-02-18", reference: "F004" },
    { kind: "remise_obtenue", amount: 200000, amountType: "HT", ...V, date: "2026-02-20", reference: "AV-F001" },
    { kind: "avoir_client", amount: 500000, amountType: "HT", ...V, date: "2026-02-22", reference: "AV-V001" },
    { kind: "achat_charge", chargeType: "assurance", amount: 300000, vatRate: 0, settlement: "BANQUE", date: "2026-02-25", reference: "ASS-01" },
    { kind: "achat_charge", chargeType: "telephone", amount: 60000, amountType: "HT", ...V, settlement: "CREDIT", date: "2026-02-26", reference: "TEL-01" },
    { kind: "achat_charge", chargeType: "publicite", amount: 250000, amountType: "HT", ...V, settlement: "CREDIT", date: "2026-02-27", reference: "PUB-01" },
    { kind: "salaires", gross: 1000000, socialWithholding: 100000, taxWithholding: 50000, date: "2026-02-28", reference: "PAIE-02" },
    { kind: "paiement_salaires", amount: 850000, settlement: "BANQUE", date: "2026-03-01", reference: "PAIE-02-P" },
    { kind: "charges_sociales_patronales", amount: 200000, date: "2026-02-28", reference: "CNSS-02" },
    { kind: "avance_personnel", amount: 200000, settlement: "CAISSE", date: "2026-03-02", reference: "AV-PERS-01" },
    { kind: "interets_emprunt", amount: 50000, date: "2026-03-05", reference: "INT-03" },
    { kind: "remboursement_emprunt", amount: 800000, date: "2026-03-05", reference: "REMB-03" },
    { kind: "declaration_tva", vatCollected: 2500000, vatRecoverableCharges: 1500000, vatRecoverableAssets: 450000, date: "2026-03-15", reference: "TVA-02" },
    { kind: "paiement_tva", amount: 550000, date: "2026-03-20", reference: "TVA-02-P" },
    { kind: "amortissement", assetType: "informatique", amount: 120000, date: "2026-03-31", reference: "AMORT-03" },
    { kind: "prestation_services", amount: 3000000, amountType: "HT", ...V, settlement: "CREDIT", date: "2026-03-25", reference: "V004" },
    { kind: "encaissement_client", amount: 3600000, settlement: "BANQUE", date: "2026-03-28", reference: "ENC-02" },
  ];
  let n = 0;
  for (const p of ops) {
    const r = buildProposal({ ...p, label: `[DÉMO fictive] ${p.kind}` });
    if (r.status !== "OK") throw new Error(`Démo ${p.reference} : ${r.status} ${JSON.stringify(r.errors.concat(r.questions.map((q) => q.id)))}`);
    const id = await createDraft(ctx, { fiscalYearId: fy.id, journalCode: r.journal, date: r.date, reference: r.reference, label: r.label, lines: r.lines, origin: "DEMO", kind: r.kind });
    await validateEntry(ctx, id); n++;
  }
  // 2 brouillons pour la démonstration du circuit de validation
  for (const p of [{ kind: "achat_marchandises", amount: 1000000, amountType: "HT" as const, vatRate: 20, settlement: "CREDIT" as const, date: "2026-04-02", reference: "F005" }, { kind: "achat_fournitures_bureau", amount: 45000, amountType: "HT" as const, vatRate: 20, settlement: "CAISSE" as const, date: "2026-04-03", reference: "F006" }]) {
    const r = buildProposal({ ...p, label: "[DÉMO fictive] brouillon" });
    await createDraft(ctx, { fiscalYearId: fy.id, journalCode: r.journal, date: r.date, reference: r.reference, label: r.label, lines: r.lines, origin: "DEMO", kind: r.kind });
  }
  console.log(`Seed OK : ${referential.all().length} comptes, ${n} écritures validées + 2 brouillons. Mot de passe démo : ${DEMO_PASSWORD} (comptes @demo.ma). Classes : ${Object.keys(CLASS_TITLES).length}`);
}
main().then(() => prisma.$disconnect()).catch((e) => { console.error(e); process.exit(1); });
