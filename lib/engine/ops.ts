// Moteur comptable DÉTERMINISTE : catalogue d'opérations -> écriture proposée. Aucune IA ici.
import { Cents, fmt, vatSplit } from "../money";
import { Referential, referential } from "../referential";

export type Settle = "CREDIT" | "BANQUE" | "CAISSE" | "EFFET";
export interface Params {
  kind: string; date?: string; reference?: string; label?: string;
  amount?: Cents; amountType?: "HT" | "TTC"; vatRate?: number; vatDeductible?: boolean;
  settlement?: Settle; assetType?: string; chargeType?: string;
  gross?: Cents; socialWithholding?: Cents; taxWithholding?: Cents;
  vatCollected?: Cents; vatRecoverableCharges?: Cents; vatRecoverableAssets?: Cents;
  originalValue?: Cents; accumulatedDepreciation?: Cents;
}
export interface Question { id: string; text: string; type: "choice" | "amount" | "text" | "date"; choices?: { value: string; label: string }[]; why: string }
export interface PLine { account: string; label: string; debit: Cents; credit: Cents; why: string }
export interface Proposal {
  status: "OK" | "NEEDS_INFO" | "BLOCKED";
  kind: string; title: string; journal: string; date: string; reference: string; label: string;
  lines: PLine[]; calc?: { ht: Cents; tva: Cents; ttc: Cents; ratePct: number };
  reasoning: string[]; assumptions: string[]; warnings: string[]; review: string[]; questions: Question[]; errors: string[];
}
export interface FieldSpec { name: keyof Params; label: string; type: "amount" | "choice" | "percent" | "text"; choices?: { value: string; label: string }[] }
export interface OpDef { kind: string; family: string; title: string; description: string; accounts: string[]; fields: FieldSpec[]; build: (p: Params) => Partial<Proposal> & { lines?: PLine[] } }

// Taux affichés comme CHOIX seulement : jamais appliqués sans que l'utilisateur ou le texte les fournisse.
// Réforme LF 2024 achevée au 1er janvier 2026 : deux taux seulement, 20 % (normal) et 10 % (réduit) ; 7 % et 14 % supprimés.
export const VAT_RATE_CHOICES = [20, 10, 0];
const rateChoices = VAT_RATE_CHOICES.map((r) => ({ value: String(r), label: r === 0 ? "0 % — sans TVA / exonéré (à justifier)" : `${r} %` }));
const Q = {
  amount: { id: "amount", type: "amount", text: "Quel est le montant de l'opération (en DH) ?", why: "Le montant est indispensable au calcul." } as Question,
  amountType: { id: "amountType", type: "choice", text: "Ce montant est-il Hors Taxes (HT) ou Toutes Taxes Comprises (TTC) ?", choices: [{ value: "HT", label: "HT" }, { value: "TTC", label: "TTC" }], why: "La base de calcul de la TVA en dépend." } as Question,
  vatRate: { id: "vatRate", type: "choice", text: "Quel taux de TVA s'applique à cette opération ?", choices: rateChoices, why: "Le taux dépend de la nature de l'opération et de la date : il doit être vérifié dans le CGI, il n'est jamais supposé." } as Question,
  settlement: (opts: Settle[]): Question => ({ id: "settlement", type: "choice", text: "Comment l'opération est-elle réglée ?", choices: opts.map((o) => ({ value: o, label: { CREDIT: "À crédit (dette / créance en compte)", BANQUE: "Banque (chèque, virement, carte)", CAISSE: "Espèces (caisse)", EFFET: "Effet de commerce" }[o] })), why: "Le mode de règlement détermine le compte de contrepartie." }),
  deductible: { id: "vatDeductible", type: "choice", text: "La TVA est-elle récupérable (conditions de déductibilité remplies) ?", choices: [{ value: "true", label: "Oui, intégralement" }, { value: "false", label: "Non (la TVA fait partie du coût)" }], why: "Une TVA non récupérable s'ajoute au coût de l'achat." } as Question,
};

const money = (c: Cents) => fmt(c, true);
const L = (account: string, debit: Cents, credit: Cents, why: string, label = ""): PLine => ({ account, label, debit, credit, why });

