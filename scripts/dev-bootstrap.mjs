import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const root = process.cwd();
const envPath = path.join(root, ".env");
const devVarsPath = path.join(root, ".dev.vars");

function parseEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const out = {};
  for (const rawLine of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

// 1. Sync Worker runtime secrets from `.env` -> `.dev.vars` for `cf dev`
const envVars = parseEnvFile(envPath);
const resolvedSupabaseUrl = envVars.SUPABASE_URL || envVars.VITE_SUPABASE_URL;
const mergedVars = {
  ...envVars,
  ...(resolvedSupabaseUrl ? { SUPABASE_URL: resolvedSupabaseUrl } : {}),
};
const secretKeys = [
  "SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "TOKEN_PEPPER",
  "ADMIN_EMAIL",
  "ADMIN_PASSCODE",
];
const devVarsLines = secretKeys
  .filter((k) => Boolean(mergedVars[k]))
  .map((k) => `${k}=${mergedVars[k]}`);

if (devVarsLines.length > 0) {
  fs.writeFileSync(devVarsPath, `${devVarsLines.join("\n")}\n`, "utf8");
}

// 2. Apply local gitignored SQL migrations onto Miniflare D1 SQLite files if present
const migrationsDir = path.join(root, "migrations");
const d1StateDir = path.join(root, ".cloudflare/state/v3/d1/miniflare-D1DatabaseObject");
if (fs.existsSync(migrationsDir) && fs.existsSync(d1StateDir)) {
  const sqlFiles = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  const sqliteFiles = fs
    .readdirSync(d1StateDir)
    .filter((f) => f.endsWith(".sqlite") && !f.startsWith("metadata"));

  for (const sqliteFile of sqliteFiles) {
    const dbPath = path.join(d1StateDir, sqliteFile);
    for (const sqlFile of sqlFiles) {
      const sqlContent = fs.readFileSync(path.join(migrationsDir, sqlFile), "utf8");
      execFileSync("sqlite3", [dbPath], { input: sqlContent });
    }
  }
  if (sqliteFiles.length > 0 && sqlFiles.length > 0) {
    console.log(`[db:bootstrap] Applied ${sqlFiles.length} local migration(s) to ${sqliteFiles.length} D1 sqlite file(s).`);
  }
}
