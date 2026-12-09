/**
 * Write sql/2026-12-10_cron.filled.sql from BACKEND_URL + CRON_SECRET (.env).
 * Usage:
 *   BACKEND_URL=https://YOUR.onrender.com node --env-file=.env scripts/fill-cron-sql.mjs
 * Then paste the filled file into the Supabase SQL editor.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const url = (process.env.BACKEND_URL ?? "").replace(/\/$/, "");
const secret = process.env.CRON_SECRET ?? "";
if (!url.startsWith("https://")) {
  console.error("Set BACKEND_URL=https://….onrender.com");
  process.exit(1);
}
if (secret.length < 32) {
  console.error("CRON_SECRET missing or too short in .env");
  process.exit(1);
}

const tpl = readFileSync(join(root, "sql/2026-12-10_cron.sql"), "utf8");
const filled = tpl
  .replaceAll("<BACKEND_URL>", url)
  .replaceAll("<CRON_SECRET>", secret.replace(/'/g, "''"));
const out = join(root, "sql/2026-12-10_cron.filled.sql");
writeFileSync(out, filled);
console.log("wrote", out);
console.log("Paste into Supabase SQL editor, then: select jobname, schedule from cron.job;");