const PURCHASE_SETTLE: Record<Settle, string> = { CREDIT: "4411", BANQUE: "5141", CAISSE: "5161", EFFET: "4415" };
const IMMO_SETTLE: Record<Settle, string> = { CREDIT: "4481", BANQUE: "5141", CAISSE: "5161", EFFET: "4415" };
const SALE_SETTLE: Record<Settle, string> = { CREDIT: "3421", BANQUE: "5141", CAISSE: "5161", EFFET: "3425" };
const settleWhy = (s: Settle, side: "achat" | "vente") =>
  side === "achat"
    ? { CREDIT: "Achat à crédit : on doit de l'argent au fournisseur (dette), compte crédité.", BANQUE: "Payé par banque : la trésorerie bancaire diminue, compte crédité.", CAISSE: "Payé en espèces : la caisse diminue, compte crédité.", EFFET: "Payé par effet : dette représentée par un effet à payer, compte crédité." }[s]
    : { CREDIT: "Vente à crédit : le client nous doit de l'argent (créance), compte débité.", BANQUE: "Encaissé par banque : la trésorerie bancaire augmente, compte débité.", CAISSE: "Encaissé en espèces : la caisse augmente, compte débité.", EFFET: "Encaissement par effet : créance représentée par un effet à recevoir, compte débité." }[s];

export const ASSET_TYPES: { value: string; label: string; account: string; amort: string }[] = [
  { value: "informatique", label: "Matériel informatique", account: "2355", amort: "2835" },
  { value: "mobilier", label: "Mobilier de bureau", account: "2351", amort: "2835" },
  { value: "materiel_bureau", label: "Matériel de bureau", account: "2352", amort: "2835" },
  { value: "transport", label: "Matériel de transport", account: "2340", amort: "2834" },
  { value: "outillage", label: "Matériel et outillage", account: "2332", amort: "2833" },
  { value: "construction", label: "Bâtiments (constructions)", account: "2321", amort: "2832" },
];
export const CHARGE_TYPES: { value: string; label: string; account: string }[] = [
  { value: "loyer", label: "Loyer et charges locatives", account: "6131" },
  { value: "electricite_eau", label: "Eau, électricité (fournitures non stockables)", account: "61251" },
  { value: "assurance", label: "Primes d'assurances", account: "6134" },
  { value: "entretien", label: "Entretien et réparations", account: "6133" },
  { value: "honoraires", label: "Rémunérations d'intermédiaires et honoraires", account: "6136" },
  { value: "publicite", label: "Publicité, publications et relations publiques", account: "6144" },
  { value: "transport", label: "Transports", account: "6142" },
  { value: "telephone", label: "Frais de téléphone", account: "61455" },
  { value: "banque", label: "Services bancaires", account: "6147" },
];
const choiceOf = (a: { value: string; label: string }[]) => a.map(({ value, label }) => ({ value, label }));

// ---- constructeurs génériques ----
type Common = { debitAccount: (p: Params) => { account: string; label: string } | Question; vatAccount: string; settleMap: Record<Settle, string>; settles: Settle[]; what: string };

function purchase(c: Common) {
  return (p: Params) => {
    const questions: Question[] = [];
    const d = c.debitAccount(p);
    if ("id" in d) questions.push(d);
    if (p.amount == null) questions.push(Q.amount);
    if (p.vatRate == null) questions.push(Q.vatRate);
    else if (p.vatRate > 0 && p.amountType == null) questions.push(Q.amountType);
    if (!p.settlement) questions.push(c.settles.length ? Q.settlement(c.settles) : Q.settlement(["CREDIT"]));
    if (questions.length) return { questions };
    const dd = d as { account: string; label: string };
    const rate = p.vatRate!;
    const s = vatSplit(p.amount!, rate === 0 ? "HT" : p.amountType!, rate);
    const assumptions: string[] = [];
    let deductible = p.vatDeductible;
    if (rate > 0 && deductible == null) { deductible = true; assumptions.push("Hypothèse : la TVA est supposée intégralement récupérable. À confirmer (bouton « Modifier »)."); }
    const lines: PLine[] = [];
    const reasoning = [`Nature économique : ${c.what}.`];
    if (rate === 0) {
      lines.push(L(dd.account, s.ht, 0, `Charge/actif de ${money(s.ht)} (sans TVA, aucune TVA calculée).`));
      reasoning.push("Sans TVA : montant HT = TTC. L'exonération ou l'absence de TVA doit être justifiée par un texte (non vérifié ici).");
    } else if (deductible) {
      lines.push(L(dd.account, s.ht, 0, `Enregistre le coût hors taxes de ${money(s.ht)}.`));
      lines.push(L(c.vatAccount, s.tva, 0, `La TVA de ${money(s.tva)} est une créance sur l'État (récupérable) : compte débité.`));
      reasoning.push(`TVA = ${rate} % × HT = ${money(s.tva)} ; TTC = ${money(s.ttc)}.`);
    } else {
      lines.push(L(dd.account, s.ttc, 0, `TVA non récupérable : le coût est le TTC, soit ${money(s.ttc)}.`));
      reasoning.push(`TVA non récupérable (${money(s.tva)}) : elle s'ajoute au coût.`);
    }
    lines.push(L(c.settleMap[p.settlement!], 0, s.ttc, settleWhy(p.settlement!, "achat")));
    return { lines, calc: { ...s, ratePct: rate }, assumptions, reasoning, journal: p.settlement === "BANQUE" ? "BQ" : p.settlement === "CAISSE" ? "CAI" : "ACH" };
  };
}

