/**
 * Optional local asset verification script for Sketchfab GLB exports.
 * Checks presence and valid GLB binary headers for `fire-in-the-sky.glb` and `chain-spear.glb`.
 */
import fs from "node:fs";
import path from "node:path";

const MODELS_DIR = path.resolve(process.cwd(), "public/models");
const EXPECTED = ["fire-in-the-sky.glb", "chain-spear.glb"];

for (const filename of EXPECTED) {
  const fullPath = path.join(MODELS_DIR, filename);
  if (!fs.existsSync(fullPath)) {
    console.log(`[MISSING] ${filename} -> place exported GLB at public/models/${filename}`);
    continue;
  }
  const buf = fs.readFileSync(fullPath);
  const magic = buf.length >= 4 ? buf.readUInt32LE(0) : 0;
  const mb = (buf.byteLength / (1024 * 1024)).toFixed(2);
  const isGlb = magic === 0x46546c67;
  console.log(`[${isGlb ? "OK" : "INVALID_HEADER"}] ${filename} (${mb} MB)`);
}
