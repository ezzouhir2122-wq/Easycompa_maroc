// Dérive le schéma PostgreSQL (prisma/schema.postgres.prisma) du schéma SQLite de développement.
// Usage : node scripts/pg-schema.mjs   (aussi appelé par `npm run build` si DATABASE_URL est postgres)
import fs from "node:fs";
const src = fs.readFileSync("prisma/schema.prisma", "utf8");
const out = src.replace('provider = "sqlite"', 'provider = "postgresql"');
if (out === src) throw new Error("provider sqlite introuvable dans prisma/schema.prisma");
fs.writeFileSync("prisma/schema.postgres.prisma", out);
console.log("prisma/schema.postgres.prisma généré");
