import { buildProposal, Params, PLine } from "./engine/ops";
import { fmt, parseMad } from "./money";

export const CHAPTERS = ["achats", "ventes", "tresorerie", "immobilisations", "financement", "personnel", "tva"] as const;
export type Chapter = (typeof CHAPTERS)[number];
export const CHAPTER_LABEL: Record<Chapter, string> = { achats: "Achats", ventes: "Ventes", tresorerie: "Trésorerie", immobilisations: "Immobilisations", financement: "Financement", personnel: "Personnel", tva: "TVA" };
export const LEVEL_LABEL = ["", "Débutant", "Intermédiaire", "Professionnel"];

const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const SUPPLIERS = ["Atlas Fournitures", "Souss Distribution", "Rif Négoce", "Sahara Équipements"], CLIENTS = ["Maroc Détail SA", "Boutique Al Amal", "Ets Benali", "Café Majorelle"];
const dh = (c: number) => fmt(c) + " DH";

export interface Generated { chapter: Chapter; level: number; title: string; statement: string; params: Params; questions: string[] }

export function generateExercise(level: number, chapter: Chapter, seed: number): Generated {
  const r = rng(seed); const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)]; const amt = (lo: number, hi: number, step = 100) => (lo + Math.floor(r() * ((hi - lo) / step)) * step) * 100;
  const q = ["Identifier la nature de l'opération.", "Choisir les comptes (numéro CGNC).", "Déterminer les montants au débit et au crédit.", ...(level > 1 ? ["Justifier le calcul de la TVA."] : [])];
  const date = "2026-03-" + String(1 + Math.floor(r() * 27)).padStart(2, "0"); const ref = "EX" + (100 + Math.floor(r() * 899));
  const S = pick(SUPPLIERS), C = pick(CLIENTS); const mk = (title: string, statement: string, params: Params): Generated => ({ chapter, level, title, statement, params: { ...params, date, reference: ref }, questions: q });
  const rate = level === 1 ? 20 : pick([20, 20, 14, 10]);
  switch (chapter) {
    case "achats": {
      const a = amt(1000, 20000); const stl = pick(["CREDIT", "BANQUE"] as const);
      if (level === 3 && r() > 0.5) return mk("Achat avec TVA non récupérable", `Le ${date}, facture ${ref} de ${S} : marchandises ${dh(a)} HT, TVA ${rate} %, réglée par banque. La TVA n'est pas récupérable (hypothèse de l'énoncé).`, { kind: "achat_marchandises", amount: a, amountType: "HT", vatRate: rate, vatDeductible: false, settlement: "BANQUE" });
      return mk("Achat de marchandises", `Le ${date}, l'entreprise achète à ${S} des marchandises pour ${dh(a)} HT, TVA ${rate} % (supposée récupérable), facture ${ref}, ${stl === "CREDIT" ? "à crédit" : "réglée par banque"}.`, { kind: "achat_marchandises", amount: a, amountType: "HT", vatRate: rate, settlement: stl });
    }
    case "ventes": {
      const a = amt(2000, 30000); const stl = pick(["CREDIT", "BANQUE", "CAISSE"] as const);
      if (level === 3 && r() > 0.5) return mk("Avoir client", `Le ${date}, avoir ${ref} de ${dh(a)} HT (TVA ${rate} %) accordé à ${C} pour une remise commerciale.`, { kind: "avoir_client", amount: a, amountType: "HT", vatRate: rate });
      return mk("Vente de marchandises", `Le ${date}, vente de marchandises à ${C} pour ${dh(level === 1 ? a : a)} ${level === 1 ? "HT" : "HT"}, TVA ${rate} %, facture ${ref}, ${{ CREDIT: "à crédit", BANQUE: "encaissée par banque", CAISSE: "encaissée en espèces" }[stl]}.`, { kind: "vente_marchandises", amount: a, amountType: "HT", vatRate: rate, settlement: stl });
    }
    case "tresorerie": {
      const a = amt(500, 15000); const k = pick(["paiement_fournisseur", "encaissement_client", "virement_caisse_banque"] as const);
      if (k === "paiement_fournisseur") return mk("Règlement fournisseur", `Le ${date}, l'entreprise règle à ${S} sa facture de ${dh(a)} par virement bancaire.`, { kind: k, amount: a, settlement: "BANQUE" });
      if (k === "encaissement_client") return mk("Encaissement client", `Le ${date}, ${C} règle en espèces sa facture de ${dh(a)}.`, { kind: k, amount: a, settlement: "CAISSE" });
      return mk("Dépôt d'espèces", `Le ${date}, l'entreprise dépose ${dh(a)} d'espèces de la caisse à la banque (bordereau ${ref}).`, { kind: k, amount: a });
    }
    case "immobilisations": {
      const a = amt(3000, 40000); const t = pick([{ v: "informatique", n: "un ordinateur" }, { v: "mobilier", n: "du mobilier de bureau" }, { v: "transport", n: "un véhicule utilitaire" }]);
      const ttc = level >= 2 && r() > 0.4;
      return mk("Achat d'immobilisation", `Le ${date}, l'entreprise acquiert ${t.n} pour ${dh(a)} ${ttc ? "TTC" : "HT"} (TVA ${rate} % récupérable), facture ${ref}, payée par chèque.`, { kind: "achat_immobilisation", assetType: t.v, amount: a, amountType: ttc ? "TTC" : "HT", vatRate: rate, settlement: "BANQUE" });
    }
    case "financement": {
      const a = amt(10000, 200000, 1000);
      if (r() > 0.5) return mk("Emprunt bancaire", `Le ${date}, la banque verse ${dh(a)} sur le compte de l'entreprise (emprunt à moyen terme, contrat ${ref}).`, { kind: "emprunt_recu", amount: a });
      return mk("Caution de location", `Le ${date}, l'entreprise verse par banque une caution de ${dh(a / 10)} au propriétaire de son local (reçu ${ref}).`, { kind: "caution_versee", amount: a / 10, settlement: "BANQUE" });
    }
    case "personnel": {
      const g = amt(5000, 15000, 500); const s = Math.round(g * 0.05 / 100) * 100; const t = Math.round(g * 0.08 / 100) * 100;
      return mk("Salaire du mois", `Fiche de paie ${ref} : salaire brut ${dh(g)} ; retenues sociales ${dh(s)} ; IR retenu à la source ${dh(t)}. (Les montants sont ceux de l'énoncé, aucun barème n'est à appliquer.) Enregistrer la paie.`, { kind: "salaires", gross: g, socialWithholding: s, taxWithholding: t });
    }
    default: {
      const c = amt(5000, 30000, 500), rc = Math.round(c * 0.4 / 100) * 100, ra = Math.round(c * 0.2 / 100) * 100;
      return mk("Déclaration de TVA", `Pour le mois, la TVA facturée (4455) est de ${dh(c)}, la TVA récupérable sur charges (34552) de ${dh(rc)} et la TVA récupérable sur immobilisations (34551) de ${dh(ra)}. Enregistrer la liquidation de TVA.`, { kind: "declaration_tva", vatCollected: c, vatRecoverableCharges: rc, vatRecoverableAssets: ra });
    }
  }
}

