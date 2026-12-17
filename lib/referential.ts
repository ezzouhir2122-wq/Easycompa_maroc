import raw from "@/data/referentiel.json";

export interface RefAccount {
  number: string; label: string; page: number; pdfPage?: number; classNo: string; parentNumber: string | null;
  nature: string; normalBalance: "DEBITEUR" | "CREDITEUR" | "VARIABLE"; postable: boolean;
}
export const REF_SOURCE = (raw as { source: string }).source;
export const PDF_SOURCE = (raw as unknown as { pdfSource: string }).pdfSource;

export const CLASS_TITLES: Record<string, string> = {
  "1": "Financement permanent", "2": "Actif immobilisé", "3": "Actif circulant (hors trésorerie)",
  "4": "Passif circulant (hors trésorerie)", "5": "Trésorerie", "6": "Charges", "7": "Produits", "8": "Résultats",
  "9": "Comptes de produits et charges réfléchis (comptabilité analytique) — à vérifier dans le PDF officiel", "0": "Comptes spéciaux",
};

export function classify(number: string, label: string): Pick<RefAccount, "nature" | "normalBalance"> {
  const c = number[0];
  const l = label.toLowerCase();
  if (/\(solde d[ée]biteur\)/.test(l)) return { nature: c === "5" ? "TRESORERIE_ACTIF" : c === "1" ? "PASSIF" : "ACTIF", normalBalance: "DEBITEUR" };
  if (/\(solde cr[ée]diteur\)/.test(l)) return { nature: c === "5" ? "TRESORERIE_PASSIF" : "PASSIF", normalBalance: "CREDITEUR" };
  switch (c) {
    case "1": return { nature: "PASSIF", normalBalance: "CREDITEUR" };
    case "2": return number.startsWith("28") || number.startsWith("29") ? { nature: "ACTIF", normalBalance: "CREDITEUR" } : { nature: "ACTIF", normalBalance: "DEBITEUR" };
    case "3": return number.startsWith("39") ? { nature: "ACTIF", normalBalance: "CREDITEUR" } : { nature: "ACTIF", normalBalance: "DEBITEUR" };
    case "4": return number.startsWith("49") ? { nature: "PASSIF", normalBalance: "CREDITEUR" } : { nature: "PASSIF", normalBalance: "CREDITEUR" };
    case "5": return number.startsWith("51") ? { nature: "TRESORERIE_ACTIF", normalBalance: "DEBITEUR" } : { nature: "TRESORERIE_PASSIF", normalBalance: "CREDITEUR" };
    case "6": return /^rabais|^variation/.test(l) ? { nature: "CHARGE", normalBalance: /^variation/.test(l) ? "VARIABLE" : "CREDITEUR" } : { nature: "CHARGE", normalBalance: "DEBITEUR" };
    case "7": return /^rabais|^variation/.test(l) ? { nature: "PRODUIT", normalBalance: /^variation/.test(l) ? "VARIABLE" : "DEBITEUR" } : { nature: "PRODUIT", normalBalance: "CREDITEUR" };
    case "8": return { nature: "RESULTAT", normalBalance: "VARIABLE" };
    default: return { nature: "SPECIAL", normalBalance: "VARIABLE" };
  }
}

const list: RefAccount[] = (raw as { accounts: { number: string; label: string; page: number; pdfPage?: number }[] }).accounts.map((a) => ({
  ...a,
  classNo: a.number[0],
  parentNumber: a.number.length > 1 ? a.number.slice(0, -1) : null,
  postable: a.number.length >= 4,
  ...classify(a.number, a.label),
}));
const byNumber = new Map(list.map((a) => [a.number, a]));

export interface Referential { get(n: string): RefAccount | undefined; all(): RefAccount[] }
export const referential: Referential = { get: (n) => byNumber.get(n), all: () => list };
