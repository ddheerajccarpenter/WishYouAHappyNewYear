import fs from "node:fs";
import path from "node:path";
import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

function readLocalMigrations(): string {
  const dir = path.resolve(process.cwd(), "migrations");
  if (!fs.existsSync(dir)) return "";
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((f) => fs.readFileSync(path.join(dir, f), "utf8"))
    .join("\n;\n");
}

export default defineConfig({
  plugins: [
    cloudflareTest({
      config: true,
      miniflare: {
        bindings: {
          APP_ENV: "development",
          DISABLE_SUPABASE: "true",
          TOKEN_PEPPER: "test-pepper-value",
          ADMIN_EMAIL: "dheeraj@carpenter.com",
          ADMIN_PASSCODE: "dheerajcarpenter@c",
          TEST_SCHEMA_SQL: readLocalMigrations(),
        },
      },
    }),
  ],
});