export interface AnswerLine { account: string; debit: string; credit: string }
export interface Feedback { score: number; max: 20; lines: { expected: PLine; ok: boolean; message: string }[]; extra: string[]; balanced: boolean; correction: PLine[]; explanation: string[] }

export function grade(params: Params, answer: AnswerLine[]): Feedback {
  const exp = buildProposal(params); const cents = (s: string) => { try { return s ? parseMad(s) : 0; } catch { return -1; } };
  const ans = answer.filter((a) => a.account.trim()).map((a) => ({ account: a.account.trim(), debit: cents(a.debit), credit: cents(a.credit) }));
  const used = new Set<number>(); const lines: Feedback["lines"] = [];
  for (const e of exp.lines) {
    const side = e.debit ? "debit" : "credit"; const val = e.debit || e.credit;
    const exact = ans.findIndex((a, i) => !used.has(i) && a.account === e.account && a[side] === val && a[side === "debit" ? "credit" : "debit"] === 0);
    if (exact >= 0) { used.add(exact); lines.push({ expected: e, ok: true, message: "Correct." }); continue; }
    const sameAcc = ans.findIndex((a, i) => !used.has(i) && a.account === e.account);
    if (sameAcc >= 0) { used.add(sameAcc); const a = ans[sameAcc]; lines.push({ expected: e, ok: false, message: a[side] === 0 && a[side === "debit" ? "credit" : "debit"] > 0 ? `Bon compte, mais mauvais sens : ${e.account} se ${side === "debit" ? "débite" : "crédite"} ici.` : `Bon compte, mauvais montant : attendu ${fmt(val)} DH.` }); }
    else lines.push({ expected: e, ok: false, message: `Compte manquant : ${e.account} ${e.label}.` });
  }
  const extra = ans.filter((_, i) => !used.has(i)).map((a) => `Ligne en trop ou compte incorrect : ${a.account}.`);
  const D = ans.reduce((s, a) => s + Math.max(a.debit, 0), 0), C = ans.reduce((s, a) => s + Math.max(a.credit, 0), 0); const balanced = ans.length > 0 && D === C;
  const okN = lines.filter((l) => l.ok).length;
  const score = Math.max(0, Math.round((16 * okN / exp.lines.length + (balanced ? 4 : 0) - 2 * extra.length) * 2) / 2);
  return { score: Math.min(20, score), max: 20, lines, extra, balanced, correction: exp.lines, explanation: [...exp.reasoning, ...exp.lines.map((l) => `${l.account} ${l.label} : ${l.why}`)] };
}
