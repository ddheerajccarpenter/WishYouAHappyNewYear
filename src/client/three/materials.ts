import * as THREE from "three";
import type { CapsuleCustomization } from "../../shared/customization";

export type CapsuleMaterialKey = CapsuleCustomization["material"];
export type PlatformKey = CapsuleCustomization["environment"]["platform"];

export interface CapsuleMaterialBank {
  primary: Record<CapsuleMaterialKey, THREE.MeshPhysicalMaterial>;
  trimGold: THREE.MeshPhysicalMaterial;
  trimSilver: THREE.MeshPhysicalMaterial;
  innerGlow: THREE.MeshStandardMaterial;
  platforms: Record<Exclude<PlatformKey, "none">, THREE.MeshStandardMaterial>;
  dispose: () => void;
}

export function createCapsuleMaterialBank(): CapsuleMaterialBank {
  const primary: Record<CapsuleMaterialKey, THREE.MeshPhysicalMaterial> = {
    gold: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#D4AE61"),
      metalness: 0.92,
      roughness: 0.22,
      clearcoat: 0.35,
      clearcoatRoughness: 0.18,
    }),
    silver: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#C7CCD6"),
      metalness: 0.9,
      roughness: 0.24,
      clearcoat: 0.28,
      clearcoatRoughness: 0.2,
    }),
    charcoal: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#1E222B"),
      metalness: 0.45,
      roughness: 0.48,
      clearcoat: 0.15,
    }),
    // Single-pass physical clearcoat glass (avoids costly full-scene transmission double-render passes)
    glass: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#F4EFE3"),
      metalness: 0.08,
      roughness: 0.07,
      transparent: true,
      opacity: 0.36,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.85,
      depthWrite: false,
    }),
    ceramic: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#EFE8DA"),
      metalness: 0.04,
      roughness: 0.32,
      clearcoat: 0.48,
      clearcoatRoughness: 0.2,
    }),
  };

  const trimGold = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#DFBF7D"),
    metalness: 0.94,
    roughness: 0.2,
    clearcoat: 0.3,
  });

  const trimSilver = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#B8BDC7"),
    metalness: 0.88,
    roughness: 0.26,
  });

  const innerGlow = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#F6DFA8"),
    emissive: new THREE.Color("#C89B45"),
    emissiveIntensity: 1.25,
    roughness: 0.25,
    metalness: 0.2,
  });

  const platforms: Record<Exclude<PlatformKey, "none">, THREE.MeshStandardMaterial> = {
    obsidian_plinth: new THREE.MeshStandardMaterial({
      color: new THREE.Color("#13161D"),
      metalness: 0.35,
      roughness: 0.62,
    }),
    brushed_brass: new THREE.MeshStandardMaterial({
      color: new THREE.Color("#8D6E33"),
      metalness: 0.85,
      roughness: 0.32,
    }),
    ivory_marble: new THREE.MeshStandardMaterial({
      color: new THREE.Color("#E8DFCF"),
      metalness: 0.05,
      roughness: 0.42,
    }),
  };

  return {
    primary,
    trimGold,
    trimSilver,
    innerGlow,
    platforms,
    dispose: () => {
      Object.values(primary).forEach((m) => m.dispose());
      trimGold.dispose();
      trimSilver.dispose();
      innerGlow.dispose();
      Object.values(platforms).forEach((m) => m.dispose());
    },
  };
}

export function createPlaqueTexture(
  headline: string,
  subline: string,
  yearText: string,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "#12151C";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = "#C8A25A";
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

    ctx.strokeStyle = "rgba(200, 162, 90, 0.35)";
    ctx.lineWidth = 1;
    ctx.strokeRect(18, 18, canvas.width - 36, canvas.height - 36);

    ctx.fillStyle = "#DFBF7D";
    ctx.font = "600 18px ui-monospace, Menlo, monospace";
    ctx.textAlign = "center";
    ctx.fillText(yearText || "2026 -> 2027", canvas.width / 2, 54);

    ctx.fillStyle = "#F5F0E7";
    ctx.font = "600 32px Georgia, serif";
    ctx.fillText((headline || "Time Capsule").slice(0, 26), canvas.width / 2, 104);

    ctx.fillStyle = "#B8BDC7";
    ctx.font = "400 18px system-ui, -apple-system, sans-serif";
    ctx.fillText((subline || "").slice(0, 42), canvas.width / 2, 146);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export function createSoftSparkTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, "rgba(255, 245, 214, 1)");
    grad.addColorStop(0.35, "rgba(224, 194, 132, 0.72)");
    grad.addColorStop(1, "rgba(224, 194, 132, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
