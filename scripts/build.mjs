// Build : PostgreSQL si DATABASE_URL est une URL postgres (Vercel), SQLite sinon (développement).
import { execSync } from "node:child_process";
const pg = /^postgres(ql)?:\/\//.test(process.env.DATABASE_URL ?? "");
const run = (c) => execSync(c, { stdio: "inherit" });
if (pg) { run("node scripts/pg-schema.mjs"); run("npx prisma generate --schema prisma/schema.postgres.prisma"); }
else run("npx prisma generate");
run("npx next build");
