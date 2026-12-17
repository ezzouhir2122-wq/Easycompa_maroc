// Calcul monétaire EXACT : tout est en centimes entiers (number, sûr jusqu'à 9e15) ; les produits intermédiaires passent par BigInt.
export type Cents = number;

/** "5 000,50" | "5000.5" | 5000.5 -> 500050. Refuse plus de 2 décimales et les valeurs non numériques. */
export function parseMad(input: string | number): Cents {
  const s = String(input).replace(/\s|\u00a0|DH|MAD/gi, "").replace(",", ".");
  if (!/^-?\d+(\.\d{1,2})?$/.test(s)) throw new Error(`Montant invalide : « ${input} »`);
  const [i, d = ""] = s.replace("-", "").split(".");
  const c = Number(i) * 100 + Number(d.padEnd(2, "0"));
  if (!Number.isSafeInteger(c)) throw new Error("Montant trop grand");
  return s.startsWith("-") ? -c : c;
}

export function fmt(c: Cents | bigint, withCurrency = false): string {
  const n = Number(c);
  const s = (Math.abs(n) / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return (n < 0 ? "-" : "") + s + (withCurrency ? " DH" : "");
}

const roundDiv = (num: bigint, den: bigint): bigint => (num * 2n + den) / (den * 2n); // arrondi commercial (demi vers le haut), num >= 0

/** Taux en % (ex. 20, 14, 10, 7, 5.5) -> points de base (2000...). */
const bp = (ratePct: number) => BigInt(Math.round(ratePct * 100));

export interface VatSplit { ht: Cents; tva: Cents; ttc: Cents }

export function vatSplit(amount: Cents, type: "HT" | "TTC", ratePct: number): VatSplit {
  if (!Number.isInteger(amount) || amount <= 0) throw new Error("Le montant doit être un entier de centimes positif");
  if (ratePct < 0 || ratePct > 100) throw new Error("Taux de TVA invalide");
  const r = bp(ratePct);
  if (type === "HT") {
    const tva = Number(roundDiv(BigInt(amount) * r, 10000n));
    return { ht: amount, tva, ttc: amount + tva };
  }
  const ht = Number(roundDiv(BigInt(amount) * 10000n, 10000n + r));
  return { ht, tva: amount - ht, ttc: amount };
}
