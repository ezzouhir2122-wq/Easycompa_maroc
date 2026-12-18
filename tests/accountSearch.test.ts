import { describe, expect, it } from "vitest";
import { searchAccounts } from "@/lib/accountSearch";
import { referential } from "@/lib/referential";
import { FICHES, GENERIC } from "@/lib/fiches";

// Mêmes données que le seed : plan comptable réel + fiches.
const rows = referential.all().map((a) => {
  const f = FICHES[a.number], g = GENERIC[a.classNo];
  return { number: a.number, label: a.label, debitFunction: f?.debit ?? g?.debit ?? null, creditFunction: f?.credit ?? g?.credit ?? null, examples: f ? JSON.stringify(f.examples) : null, fichStatus: f ? "REDIGEE_A_VALIDER" : "GENERIQUE" };
});
const first = (q: string) => searchAccounts(rows, q)[0]?.number;

describe("recherche du plan comptable", () => {
  it("numéro => préfixe", () => expect(searchAccounts(rows, "5141").map((r) => r.number)).toContain("5141"));
  it("intitulé au pluriel, sans accents", () => expect(first("banques")).toMatch(/^514/));
  it("description d'opération => compte (vice versa)", () => expect(first("achat d'un ordinateur")).toBe("2355"));
  it("mots vides seuls => aucun résultat", () => expect(searchAccounts(rows, "de la")).toEqual([]));
  it("mot inconnu => aucun résultat", () => expect(searchAccounts(rows, "zzzz")).toEqual([]));
});