function sale(account: (p: Params) => string, what: string) {
  return (p: Params) => {
    const questions: Question[] = [];
    if (p.amount == null) questions.push(Q.amount);
    if (p.vatRate == null) questions.push(Q.vatRate);
    else if (p.vatRate > 0 && p.amountType == null) questions.push(Q.amountType);
    if (!p.settlement) questions.push(Q.settlement(["CREDIT", "BANQUE", "CAISSE", "EFFET"]));
    if (questions.length) return { questions };
    const rate = p.vatRate!;
    const s = vatSplit(p.amount!, rate === 0 ? "HT" : p.amountType!, rate);
    const lines = [L(SALE_SETTLE[p.settlement!], s.ttc, 0, settleWhy(p.settlement!, "vente")), L(account(p), 0, s.ht, `Produit de ${money(s.ht)} HT : compte de produits crédité.`)];
    if (s.tva > 0) lines.push(L("4455", 0, s.tva, `TVA collectée de ${money(s.tva)} : dette envers l'État, compte crédité.`));
    return { lines, calc: { ...s, ratePct: rate }, reasoning: [`Nature économique : ${what}.`, `TVA collectée = ${rate} % × HT = ${money(s.tva)} ; TTC = ${money(s.ttc)}.`], journal: p.settlement === "BANQUE" ? "BQ" : p.settlement === "CAISSE" ? "CAI" : "VTE" };
  };
}

/** Avoir / remise : inverse d'une vente ou d'un achat, sur le compte de rabais. */
function credit(note: "fournisseur" | "client") {
  return (p: Params) => {
    const questions: Question[] = [];
    if (p.amount == null) questions.push(Q.amount);
    if (p.vatRate == null) questions.push(Q.vatRate);
    else if (p.vatRate > 0 && p.amountType == null) questions.push(Q.amountType);
    if (questions.length) return { questions };
    const rate = p.vatRate!;
    const s = vatSplit(p.amount!, rate === 0 ? "HT" : p.amountType!, rate);
    if (note === "fournisseur") {
      const lines = [L("4411", s.ttc, 0, "La dette envers le fournisseur diminue : compte débité."), L("6119", 0, s.ht, "Rabais/retour obtenu : il réduit les achats (compte crédité).")];
      if (s.tva > 0) lines.push(L("34552", 0, s.tva, "La TVA récupérable est réduite d'autant : compte crédité."));
      return { lines, calc: { ...s, ratePct: rate }, reasoning: ["Avoir reçu du fournisseur : on annule en partie l'achat et sa TVA."], review: ["Le traitement des retours de marchandises (compte 6119 vs compte de retours dédié) est à confirmer dans le PDF officiel."], journal: "ACH" };
    }
    const lines = [L("7119", s.ht, 0, "Rabais/avoir accordé : il réduit les ventes (compte débité)."), L("3421", 0, s.ttc, "La créance sur le client diminue : compte crédité.")];
    if (s.tva > 0) lines.splice(1, 0, L("4455", s.tva, 0, "La TVA collectée est réduite d'autant : compte débité."));
    return { lines, calc: { ...s, ratePct: rate }, reasoning: ["Avoir émis au client : on annule en partie la vente et sa TVA."], journal: "VTE" };
  };
}

function transfer(from: string, to: string, what: string, journal: string) {
  return (p: Params) => (p.amount == null ? { questions: [Q.amount] } : { lines: [L(to, p.amount, 0, "Le compte qui reçoit l'argent augmente : débité."), L(from, 0, p.amount, "Le compte qui donne l'argent diminue : crédité.")], reasoning: [what], journal });
}

function simple(debit: string, creditAcc: string | ((p: Params) => string), dWhy: string, cWhy: string, what: string, journal: string, settles?: Settle[], review?: string[]) {
  return (p: Params) => {
    const questions: Question[] = [];
    if (p.amount == null) questions.push(Q.amount);
    if (settles && !p.settlement) questions.push(Q.settlement(settles));
    if (questions.length) return { questions };
    const cAcc = typeof creditAcc === "function" ? creditAcc(p) : creditAcc;
    return { lines: [L(debit, p.amount!, 0, dWhy), L(cAcc, 0, p.amount!, cWhy)], reasoning: [what], review, journal: p.settlement === "CAISSE" ? "CAI" : journal };
  };
}
const treso = (p: Params) => (p.settlement === "CAISSE" ? "5161" : "5141");

