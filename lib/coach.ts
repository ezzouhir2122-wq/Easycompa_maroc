// Compta Coach : réponses sourcées, déterministes ; l'IA (si configurée) ne fait que reformuler/traduire à partir des passages fournis.
import { prisma } from "./db";
import { COMPARISONS } from "./fiches";
import { fmt, parseMad } from "./money";

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export interface CoachAnswer { answer: string; sources: string[]; uncertain: boolean }

const FAQ: { kw: RegExp; answer: string; src: string }[] = [
  { kw: /pourquoi.*fournisseur.*(credit|crédit)|fournisseur.*credite/, answer: "Le compte 4411 « Fournisseurs » est un compte de passif (une dette). Quand on achète à crédit, la dette augmente, et un compte de passif augmente au crédit. Le fournisseur est donc crédité ; il sera débité lors du paiement.", src: "Règle de fonctionnement des comptes de passif (fiche 4411, rédaction EasyCompta à valider)" },
  { kw: /(difference|différence).*(charge).*(immobilisation)|charge.*ou.*immobilisation/, answer: "Une charge (classe 6) est consommée dans l'exercice et réduit le résultat. Une immobilisation (classe 2) est un bien durable utilisé plusieurs exercices : elle reste à l'actif et se déprécie par amortissement (D 6193 / C 28xx). Les seuils de capitalisation éventuels dépendent de la politique de l'entreprise et des textes : à vérifier.", src: "Plan comptable : classes 2 et 6 ; comparaison « Charges et immobilisations »" },
  { kw: /ordinateur|materiel informatique|matériel informatique/, answer: "Un ordinateur est en principe une immobilisation corporelle : compte 2355 « Matériel informatique », avec la TVA récupérable sur immobilisations (34551). Contrepartie : 5141 (banque), 5161 (caisse) ou 4481 (dettes sur acquisitions d'immobilisations) si à crédit. Exemple : D 2355 6 000 + D 34551 1 200 / C 5141 7 200.", src: "Plan comptable : 2355 (web p.4), 34551" },
  { kw: /tva.*(debit|débit)|pourquoi.*tva/, answer: "Sur un achat, la TVA payée au fournisseur est une créance sur l'État (récupérable) : compte 34552 (charges) ou 34551 (immobilisations), un compte d'actif qui augmente au débit. Sur une vente, la TVA facturée est une dette (4455), créditée. Si la TVA n'est pas récupérable, elle s'ajoute au coût de l'achat.", src: "Fiches 34552, 34551, 4455 (rédaction EasyCompta à valider)" },
  { kw: /exercice similaire|donne.*exercice|un exercice/, answer: "Rendez-vous dans le menu « Exercices », choisissez un niveau et un chapitre, puis « Générer » : l'énoncé est chiffré et la correction détaillée s'affiche après votre réponse.", src: "Module Exercices" },
  { kw: /compte.*(credit|crédit).*(client)|pourquoi.*client/, answer: "Le compte 3421 « Clients » est un compte d'actif (créance). Il est débité à la facture (la créance augmente) et crédité à l'encaissement.", src: "Fiche 3421" },
];

export async function coachAnswer(msg: string): Promise<CoachAnswer> {
  const t = norm(msg); const sources: string[] = [];
  // 1) correction d'écriture : « débit 6111 5000 crédit 4411 6000 »
  const entries = [...msg.matchAll(/(d[ée]bit|cr[ée]dit|\bD\b|\bC\b)\s*:?\s*(\d{3,6})\s*:?\s*([\d\s.,]+)?/gi)];
  if (/corrig|verifi|vérifi/.test(t) && entries.length >= 2) {
    let d = 0, c = 0; const lines: string[] = [];
    for (const m of entries) {
      const debit = /^d/i.test(m[1]); let amt = 0; try { amt = m[3] ? parseMad(m[3].trim()) : 0; } catch { /* ignoré */ }
      const a = await prisma.account.findUnique({ where: { number: m[2] } });
      lines.push(`${debit ? "Débit" : "Crédit"} ${m[2]} ${a ? a.label : "⚠ compte absent du référentiel"} : ${amt ? fmt(amt) + " DH" : "montant non lu"}`); if (debit) d += amt; else c += amt;
    }
    return { answer: `Voici ce que j'ai lu :\n${lines.join("\n")}\nTotal débit ${fmt(d)} / crédit ${fmt(c)} : ${d === c && d > 0 ? "l'écriture est équilibrée ✔" : "⚠ l'écriture n'est pas équilibrée"}.\nJe contrôle l'existence des comptes et l'équilibre ; le choix des comptes se vérifie avec l'Assistant comptable ou un exercice corrigé.`, sources: ["Référentiel des comptes de l'application"], uncertain: true };
  }
  // 2) numéro de compte
  const num = msg.match(/\b(\d{3,6})\b/);
  if (num) {
    const a = await prisma.account.findUnique({ where: { number: num[1] } });
    if (a) {
      const ex = JSON.parse(a.examples ?? "[]") as string[]; const pdf = a.verification.startsWith("NUMERO_CONFIRME_PDF");
      return { answer: `**${a.number} — ${a.label}**\nNature : ${a.nature} ; solde habituel : ${a.normalBalance}.\nAu débit : ${a.debitFunction}\nAu crédit : ${a.creditFunction}${ex.length ? "\nExemples : " + ex.join(" ") : ""}${a.fichStatus === "GENERIQUE" ? "\n(Fiche générique par classe : aucune fiche détaillée pour ce compte.)" : ""}`, sources: [`Plan comptable (copie web) p.${a.sourcePage}`, pdf ? `Numéro retrouvé dans Le CGNC_MAROCAINE.pdf (${a.verification.split(":")[1]})` : "Numéro NON retrouvé dans le PDF fourni"], uncertain: a.fichStatus !== "PDF_OFFICIEL" };
    }
    return { answer: `Le compte ${num[1]} n'existe pas dans le référentiel chargé. Je ne l'invente pas : vérifiez le numéro dans le plan comptable.`, sources: [], uncertain: true };
  }
  // 3) comparaisons et FAQ
  for (const c of COMPARISONS) if (c.title.split(/ et /).every((n) => t.includes(n.toLowerCase()))) return { answer: c.text, sources: ["Comparaison pédagogique du Plan comptable (rédaction à valider)"], uncertain: true };
  for (const f of FAQ) if (f.kw.test(t)) return { answer: f.answer, sources: [f.src], uncertain: true };
  // 4) recherche par mot-clé dans les libellés
  const words = t.split(/[^a-z0-9]+/).filter((w) => w.length > 3);
  if (words.length) {
    const rows = await prisma.account.findMany({ where: { postable: true }, select: { number: true, label: true } });
    const hits = rows.filter((r) => words.some((w) => norm(r.label).includes(w))).slice(0, 6);
    if (hits.length) return { answer: `Je n'ai pas de réponse rédigée à cette question, mais ces comptes y ressemblent :\n${hits.map((h) => `• ${h.number} ${h.label}`).join("\n")}\nDemandez « Explique-moi le compte <numéro> » pour la fiche.`, sources: ["Plan comptable (recherche par mots-clés)"], uncertain: true };
  }
  return { answer: "Je ne sais pas répondre avec certitude. Essayez : « Explique-moi le compte 5141 », « Quel compte utiliser pour un ordinateur ? » ou « Pourquoi le fournisseur est-il crédité ? ».", sources: [], uncertain: true };
}
