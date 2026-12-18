// Entreprises d'entraînement : chaque stagiaire peut créer sa propre entreprise pour pratiquer.
import { randomBytes, randomInt } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { audit, LedgerError } from "./ledger";
import { checkPassword, hashPassword } from "./auth";

export const DEFAULT_JOURNALS: [string, string][] = [["ACH", "Journal des achats"], ["VTE", "Journal des ventes"], ["BQ", "Journal de banque"], ["CAI", "Journal de caisse"], ["OD", "Opérations diverses"]];
// Domaine des comptes « espace personnel » : sans e-mail ni mot de passe ; cookie + code d'accès pour les retrouver.
export const GUEST_DOMAIN = "invite.easycompta.local";
export const MAX_ORGS_PER_USER = 10;

/**
 * Crée une entreprise (journaux + exercice ouvert) dont l'utilisateur est ADMIN.
 * guestFrom : id du compte démo partagé ; un espace personnel est alors créé pour que l'entreprise soit privée,
 * en gardant l'accès aux entreprises de ce compte (ex. Société Démo).
 */
export async function createTrainingOrg(tx: Prisma.TransactionClient, o: { userId: string; guestFrom?: string; name: string; year: number }) {
  let userId = o.userId; let accessCode: string | undefined;
  if (o.guestFrom) {
    // passwordHash "!" : aucun mot de passe ne peut correspondre (checkPassword exige "sel:hash").
    userId = (await tx.user.create({ data: { email: `invite-${randomBytes(8).toString("hex")}@${GUEST_DOMAIN}`, name: "Stagiaire", passwordHash: "!" } })).id;
    accessCode = await issueAccessCode(tx, userId);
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
  return { userId, orgId: org.id, fiscalYearId: fy.id, accessCode };
}

// Code d'accès « K7QM2P-9XRT4-HW3NA » : 6 caractères identifient l'espace, 10 servent de secret (seule son empreinte est stockée).
const ALPHA = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // sans 0/O, 1/I/L : lisible à l'oral et à l'écrit
const pick = (n: number) => Array.from({ length: n }, () => ALPHA[randomInt(ALPHA.length)]).join("");
const guestEmail = (id: string) => `invite-${id.toLowerCase()}@${GUEST_DOMAIN}`;

/** Donne un nouveau code d'accès à un espace personnel ; l'ancien code cesse de fonctionner. */
export async function issueAccessCode(tx: Prisma.TransactionClient, userId: string) {
  let id = pick(6);
  // Vérifier avant d'écrire : sur PostgreSQL, une erreur d'unicité annulerait toute la transaction.
  while (await tx.user.findUnique({ where: { email: guestEmail(id) } })) id = pick(6);
  const secret = pick(10);
  await tx.user.update({ where: { id: userId }, data: { email: guestEmail(id), passwordHash: hashPassword(secret) } });
  return `${id}-${secret.slice(0, 5)}-${secret.slice(5)}`;
}

/** Retrouve l'espace personnel d'un code (tirets, espaces et minuscules tolérés), ou null. */
export async function findByAccessCode(db: Prisma.TransactionClient, code: string) {
  const c = code.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (c.length !== 16) return null;
  const u = await db.user.findUnique({ where: { email: guestEmail(c.slice(0, 6)) } });
  return u && checkPassword(c.slice(6), u.passwordHash) ? u : null;
}