const assetQ: Question = { id: "assetType", type: "choice", text: "Quelle est la nature de l'immobilisation ?", choices: choiceOf(ASSET_TYPES), why: "Elle détermine le compte d'immobilisation (classe 2)." };
const chargeQ: Question = { id: "chargeType", type: "choice", text: "Quelle est la nature de la charge ?", choices: choiceOf(CHARGE_TYPES), why: "Elle détermine le compte de charges (classe 6)." };
const amountField: FieldSpec = { name: "amount", label: "Montant (DH)", type: "amount" };
const typeField: FieldSpec = { name: "amountType", label: "Montant HT ou TTC", type: "choice", choices: [{ value: "HT", label: "HT" }, { value: "TTC", label: "TTC" }] };
const vatField: FieldSpec = { name: "vatRate", label: "Taux de TVA", type: "choice", choices: rateChoices };
const settleField = (o: Settle[]): FieldSpec => ({ name: "settlement", label: "Règlement", type: "choice", choices: Q.settlement(o).choices });
const ALL: Settle[] = ["CREDIT", "BANQUE", "CAISSE", "EFFET"];
const PAY: Settle[] = ["BANQUE", "CAISSE"];
const purchaseFields = [amountField, typeField, vatField, settleField(ALL)];

export const OPS: OpDef[] = [
  { kind: "achat_marchandises", family: "Achats", title: "Achat de marchandises", description: "Marchandises destinées à être revendues en l'état.", accounts: ["6111", "34552", "4411", "5141", "5161", "4415"], fields: purchaseFields,
    build: purchase({ debitAccount: () => ({ account: "6111", label: "" }), vatAccount: "34552", settleMap: PURCHASE_SETTLE, settles: ALL, what: "achat de marchandises destinées à la revente" }) },
  { kind: "achat_matieres_premieres", family: "Achats", title: "Achat de matières premières", description: "Matières incorporées dans la production.", accounts: ["6121", "34552", "4411", "5141", "5161", "4415"], fields: purchaseFields,
    build: purchase({ debitAccount: () => ({ account: "6121", label: "" }), vatAccount: "34552", settleMap: PURCHASE_SETTLE, settles: ALL, what: "achat de matières premières" }) },
  { kind: "achat_fournitures_bureau", family: "Achats", title: "Fournitures de bureau", description: "Achats non stockés de fournitures de bureau.", accounts: ["61254", "34552", "4411", "5141", "5161", "4415"], fields: purchaseFields,
    build: purchase({ debitAccount: () => ({ account: "61254", label: "" }), vatAccount: "34552", settleMap: PURCHASE_SETTLE, settles: ALL, what: "achat de fournitures de bureau consommées" }) },
  { kind: "achat_charge", family: "Achats", title: "Charge externe (loyer, eau-électricité, assurance…)", description: "Service ou charge d'exploitation.", accounts: [...new Set(CHARGE_TYPES.map((c) => c.account)), "34552", "4411", "5141", "5161", "4415"], fields: [{ name: "chargeType", label: "Nature de la charge", type: "choice", choices: choiceOf(CHARGE_TYPES) }, ...purchaseFields],
    build: purchase({ debitAccount: (p) => { const c = CHARGE_TYPES.find((x) => x.value === p.chargeType); return c ? { account: c.account, label: c.label } : chargeQ; }, vatAccount: "34552", settleMap: PURCHASE_SETTLE, settles: ALL, what: "charge d'exploitation (service consommé)" }) },
  { kind: "achat_immobilisation", family: "Immobilisations", title: "Achat d'immobilisation", description: "Bien durable utilisé plusieurs exercices (classe 2) ; TVA récupérable sur immobilisations.", accounts: [...ASSET_TYPES.map((a) => a.account), "34551", "4481", "5141", "5161", "4415"], fields: [{ name: "assetType", label: "Nature du bien", type: "choice", choices: choiceOf(ASSET_TYPES) }, ...purchaseFields],
    build: purchase({ debitAccount: (p) => { const a = ASSET_TYPES.find((x) => x.value === p.assetType); return a ? { account: a.account, label: a.label } : assetQ; }, vatAccount: "34551", settleMap: IMMO_SETTLE, settles: ALL, what: "acquisition d'une immobilisation (bien durable, non une charge)" }) },
  { kind: "remise_obtenue", family: "Achats", title: "Remise, rabais, retour fournisseur (avoir reçu)", description: "Réduction obtenue sur un achat de marchandises.", accounts: ["4411", "6119", "34552"], fields: [amountField, typeField, vatField], build: credit("fournisseur") },
  { kind: "vente_marchandises", family: "Ventes", title: "Vente de marchandises", description: "Vente en l'état au Maroc.", accounts: ["7111", "4455", "3421", "5141", "5161", "3425"], fields: purchaseFields, build: sale(() => "7111", "vente de marchandises au Maroc") },
  { kind: "vente_produits_finis", family: "Ventes", title: "Vente de produits finis", description: "Biens produits par l'entreprise.", accounts: ["7121", "4455", "3421", "5141", "5161", "3425"], fields: purchaseFields, build: sale(() => "7121", "vente de biens produits au Maroc") },
  { kind: "prestation_services", family: "Ventes", title: "Prestation de services", description: "Services produits par l'entreprise.", accounts: ["7124", "4455", "3421", "5141", "5161", "3425"], fields: purchaseFields, build: sale(() => "7124", "vente de services produits au Maroc") },
  { kind: "avoir_client", family: "Ventes", title: "Avoir client / réduction commerciale accordée", description: "Réduction accordée à un client.", accounts: ["7119", "4455", "3421"], fields: [amountField, typeField, vatField], build: credit("client") },
  { kind: "encaissement_client", family: "Trésorerie", title: "Encaissement d'un client", description: "Le client règle une facture.", accounts: ["5141", "5161", "3421"], fields: [amountField, settleField(PAY)],
    build: (p) => { const r = simple("5141", "3421", "", "La créance sur le client est soldée : compte crédité.", "règlement d'une créance client", "BQ", PAY)(p); if (r.lines) r.lines[0] = L(treso(p), p.amount!, 0, settleWhy(p.settlement!, "vente")); return r; } },
  { kind: "paiement_fournisseur", family: "Trésorerie", title: "Règlement d'un fournisseur", description: "Paiement d'une facture fournisseur déjà enregistrée.", accounts: ["4411", "5141", "5161"], fields: [amountField, settleField(PAY)],
    build: (p) => simple("4411", treso(p), "La dette envers le fournisseur diminue : compte débité.", p.settlement === "CAISSE" ? "La caisse diminue : compte crédité." : "La banque diminue : compte crédité.", "règlement d'une dette fournisseur", "BQ", PAY)(p) },
  { kind: "virement_caisse_banque", family: "Trésorerie", title: "Versement de la caisse à la banque", description: "Dépôt d'espèces en banque.", accounts: ["5141", "5161"], fields: [amountField], build: transfer("5161", "5141", "virement interne caisse → banque (aucun produit ni charge)", "BQ") },
  { kind: "virement_banque_caisse", family: "Trésorerie", title: "Retrait de la banque vers la caisse", description: "Retrait d'espèces.", accounts: ["5141", "5161"], fields: [amountField], build: transfer("5141", "5161", "virement interne banque → caisse (aucun produit ni charge)", "BQ") },
  { kind: "apport_capital", family: "Financement", title: "Apport en capital (numéraire)", description: "Capital libéré en banque ou en caisse.", accounts: ["1111", "5141", "5161"], fields: [amountField, settleField(PAY)],
    build: (p) => simple(treso(p), "1111", "La trésorerie augmente : compte débité.", "Le capital social augmente (ressource apportée par les associés) : compte crédité.", "apport en capital libéré", "BQ", PAY, ["Formalités de constitution / augmentation de capital non traitées : validation humaine requise."])(p) },
  { kind: "emprunt_recu", family: "Financement", title: "Emprunt bancaire reçu", description: "Fonds empruntés crédités en banque.", accounts: ["5141", "1481"], fields: [amountField], build: simple("5141", "1481", "La banque augmente : compte débité.", "Dette envers l'établissement de crédit : compte crédité.", "emprunt bancaire reçu", "BQ") },
  { kind: "remboursement_emprunt", family: "Financement", title: "Remboursement du principal d'un emprunt", description: "Part capital de l'échéance.", accounts: ["1481", "5141"], fields: [amountField], build: simple("1481", "5141", "La dette diminue : compte débité.", "La banque diminue : compte crédité.", "remboursement du capital emprunté", "BQ") },
  { kind: "interets_emprunt", family: "Financement", title: "Intérêts d'emprunt", description: "Charge financière d'intérêts.", accounts: ["6311", "5141"], fields: [amountField], build: simple("6311", "5141", "Charge d'intérêts : compte de charges débité.", "La banque diminue : compte crédité.", "paiement d'intérêts d'emprunt", "BQ", undefined, ["TVA éventuelle sur les intérêts / commissions : non traitée, à valider par un comptable."]) },
  { kind: "caution_versee", family: "Financement", title: "Dépôt ou cautionnement versé", description: "Caution de location, etc. : créance immobilisée.", accounts: ["2486", "5141", "5161"], fields: [amountField, settleField(PAY)],
    build: (p) => simple("2486", treso(p), "Créance immobilisée récupérable en fin de contrat : compte débité (pas une charge).", "La trésorerie diminue : compte crédité.", "dépôt de garantie versé (récupérable, donc non une charge)", "OD", PAY)(p) },
  { kind: "amortissement", family: "Immobilisations", title: "Dotation aux amortissements", description: "Constatation de l'amortissement (montant fourni par le plan d'amortissement).", accounts: ["6193", "2832", "2833", "2834", "2835"], fields: [{ name: "assetType", label: "Nature du bien", type: "choice", choices: choiceOf(ASSET_TYPES) }, amountField],
    build: (p) => {
      const qs: Question[] = []; const a = ASSET_TYPES.find((x) => x.value === p.assetType);
      if (!a) qs.push(assetQ); if (p.amount == null) qs.push({ ...Q.amount, text: "Quel est le montant de la dotation de l'exercice (selon votre plan d'amortissement) ?" });
      if (qs.length) return { questions: qs };
      return { lines: [L("6193", p.amount!, 0, "Charge calculée (dotation d'exploitation) : compte de charges débité."), L(a!.amort, 0, p.amount!, "Amortissement cumulé : il diminue la valeur du bien (compte crédité).")], reasoning: ["Constatation de la perte de valeur annuelle d'une immobilisation. Le taux et la durée ne sont pas supposés : saisissez la dotation de votre tableau d'amortissement."], review: ["Taux/durée d'amortissement et éventuel amortissement dérogatoire : à valider par un comptable."], journal: "OD" };
    } },
  { kind: "cession_immobilisation", family: "Immobilisations", title: "Cession d'immobilisation", description: "Sortie d'un bien : prix de cession (montant), valeur d'origine et amortissements cumulés fournis par l'utilisateur.", accounts: [...ASSET_TYPES.map((a) => a.account), ...new Set(ASSET_TYPES.map((a) => a.amort)), "7513", "6513", "4455", "3481", "5141", "5161"],
    fields: [{ name: "assetType", label: "Nature du bien", type: "choice", choices: choiceOf(ASSET_TYPES) }, { ...amountField, label: "Prix de cession (DH)" }, typeField, vatField, { name: "originalValue", label: "Valeur d'origine du bien (DH)", type: "amount" }, { name: "accumulatedDepreciation", label: "Amortissements cumulés (DH)", type: "amount" }, settleField(["CREDIT", "BANQUE", "CAISSE"])],
    build: (p) => {
      const qs: Question[] = []; const a = ASSET_TYPES.find((x) => x.value === p.assetType);
      if (!a) qs.push(assetQ); if (p.amount == null) qs.push({ ...Q.amount, text: "Quel est le prix de cession (DH) ?" });
      if (p.originalValue == null) qs.push({ ...Q.amount, id: "originalValue", text: "Quelle est la valeur d'origine du bien (DH) ?" });
      if (p.accumulatedDepreciation == null) qs.push({ ...Q.amount, id: "accumulatedDepreciation", text: "Quel est le cumul des amortissements du bien (DH, 0 si aucun) ?" });
      if (p.vatRate == null) qs.push(Q.vatRate); else if (p.vatRate > 0 && p.amountType == null) qs.push(Q.amountType);
      if (!p.settlement) qs.push(Q.settlement(["CREDIT", "BANQUE", "CAISSE"]));
      if (qs.length) return { questions: qs };
      const vna = p.originalValue! - p.accumulatedDepreciation!;
      if (vna < 0) return { errors: ["Les amortissements cumulés dépassent la valeur d'origine : vérifiez les montants."] };
      const rate = p.vatRate!; const s = vatSplit(p.amount!, rate === 0 ? "HT" : p.amountType!, rate);
      const acc = p.settlement === "CREDIT" ? "3481" : treso(p);
      const lines = [L(acc, s.ttc, 0, p.settlement === "CREDIT" ? "Créance sur la cession (le cessionnaire doit le prix) : compte débité." : "La trésorerie augmente du prix encaissé : compte débité.")];
      if (p.accumulatedDepreciation) lines.push(L(a!.amort, p.accumulatedDepreciation, 0, "Les amortissements cumulés du bien sont soldés : compte débité."));
      if (vna > 0) lines.push(L("6513", vna, 0, "Valeur nette d'amortissement du bien sorti : charge non courante, compte débité."));
      lines.push(L(a!.account, 0, p.originalValue!, "Le bien sort de l'actif pour sa valeur d'origine : compte crédité."), L("7513", 0, s.ht, "Produit de cession (HT) : compte de produits crédité."));
      if (s.tva > 0) lines.push(L("4455", 0, s.tva, "TVA collectée sur la cession : dette envers l'État, compte crédité."));
      const plus = s.ht - vna;
      return { lines, calc: { ...s, ratePct: rate }, reasoning: [`VNA = valeur d'origine − amortissements = ${money(vna)}.`, `Résultat de cession = prix HT − VNA = ${money(plus)} (${plus >= 0 ? "plus-value" : "moins-value"}).`], review: ["Assujettissement à la TVA de la cession et amortissement de l'exercice jusqu'à la date de cession : à valider par un comptable."], journal: p.settlement === "CREDIT" ? "OD" : p.settlement === "CAISSE" ? "CAI" : "BQ" };
    } },
  { kind: "salaires", family: "Personnel", title: "Salaires du mois (brut, retenues)", description: "Aucun taux social n'est supposé : saisissez les montants de la fiche de paie.", accounts: ["6171", "4441", "4452", "4432"], fields: [{ name: "gross", label: "Salaire brut (DH)", type: "amount" }, { name: "socialWithholding", label: "Retenues sociales salariales (CNSS/AMO…) (DH)", type: "amount" }, { name: "taxWithholding", label: "Retenue IR à la source (DH)", type: "amount" }],
    build: (p) => {
      const qs: Question[] = []; if (p.gross == null) qs.push({ ...Q.amount, id: "gross", text: "Quel est le salaire brut (DH) ?" });
      if (p.socialWithholding == null) qs.push({ ...Q.amount, id: "socialWithholding", text: "Montant des retenues sociales salariales (CNSS, AMO…) selon la fiche de paie (0 si aucune) ?" });
      if (p.taxWithholding == null) qs.push({ ...Q.amount, id: "taxWithholding", text: "Montant de l'IR retenu à la source selon la fiche de paie (0 si aucun) ?" });
      if (qs.length) return { questions: qs };
      const net = p.gross! - p.socialWithholding! - p.taxWithholding!;
      if (net <= 0) return { errors: ["Net à payer négatif ou nul : vérifiez les retenues."] };
      const lines = [L("6171", p.gross!, 0, "Charge de personnel (rémunération brute) : compte de charges débité.")];
      if (p.socialWithholding) lines.push(L("4441", 0, p.socialWithholding, "Retenues sociales dues à l'organisme social : compte crédité."));
      if (p.taxWithholding) lines.push(L("4452", 0, p.taxWithholding, "IR retenu à reverser à l'État : compte crédité."));
      lines.push(L("4432", 0, net, `Net à payer au personnel (${money(net)}) : dette, compte crédité.`));
      return { lines, reasoning: [`Net = brut − retenues = ${money(net)}. Aucun taux n'est calculé par l'application.`], review: ["Choix des comptes de retenues (AMO, IR…) à confirmer dans le PDF « fonctionnement des comptes »; barèmes non vérifiés."], journal: "OD" };
    } },
  { kind: "charges_sociales_patronales", family: "Personnel", title: "Charges sociales patronales", description: "Montant selon déclaration sociale (non calculé).", accounts: ["6174", "4441"], fields: [amountField], build: simple("6174", "4441", "Charge sociale de l'employeur : compte de charges débité.", "Dette envers l'organisme social : compte crédité.", "charges patronales (montant fourni)", "OD", undefined, ["Taux et plafonds non vérifiés : montant à reprendre de la déclaration sociale."]) },
  { kind: "paiement_salaires", family: "Personnel", title: "Paiement des salaires", description: "Règlement du net à payer.", accounts: ["4432", "5141", "5161"], fields: [amountField, settleField(PAY)], build: (p) => simple("4432", treso(p), "La dette envers le personnel est soldée : compte débité.", "La trésorerie diminue : compte crédité.", "paiement du net à payer", "BQ", PAY)(p) },
  { kind: "avance_personnel", family: "Personnel", title: "Avance au personnel", description: "Somme avancée à un salarié.", accounts: ["3431", "5141", "5161"], fields: [amountField, settleField(PAY)], build: (p) => simple("3431", treso(p), "Créance sur le salarié : compte d'actif débité.", "La trésorerie diminue : compte crédité.", "avance sur salaire (créance)", "OD", PAY)(p) },
  { kind: "declaration_tva", family: "Fiscalité", title: "Déclaration de TVA (liquidation)", description: "Solde TVA facturée contre TVA récupérable ; montants issus de vos comptes.", accounts: ["4455", "34551", "34552", "4456", "3456"], fields: [{ name: "vatCollected", label: "TVA facturée (4455) du mois (DH)", type: "amount" }, { name: "vatRecoverableCharges", label: "TVA récupérable sur charges (34552) (DH)", type: "amount" }, { name: "vatRecoverableAssets", label: "TVA récupérable sur immobilisations (34551) (DH)", type: "amount" }],
    build: (p) => {
      const qs: Question[] = [];
      for (const [id, t] of [["vatCollected", "TVA facturée (compte 4455) de la période (DH) ?"], ["vatRecoverableCharges", "TVA récupérable sur charges (34552) de la période (DH, 0 si aucune) ?"], ["vatRecoverableAssets", "TVA récupérable sur immobilisations (34551) de la période (DH, 0 si aucune) ?"]] as const)
        if (p[id] == null) qs.push({ ...Q.amount, id, text: t });
      if (qs.length) return { questions: qs };
      const rec = p.vatRecoverableCharges! + p.vatRecoverableAssets!; const diff = p.vatCollected! - rec;
      const lines: PLine[] = [L("4455", p.vatCollected!, 0, "On solde la TVA facturée (dette) : compte débité.")];
      if (p.vatRecoverableCharges) lines.push(L("34552", 0, p.vatRecoverableCharges, "On solde la TVA récupérable sur charges : compte crédité."));
      if (p.vatRecoverableAssets) lines.push(L("34551", 0, p.vatRecoverableAssets, "On solde la TVA récupérable sur immobilisations : compte crédité."));
      if (diff > 0) lines.push(L("4456", 0, diff, `TVA due à l'État (${money(diff)}) : compte crédité.`));
      if (diff < 0) lines.push(L("3456", -diff, 0, `Crédit de TVA (${money(-diff)}) à reporter : compte débité.`));
      return { lines, reasoning: [`TVA due = facturée − récupérable = ${money(diff)}.`], review: ["Prorata, crédits antérieurs et règles de déduction non traités : à valider."], journal: "OD" };
    } },
  { kind: "paiement_tva", family: "Fiscalité", title: "Règlement de la TVA due", description: "Paiement de la TVA due à l'État.", accounts: ["4456", "5141"], fields: [amountField], build: simple("4456", "5141", "La dette de TVA est soldée : compte débité.", "La banque diminue : compte crédité.", "paiement de la TVA due", "BQ") },
];
export const OP_BY_KIND = new Map(OPS.map((o) => [o.kind, o]));

