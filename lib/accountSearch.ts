// Recherche dans le plan comptable : par numéro, par intitulé, ou par description (« achat d'un ordinateur » → 2355).
export interface SearchRow { number: string; label: string; debitFunction: string | null; creditFunction: string | null; examples: string | null; fichStatus: string }

const strip = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const STOP = new Set("de des du la le les un une et au aux en pour par sur avec dans est son sa ses compte comptes quel quelle on je payer paye payee regler regle".split(" "));
// Mots utiles, singulier approximatif (« banques » → « banque »).
export const words = (q: string) => strip(q).split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !STOP.has(w)).map((w) => (w.length > 3 ? w.replace(/[sx]$/, "") : w));

// Mots du quotidien → termes du plan comptable (forme sans accents, singulier).
const SYN: Record<string, string[]> = {
  achat: ["acqui"], acheter: ["achat", "acqui"], ordinateur: ["informatique"], pc: ["informatique"], voiture: ["vehicule"], camion: ["vehicule"],
  salaire: ["remuneration"], paie: ["remuneration"], loyer: ["location"], vendre: ["vente"], bancaire: ["credit", "banque"],
  cheque: ["banque"], espece: ["caisse"], pret: ["emprunt"],
};
// Correspondance en début de mot : « caisse » ne doit pas trouver « encaisser ».
const has = (text: string, w: string) => [w, ...(SYN[w] ?? [])].some((s) => text.includes(" " + s));
// Texte normalisé, mots séparés par des espaces, précédé d'un espace pour le test de début de mot.
const norm = (s: string) => " " + strip(s).replace(/[^a-z0-9]+/g, " ");

export function searchAccounts<T extends SearchRow>(rows: T[], q: string): T[] {
  q = q.trim();
  if (!q) return rows;
  if (/^\d+$/.test(q)) return rows.filter((r) => r.number.startsWith(q));
  const ws = words(q);
  if (!ws.length) return [];
  const docs = rows.map((r) => ({
    r, label: norm(r.label),
    // Le texte générique par classe ne décrit pas le compte : seules les fiches rédigées comptent.
    fiche: r.fichStatus === "GENERIQUE" ? "" : norm(`${r.debitFunction} ${r.creditFunction} ${r.examples}`),
  }));
  // Rareté du mot : « ordinateur » (1 compte) pèse plus que « achat » (des dizaines).
  const idf = ws.map((w) => Math.log(1 + docs.length / Math.max(1, docs.filter((d) => has(d.label, w) || has(d.fiche, w)).length)));
  const scored = docs.map(({ r, label, fiche }) => {
    let hits = 0, score = 0, inLabel = 0;
    ws.forEach((w, i) => { if (has(label, w)) { hits++; inLabel++; score += 2 * idf[i]; } else if (has(fiche, w)) { hits++; score += idf[i]; } });
    return { r, all: inLabel === ws.length, hits, score };
  });
  return scored.filter((s) => s.hits > 0)
    .sort((a, b) => Number(b.all) - Number(a.all) || b.hits - a.hits || b.score - a.score || a.r.number.length - b.r.number.length || a.r.number.localeCompare(b.r.number))
    .map((s) => s.r);
}
