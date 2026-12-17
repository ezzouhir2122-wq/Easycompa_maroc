import { Cents, fmt } from "../money";
import { Referential, referential } from "../referential";

export interface VLine { account: string; debit: Cents; credit: Cents }
export interface VInput { date: string; reference: string; lines: VLine[] }
export interface FiscalYearInfo { startDate: string; endDate: string; status: string }
export interface Issue { level: "ERROR" | "WARNING"; code: string; message: string }

/** Contrôles obligatoires d'une écriture avant validation. Pur : pas d'accès base. */
export function checkEntry(e: VInput, fy: FiscalYearInfo | null, ref: Referential = referential): Issue[] {
  const out: Issue[] = [];
  const err = (code: string, message: string) => out.push({ level: "ERROR", code, message });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(e.date) || Number.isNaN(Date.parse(e.date)) || new Date(e.date).toISOString().slice(0, 10) !== e.date) err("DATE", `Date invalide : « ${e.date} ».`);
  else if (!fy) err("FY_NONE", "Aucun exercice comptable ne contient cette date.");
  else if (fy.status !== "OPEN") err("FY_CLOSED", "L'exercice comptable est clôturé : écriture refusée.");
  else if (e.date < fy.startDate || e.date > fy.endDate) err("FY_RANGE", "La date est hors de l'exercice sélectionné.");
  if (!e.reference.trim()) err("REF", "La référence de pièce est obligatoire pour valider (traçabilité).");
  if (e.lines.length < 2) err("LINES", "Une écriture comporte au moins deux lignes.");
  for (const [i, l] of e.lines.entries()) {
    const n = i + 1;
    if (!Number.isSafeInteger(l.debit) || !Number.isSafeInteger(l.credit) || l.debit < 0 || l.credit < 0) err("AMOUNT", `Ligne ${n} : montants invalides (centimes entiers positifs requis).`);
    else if ((l.debit > 0) === (l.credit > 0)) err("SIDE", `Ligne ${n} : une ligne porte soit un débit, soit un crédit (strictement positif).`);
    const a = ref.get(l.account);
    if (!a) err("ACCOUNT", `Ligne ${n} : le compte ${l.account} n'existe pas dans le référentiel.`);
    else if (!a.postable) err("POSTABLE", `Ligne ${n} : le compte ${l.account} est un compte de regroupement, utilisez un compte de rang supérieur.`);
  }
  const d = e.lines.reduce((s, l) => s + l.debit, 0), c = e.lines.reduce((s, l) => s + l.credit, 0);
  if (d !== c) err("BALANCE", `Écriture déséquilibrée : débit ${fmt(d)} ≠ crédit ${fmt(c)}.`);
  // Contrôle TVA : la TVA (34551/34552) doit être cohérente avec la base de charges/immobilisations de l'écriture.
  const vat = e.lines.filter((l) => /^3455[12]$/.test(l.account)).reduce((s, l) => s + l.debit - l.credit, 0);
  if (vat !== 0) {
    const base = e.lines.filter((l) => /^(6|2)/.test(l.account) && !/^28/.test(l.account)).reduce((s, l) => s + l.debit - l.credit, 0);
    if (base > 0 && vat > base) out.push({ level: "WARNING", code: "VAT", message: "La TVA récupérable dépasse la base de charges/immobilisations : à vérifier." });
  }
  const treso = e.lines.filter((l) => /^51[46]/.test(l.account));
  if (treso.length >= 2 && treso.every((l) => l.account === treso[0].account) && e.lines.length === treso.length) out.push({ level: "WARNING", code: "SETTLE", message: "Règlement sur le même compte de trésorerie des deux côtés : à vérifier." });
  return out;
}
