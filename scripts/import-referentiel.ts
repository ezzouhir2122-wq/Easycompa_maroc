// Extrait numéros + libellés + page depuis un texte de PDF (pages séparées par \f, ex: `pdftotext -layout CGNC.pdf out.txt`).
// Usage: npm run import:referentiel -- <fichier.txt> "<nom du document source>" [sortie.json]
import fs from "node:fs";

const [file, docName, out = "data/referentiel.json"] = process.argv.slice(2);
if (!file || !docName) throw new Error('Usage: import-referentiel <texte.txt> "<document source>" [sortie.json]');

const pages = fs.readFileSync(file, "utf8").split("\f");
const accounts: Record<string, { label: string; page: number }> = {};
pages.forEach((txt, i) => {
  for (const m of txt.matchAll(/^\s*(\d{2,6})\s+(\S.*?)\s*$/gm)) {
    const [, num, label] = m;
    if (!accounts[num] && /[A-Za-zÀ-ÿ]{3}/.test(label)) accounts[num] = { label: label.replace(/\s+/g, " "), page: i + 1 };
  }
});
const kept = Object.keys(accounts).sort();
const dropped: string[] = [];
const result = {
  source: docName,
  extractedAt: new Date().toISOString(),
  accounts: kept.map((n) => ({ number: n, label: accounts[n].label, page: accounts[n].page })),
};
fs.writeFileSync(out, JSON.stringify(result, null, 1));
console.log(`${kept.length} comptes écrits dans ${out}; écartés (sans parent): ${dropped.join(", ") || "aucun"}`);
