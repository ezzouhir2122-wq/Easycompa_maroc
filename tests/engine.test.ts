import { describe, it, expect } from "vitest";
import { buildProposal, OPS } from "@/lib/engine/ops";
import { parseOperation } from "@/lib/engine/nlp";
import { checkEntry } from "@/lib/engine/validate";
import { referential } from "@/lib/referential";
import { vatSplit, parseMad } from "@/lib/money";

// Résultats attendus calculés À LA MAIN (centimes), indépendamment du moteur.
const run = (text: string, extra = {}) => { const { params } = parseOperation(text); return buildProposal({ ...params!, ...extra, date: "2026-03-10" }); };
const tab = (p: ReturnType<typeof buildProposal>) => p.lines.map((l) => [l.account, l.debit, l.credit]);

describe("calcul TVA exact", () => {
  it("HT -> TTC", () => expect(vatSplit(500000, "HT", 20)).toEqual({ ht: 500000, tva: 100000, ttc: 600000 }));
  it("TTC -> HT (7 200 TTC)", () => expect(vatSplit(720000, "TTC", 20)).toEqual({ ht: 600000, tva: 120000, ttc: 720000 }));
  it("arrondi : 100,01 TTC à 20 % = 83,34 HT + 16,67 TVA", () => expect(vatSplit(10001, "TTC", 20)).toEqual({ ht: 8334, tva: 1667, ttc: 10001 }));
  it("parse montants", () => { expect(parseMad("5 000,50")).toBe(500050); expect(() => parseMad("12,345")).toThrow(); });
});

describe("opérations (cas chiffrés)", () => {
  it("achat HT avec TVA récupérable (exemple du cahier des charges)", () => {
    const p = run("Achat de marchandises à crédit de 5 000 DH HT, TVA 20 %, facture F001.");
    expect(p.status).toBe("OK"); expect(p.reference).toBe("F001");
    expect(tab(p)).toEqual([["6111", 500000, 0], ["34552", 100000, 0], ["4411", 0, 600000]]);
    expect(p.assumptions.join()).toMatch(/supposée intégralement récupérable/);
  });
  it("vente avec TVA collectée", () => expect(tab(run("Vente de marchandises de 8 000 DH HT réglée par banque, TVA 20 %"))).toEqual([["5141", 960000, 0], ["7111", 0, 800000], ["4455", 0, 160000]]));
  it("achat d'immobilisation (ordinateur TTC par chèque)", () => expect(tab(run("Achat d'un ordinateur de 7 200 DH TTC par chèque, TVA 20 %"))).toEqual([["2355", 600000, 0], ["34551", 120000, 0], ["5141", 0, 720000]]));
  it("sans TVA : loyer 4 000 en espèces", () => expect(tab(run("Paiement du loyer de 4 000 DH en espèces, sans TVA"))).toEqual([["6131", 400000, 0], ["5161", 0, 400000]]));
  it("TVA non récupérable : le TTC va en charge", () => expect(tab(run("Achat de marchandises à crédit de 5 000 DH HT, TVA 20 %", { vatDeductible: false }))).toEqual([["6111", 600000, 0], ["4411", 0, 600000]]));
  it("paiement fournisseur", () => expect(tab(run("Règlement d'un fournisseur de 6 000 DH par virement bancaire"))).toEqual([["4411", 600000, 0], ["5141", 0, 600000]]));
  it("encaissement client en espèces", () => expect(tab(run("Encaissement d'un client de 1 500 DH en espèces"))).toEqual([["5161", 150000, 0], ["3421", 0, 150000]]));
  it("virement interne caisse vers banque", () => expect(tab(run("Versement de la caisse à la banque de 2 000 DH"))).toEqual([["5141", 200000, 0], ["5161", 0, 200000]]));
  it("avoir client", () => expect(tab(run("Avoir client de 1 200 DH HT, TVA 20 %"))).toEqual([["7119", 120000, 0], ["4455", 24000, 0], ["3421", 0, 144000]]));
  it("retour / avoir fournisseur", () => expect(tab(run("Retour fournisseur de 1 000 DH HT, TVA 20 %"))).toEqual([["4411", 120000, 0], ["6119", 0, 100000], ["34552", 0, 20000]]));
  it("emprunt et caution", () => {
    expect(tab(run("Emprunt bancaire de 100 000 DH reçu sur le compte bancaire"))).toEqual([["5141", 10000000, 0], ["1481", 0, 10000000]]);
    expect(tab(run("Versement d'une caution de location de 12 000 DH par banque"))).toEqual([["2486", 1200000, 0], ["5141", 0, 1200000]]);
  });
  it("salaires : net = brut - retenues fournies, aucun taux inventé", () => {
    const p = buildProposal({ kind: "salaires", gross: 1000000, socialWithholding: 67400, taxWithholding: 50000, date: "2026-01-31" });
    expect(tab(p)).toEqual([["6171", 1000000, 0], ["4441", 0, 67400], ["4452", 0, 50000], ["4432", 0, 882600]]);
  });
  it("TVA due / crédit de TVA", () => {
    expect(tab(buildProposal({ kind: "declaration_tva", vatCollected: 300000, vatRecoverableCharges: 100000, vatRecoverableAssets: 50000, date: "2026-02-01" }))).toEqual([["4455", 300000, 0], ["34552", 0, 100000], ["34551", 0, 50000], ["4456", 0, 150000]]);
    expect(tab(buildProposal({ kind: "declaration_tva", vatCollected: 100000, vatRecoverableCharges: 150000, vatRecoverableAssets: 0, date: "2026-02-01" }))).toEqual([["4455", 100000, 0], ["34552", 0, 150000], ["3456", 50000, 0]]);
  });
});

