// Interprétation déterministe du français courant (sans IA). L'IA, si configurée, ne fait que proposer des paramètres ; le moteur recalcule tout.
import { parseMad } from "../money";
import { VAT_RATE_CHOICES, type Params, type Settle } from "./ops";

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export interface Parsed { params: Params | null; recognized: string[] }

export function parseOperation(text: string): Parsed {
  const t = norm(text);
  const rec: string[] = [];
  const has = (re: RegExp) => re.test(t);
  let kind = "";
  const p: Partial<Params> = {};

  if (has(/declaration de tva|liquidation de la tva/)) kind = "declaration_tva";
  else if (has(/(paiement|reglement|versement).{0,20}tva/)) kind = "paiement_tva";
  else if (has(/remboursement.{0,25}(emprunt|pret|credit)|rembourse.{0,25}(emprunt|pret)/)) kind = "remboursement_emprunt";
  else if (has(/interets?\b/)) kind = "interets_emprunt";
  else if (has(/emprunt|pret bancaire|credit bancaire/)) kind = "emprunt_recu";
  else if (has(/caution|depot de garantie|cautionnement/)) kind = "caution_versee";
  else if (has(/apport.{0,15}capital|capital social|liberation du capital|augmentation de capital/)) kind = "apport_capital";
  else if (has(/amortissement|dotation/)) kind = "amortissement";
  else if (has(/avance.{0,20}(personnel|salarie)/)) kind = "avance_personnel";
  else if (has(/paiement.{0,15}salaires?|verse.{0,10}salaires?/)) kind = "paiement_salaires";
  else if (has(/charges? sociales? patronales?|part patronale/)) kind = "charges_sociales_patronales";
  else if (has(/salaires?|paie\b/)) kind = "salaires";
  else if (has(/(caisse).{0,25}(vers|a la|en) banque|depot.{0,15}banque|verse.{0,20}en banque/)) kind = "virement_caisse_banque";
  else if (has(/(banque).{0,25}(vers|a la|en) caisse|retrait/)) kind = "virement_banque_caisse";
  else if (has(/avoir.{0,15}client|remise.{0,15}(accordee|client)|reduction commerciale|rabais accorde/)) kind = "avoir_client";
  else if (has(/retour.{0,20}fournisseur|avoir.{0,20}fournisseur|rabais obtenu|remise obtenue|(avoir|remise|rabais).{0,25}(recu|obtenu)/)) kind = "remise_obtenue";
  else if (has(/encaissement|encaisse|client.{0,20}(regle|paie|verse)|regle.{0,15}client|reglement.{0,15}client/)) kind = "encaissement_client";
  else if (has(/(reglement|paiement|regle|paye|payer).{0,25}fournisseur/)) kind = "paiement_fournisseur";
  else if (has(/\bvente|\bvendu|\bvend\b/)) kind = has(/prestation|service/) ? "prestation_services" : has(/produits? finis?/) ? "vente_produits_finis" : "vente_marchandises";
  else if (has(/\bachat|\bachete|\bacquisition/)) {
    if (has(/ordinateur|\bpc\b|laptop|informatique|imprimante|serveur/)) { kind = "achat_immobilisation"; p.assetType = "informatique"; }
    else if (has(/camion|voiture|vehicule|utilitaire/)) { kind = "achat_immobilisation"; p.assetType = "transport"; }
    else if (has(/machine|outillage/)) { kind = "achat_immobilisation"; p.assetType = "outillage"; }
    else if (has(/mobilier|meuble/)) { kind = "achat_immobilisation"; p.assetType = "mobilier"; }
    else if (has(/immobilisation|batiment|construction|local\b/)) kind = "achat_immobilisation";
    else if (has(/matieres? premieres?/)) kind = "achat_matieres_premieres";
    else if (has(/fournitures?/)) kind = "achat_fournitures_bureau";
    else kind = "achat_marchandises";
  } else if (has(/loyer|location/)) { kind = "achat_charge"; p.chargeType = "loyer"; }
  else if (has(/electricite|\beau\b|lydec|redal|onee|amendis/)) { kind = "achat_charge"; p.chargeType = "electricite_eau"; }
  else if (has(/assurance/)) { kind = "achat_charge"; p.chargeType = "assurance"; }
  else if (has(/telephone|internet|maroc telecom|inwi|orange/)) { kind = "achat_charge"; p.chargeType = "telephone"; }
  else if (has(/honoraires?/)) { kind = "achat_charge"; p.chargeType = "honoraires"; }
  else if (has(/publicite/)) { kind = "achat_charge"; p.chargeType = "publicite"; }
  else if (has(/entretien|reparation/)) { kind = "achat_charge"; p.chargeType = "entretien"; }
  else if (has(/transport/)) { kind = "achat_charge"; p.chargeType = "transport"; }
  else if (has(/paiement|reglement/)) kind = "paiement_fournisseur";
  if (!kind) return { params: null, recognized: [] };
  rec.push(`nature → ${kind}`);

  const am = t.match(/(\d{1,3}(?:[ .\u00a0]\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(?:dh|mad|dirhams?)/);
  if (am) { try { p.amount = parseMad(am[1].replace(/(\d)\.(\d{3})(?!\d)/g, "$1$2")); rec.push(`montant → ${am[1]}`); } catch { /* question posée */ } }
  if (has(/\bttc\b|toutes taxes/)) { p.amountType = "TTC"; rec.push("TTC"); } else if (has(/\bht\b|hors taxes?/)) { p.amountType = "HT"; rec.push("HT"); }
  const v = t.match(/tva\s*(?:de|a|:)?\s*(\d+(?:[.,]\d+)?)\s*%/) ?? t.match(/(\d+(?:[.,]\d+)?)\s*%\s*(?:de\s*)?tva/);
  if (v) {
    const r = Number(v[1].replace(",", "."));
    // Taux hors 20/10/0 (ex. ancien 7 % ou 14 %) : ignoré, la question du taux sera posée.
    if (VAT_RATE_CHOICES.includes(r)) { p.vatRate = r; rec.push(`TVA ${r} %`); } else rec.push(`TVA ${r} % ignorée (taux en vigueur : 20 % ou 10 %)`);
  }
  else if (has(/sans tva|exonere|hors tva/)) { p.vatRate = 0; rec.push("sans TVA"); }
  if (has(/non recuperable|tva non deductible/)) p.vatDeductible = false;
  const settle: [RegExp, Settle][] = [[/a credit|sur credit|a terme/, "CREDIT"], [/effet|traite|lettre de change/, "EFFET"], [/especes|espece|caisse|cash|liquide/, "CAISSE"], [/banque|bancaire|virement|cheque|carte|compte courant/, "BANQUE"]];
  for (const [re, s] of settle) if (has(re)) { p.settlement = s; rec.push(`règlement → ${s}`); break; }
  const rf = text.match(/(?:facture|fact\.?|piece|pièce|bon|r[ée]f(?:[ée]rence)?)\s*(?:n[°o]\s*)?:?\s*([A-Za-z]{0,4}[-/]?\d[\w/-]*)/i);
  if (rf) { p.reference = rf[1]; rec.push(`pièce → ${rf[1]}`); }
  const d1 = t.match(/(\d{4})-(\d{2})-(\d{2})/), d2 = t.match(/\b(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})\b/);
  if (d1) p.date = d1[0]; else if (d2) p.date = `${d2[3]}-${d2[2].padStart(2, "0")}-${d2[1].padStart(2, "0")}`;
  if (p.date) rec.push(`date → ${p.date}`);
  p.label = text.trim().slice(0, 120);
  return { params: { kind, ...p } as Params, recognized: rec };
}
