// Lance une commande avec DATABASE_URL = PG_DIRECT_URL (lue dans .env), sans toucher à la base SQLite locale.
import fs from "node:fs";
import { execSync } from "node:child_process";
const env = Object.fromEntries(fs.readFileSync(".env", "utf8").split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, "")]; }));
const url = process.env.PG_DIRECT_URL || env.PG_DIRECT_URL;
if (!/^postgres(ql)?:\/\//.test(url ?? "")) { console.error("PG_DIRECT_URL absente ou invalide dans .env"); process.exit(1); }
execSync("node scripts/pg-schema.mjs", { stdio: "inherit" });
for (const c of process.argv.slice(2)) execSync(c, { stdio: "inherit", env: { ...process.env, DATABASE_URL: url } });