describe("informations manquantes : jamais d'hypothèse silencieuse", () => {
  it("« Achat d'un ordinateur de 6 000 DH » pose des questions ciblées", () => {
    const p = run("Achat d'un ordinateur de 6 000 DH");
    expect(p.status).toBe("NEEDS_INFO");
    expect(p.questions.map((q) => q.id)).toEqual(expect.arrayContaining(["vatRate", "settlement"]));
    expect(p.lines).toHaveLength(0);
  });
  it("taux de TVA absent => question (pas de 20 % par défaut)", () => expect(run("Vente de marchandises de 8 000 DH HT réglée par banque").questions.map((q) => q.id)).toContain("vatRate"));
  it("ancien taux 14 % (supprimé en 2026) => ignoré, question posée", () => expect(run("Vente de marchandises de 8 000 DH HT, TVA 14 %, réglée par banque").questions.map((q) => q.id)).toContain("vatRate"));
  it("taux 10 % reconnu", () => expect(run("Vente de marchandises de 8 000 DH HT, TVA 10 %, réglée par banque").questions.map((q) => q.id)).not.toContain("vatRate"));
  it("nature de charge inconnue", () => expect(buildProposal({ kind: "achat_charge", amount: 1000, vatRate: 0, settlement: "CAISSE" }).questions.map((q) => q.id)).toContain("chargeType"));
});

describe("contrôles d'écriture", () => {
  const fy = { startDate: "2026-01-01", endDate: "2026-12-31", status: "OPEN" };
  const ok = { date: "2026-03-10", reference: "F1", lines: [{ account: "6111", debit: 100, credit: 0 }, { account: "4411", debit: 0, credit: 100 }] };
  it("écriture valide", () => expect(checkEntry(ok, fy)).toEqual([]));
  it("déséquilibrée", () => expect(checkEntry({ ...ok, lines: [ok.lines[0], { account: "4411", debit: 0, credit: 90 }] }, fy).map((i) => i.code)).toContain("BALANCE"));
  it("compte inexistant", () => expect(checkEntry({ ...ok, lines: [{ account: "9999", debit: 100, credit: 0 }, ok.lines[1]] }, fy).map((i) => i.code)).toContain("ACCOUNT"));
  it("exercice clôturé", () => expect(checkEntry(ok, { ...fy, status: "CLOSED" }).map((i) => i.code)).toContain("FY_CLOSED"));
  it("date invalide / hors exercice / sans pièce", () => {
    expect(checkEntry({ ...ok, date: "2026-02-31" }, fy).map((i) => i.code)).toContain("DATE");
    expect(checkEntry({ ...ok, date: "2025-12-31" }, fy).map((i) => i.code)).toContain("FY_RANGE");
    expect(checkEntry({ ...ok, reference: " " }, fy).map((i) => i.code)).toContain("REF");
  });
  it("montants négatifs et ligne double sens refusés", () => {
    expect(checkEntry({ ...ok, lines: [{ account: "6111", debit: -5, credit: 0 }, ok.lines[1]] }, fy).map((i) => i.code)).toContain("AMOUNT");
    expect(checkEntry({ ...ok, lines: [{ account: "6111", debit: 5, credit: 5 }, ok.lines[1]] }, fy).map((i) => i.code)).toContain("SIDE");
  });
});