// ---- construction de la proposition ----
export function buildProposal(p: Params, ref: Referential = referential, today = new Date()): Proposal {
  const def = OP_BY_KIND.get(p.kind);
  const base: Proposal = { status: "NEEDS_INFO", kind: p.kind, title: def?.title ?? p.kind, journal: "OD", date: p.date ?? "", reference: p.reference ?? "", label: "", lines: [], reasoning: [], assumptions: [], warnings: [], review: [], questions: [], errors: [] };
  if (!def) return { ...base, status: "BLOCKED", errors: [`Type d'opération inconnu : ${p.kind}`] };
  const r = def.build(p);
  if (r.questions?.length) return { ...base, questions: r.questions };
  if (r.errors?.length) return { ...base, status: "BLOCKED", errors: r.errors };
  const out: Proposal = { ...base, ...r, lines: r.lines ?? [], status: "OK", questions: [], errors: [], assumptions: r.assumptions ?? [], warnings: [], review: r.review ?? [], reasoning: r.reasoning ?? [] };
  if (!p.date) { out.date = today.toISOString().slice(0, 10); out.assumptions.push(`Date non fournie : la date du jour (${out.date}) est proposée. À corriger si besoin.`); }
  if (!p.reference) out.warnings.push("Aucune référence de pièce : indispensable pour valider l'écriture (traçabilité).");
  out.label = p.label || `${def.title}${p.reference ? " — " + p.reference : ""}`;
  for (const l of out.lines) {
    const a = ref.get(l.account);
    if (!a) out.errors.push(`Compte ${l.account} absent du référentiel : validation bloquée.`);
    else l.label = a.label;
  }
  const d = out.lines.reduce((s, l) => s + l.debit, 0), c = out.lines.reduce((s, l) => s + l.credit, 0);
  if (d !== c) out.errors.push(`Écriture déséquilibrée : débit ${fmt(d)} ≠ crédit ${fmt(c)}.`);
  if (out.errors.length) out.status = "BLOCKED";
  return out;
}
