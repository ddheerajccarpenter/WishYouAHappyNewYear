import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const cfAssetsDir = path.join(root, ".cloudflare/output/v1/workers/default/assets");
const cfWorkerFile = path.join(root, ".cloudflare/output/v1/workers/default/bundle/index.js");
const distDir = path.join(root, "dist");

if (!fs.existsSync(cfAssetsDir) || !fs.existsSync(cfWorkerFile)) {
  throw new Error("Missing built Cloudflare Worker/assets output. Run `vite build` first.");
}

fs.rmSync(distDir, { recursive: true, force: true });
fs.cpSync(cfAssetsDir, distDir, { recursive: true });
fs.copyFileSync(cfWorkerFile, path.join(distDir, "_worker.js"));

const routesConfig = {
  version: 1,
  include: ["/*"],
  exclude: ["/assets/*", "/draco/*", "/fonts/*", "/models/*", "/favicon.svg", "/robots.txt"],
};
fs.writeFileSync(path.join(distDir, "_routes.json"), `${JSON.stringify(routesConfig, null, 2)}\n`, "utf8");

console.log("[build:pages] Prepared dist/ with static assets, _worker.js, and _routes.json.");
