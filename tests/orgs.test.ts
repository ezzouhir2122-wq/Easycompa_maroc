import { describe, it, expect, beforeAll } from "vitest";
import { prisma } from "@/lib/db";
import { createTrainingOrg, findByAccessCode, issueAccessCode, GUEST_DOMAIN, MAX_ORGS_PER_USER } from "@/lib/orgs";
import { checkPassword } from "@/lib/auth";

let demoUser: string, demoOrg: string;
beforeAll(async () => {
  demoOrg = (await prisma.organization.create({ data: { name: "Démo partagée", isDemo: true } })).id;
  demoUser = (await prisma.user.create({ data: { email: "demo-orgs@test.ma", name: "Démo", passwordHash: "x:y" } })).id;
  await prisma.membership.create({ data: { userId: demoUser, orgId: demoOrg, role: "ACCOUNTANT" } });
});
const create = (o: Parameters<typeof createTrainingOrg>[1]) => prisma.$transaction((tx) => createTrainingOrg(tx, o));

describe("entreprises d'entraînement", () => {
  it("depuis le compte démo partagé : espace personnel privé, journaux et exercice créés", async () => {
    const r = await create({ userId: demoUser, guestFrom: demoUser, name: "SARL Atlas", year: 2026 });
    expect(r.userId).not.toBe(demoUser);
    const guest = await prisma.user.findUniqueOrThrow({ where: { id: r.userId }, include: { memberships: true } });
    expect(guest.email.endsWith("@" + GUEST_DOMAIN)).toBe(true);
    expect(checkPassword("", guest.passwordHash) || checkPassword("!", guest.passwordHash)).toBe(false); // aucun mot de passe possible
    expect(guest.memberships.map((m) => [m.orgId, m.role]).sort()).toEqual([[demoOrg, "ACCOUNTANT"], [r.orgId, "ADMIN"]].sort());
    // Le compte démo partagé ne voit pas l'entreprise du stagiaire.
    expect(await prisma.membership.count({ where: { userId: demoUser, orgId: r.orgId } })).toBe(0);
    expect((await prisma.journal.findMany({ where: { orgId: r.orgId } })).map((j) => j.code).sort()).toEqual(["ACH", "BQ", "CAI", "OD", "VTE"]);
    const fy = await prisma.fiscalYear.findUniqueOrThrow({ where: { id: r.fiscalYearId } });
    expect([fy.label, fy.status, fy.startDate.toISOString().slice(0, 10), fy.endDate.toISOString().slice(0, 10)]).toEqual(["2026", "OPEN", "2026-01-01", "2026-12-31"]);
  });

  it("code d'accès : retrouve l'espace, refuse un mauvais code, l'ancien code expire", async () => {
    const r = await create({ userId: demoUser, guestFrom: demoUser, name: "SARL Code", year: 2026 });
    expect(r.accessCode).toMatch(/^[A-Z2-9]{6}-[A-Z2-9]{5}-[A-Z2-9]{5}$/);
    expect((await findByAccessCode(prisma, r.accessCode!))?.id).toBe(r.userId);
    expect((await findByAccessCode(prisma, " " + r.accessCode!.toLowerCase().replace(/-/g, " ") + " "))?.id).toBe(r.userId); // saisie tolérante
    expect(await findByAccessCode(prisma, r.accessCode!.slice(0, -1) + (r.accessCode!.endsWith("A") ? "B" : "A"))).toBeNull();
    expect(await findByAccessCode(prisma, "court")).toBeNull();
    const nouveau = await prisma.$transaction((tx) => issueAccessCode(tx, r.userId));
    expect(await findByAccessCode(prisma, r.accessCode!)).toBeNull();
    expect((await findByAccessCode(prisma, nouveau))?.id).toBe(r.userId);
  });

  it("avec une session : même utilisateur, limite d'entreprises respectée", async () => {
    const u = (await prisma.user.create({ data: { email: "limite@test.ma", name: "L", passwordHash: "x:y" } })).id;
    for (let i = 0; i < MAX_ORGS_PER_USER; i++) expect((await create({ userId: u, name: `E${i}`, year: 2026 })).userId).toBe(u);
    await expect(create({ userId: u, name: "Une de trop", year: 2026 })).rejects.toThrow(/Limite/);
  });
});
