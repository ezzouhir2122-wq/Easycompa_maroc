import { execSync } from "node:child_process";
import fs from "node:fs";
// Base SQLite dédiée aux tests, recréée à chaque exécution (aucun effet sur dev.db).
export default function setup() {
  const f = "prisma/test.db";
  for (const x of [f, f + "-journal"]) if (fs.existsSync(x)) fs.rmSync(x);
  execSync("npx prisma db push --skip-generate --accept-data-loss", { stdio: "pipe", env: { ...process.env, DATABASE_URL: "file:./test.db" } });
}