describe("référentiel", () => {
  it("tous les comptes utilisés par le catalogue existent et sont imputables", () => {
    for (const o of OPS) for (const a of o.accounts) { const r = referential.get(a); expect(r, `${o.kind}:${a}`).toBeDefined(); expect(r!.postable).toBe(true); }
  });
  it("comptes cités dans le cahier des charges : libellés tels que dans la source", () => {
    expect(referential.get("34552")!.label).toMatch(/TVA récupérable sur charges/);
    expect(referential.get("4417")!.label).toMatch(/non parvenues/);
    expect(referential.get("4421")!.label).toMatch(/avances et acomptes reçus/);
  });
});

import { generateExercise, grade, CHAPTERS } from "@/lib/exercises";
describe("exercices", () => {
  it("chaque exercice généré a une correction équilibrée (3 niveaux × chapitres × graines)", () => {
    for (const lvl of [1, 2, 3]) for (const ch of CHAPTERS) for (let s = 1; s <= 20; s++) {
      const g = generateExercise(lvl, ch, s * 7919); const p = buildProposal(g.params);
      expect(p.status, `${ch}/${lvl}/${s}`).toBe("OK");
      expect(p.lines.reduce((a, l) => a + l.debit, 0)).toBe(p.lines.reduce((a, l) => a + l.credit, 0));
    }
  });
  it("note sur 20 et explication des erreurs", () => {
    const params = { kind: "achat_marchandises", amount: 500000, amountType: "HT" as const, vatRate: 20, settlement: "CREDIT" as const, date: "2026-03-01", reference: "E1" };
    const perfect = grade(params, [{ account: "6111", debit: "5000", credit: "" }, { account: "34552", debit: "1000", credit: "" }, { account: "4411", debit: "", credit: "6000" }]);
    expect(perfect.score).toBe(20);
    const bad = grade(params, [{ account: "6111", debit: "6000", credit: "" }, { account: "4411", debit: "6000", credit: "" }]);
    expect(bad.lines.map((l) => l.ok)).toEqual([false, false, false]);
    expect(bad.lines[0].message).toMatch(/mauvais montant/); expect(bad.lines[1].message).toMatch(/manquant/); expect(bad.lines[2].message).toMatch(/mauvais sens/);
    expect(bad.score).toBeLessThan(5);
  });
});

describe("cession d'immobilisation (calcul manuel)", () => {
  // Ordinateur : origine 10 000, amortissements 6 000 => VNA 4 000 ; prix 5 000 HT + TVA 20 % = 6 000 TTC par banque.
  const base = { kind: "cession_immobilisation", assetType: "informatique", amount: 500000, amountType: "HT" as const, vatRate: 20, originalValue: 1000000, accumulatedDepreciation: 600000, settlement: "BANQUE" as const, date: "2026-03-10" };
  it("écriture équilibrée avec VNA et TVA collectée", () => {
    const p = buildProposal(base);
    expect(p.status).toBe("OK");
    expect(tab(p)).toEqual([["5141", 600000, 0], ["2835", 600000, 0], ["6513", 400000, 0], ["2355", 0, 1000000], ["7513", 0, 500000], ["4455", 0, 100000]]);
  });
  it("amortissements > origine : bloqué", () => expect(buildProposal({ ...base, accumulatedDepreciation: 1100000 }).status).toBe("BLOCKED"));
  it("information manquante : question", () => expect(buildProposal({ ...base, originalValue: undefined }).status).toBe("NEEDS_INFO"));
});
