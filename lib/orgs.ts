// Entreprises d'entraînement : chaque stagiaire peut créer sa propre entreprise pour pratiquer.
import { randomBytes } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { audit, LedgerError } from "./ledger";

export const DEFAULT_JOURNALS: [string, string][] = [["ACH", "Journal des achats"], ["VTE", "Journal des ventes"], ["BQ", "Journal de banque"], ["CAI", "Journal de caisse"], ["OD", "Opérations diverses"]];
// Domaine des comptes « espace personnel » : sans mot de passe, liés au navigateur par cookie.
export const GUEST_DOMAIN = "invite.easycompta.local";
export const MAX_ORGS_PER_USER = 10;

/**
 * Crée une entreprise (journaux + exercice ouvert) dont l'utilisateur est ADMIN.
 * guestFrom : id du compte démo partagé ; un espace personnel est alors créé pour que l'entreprise soit privée,
 * en gardant l'accès aux entreprises de ce compte (ex. Société Démo).
 */
export async function createTrainingOrg(tx: Prisma.TransactionClient, o: { userId: string; guestFrom?: string; name: string; year: number }) {
  let userId = o.userId;
  if (o.guestFrom) {
    // passwordHash "!" : aucun mot de passe ne peut correspondre (checkPassword exige "sel:hash").
    userId = (await tx.user.create({ data: { email: `invite-${randomBytes(8).toString("hex")}@${GUEST_DOMAIN}`, name: "Stagiaire", passwordHash: "!" } })).id;
    const ms = await tx.membership.findMany({ where: { userId: o.guestFrom } });
    if (ms.length) await tx.membership.createMany({ data: ms.map((m) => ({ userId, orgId: m.orgId, role: m.role })) });
  } else if ((await tx.membership.count({ where: { userId, role: "ADMIN", org: { isDemo: false } } })) >= MAX_ORGS_PER_USER) {
    throw new LedgerError(`Limite de ${MAX_ORGS_PER_USER} entreprises atteinte.`);
  }
  const org = await tx.organization.create({ data: { name: o.name, settings: JSON.stringify({ note: "Entreprise d'entraînement" }) } });
  await tx.membership.create({ data: { userId, orgId: org.id, role: "ADMIN" } });
  await tx.journal.createMany({ data: DEFAULT_JOURNALS.map(([code, label]) => ({ orgId: org.id, code, label })) });
  const fy = await tx.fiscalYear.create({ data: { orgId: org.id, label: String(o.year), startDate: new Date(`${o.year}-01-01`), endDate: new Date(`${o.year}-12-31`) } });
  await audit(tx, { userId, orgId: org.id }, "ORG_CREATED", "Organization", org.id, { name: o.name, year: o.year });
  return { userId, orgId: org.id, fiscalYearId: fy.id };
}
