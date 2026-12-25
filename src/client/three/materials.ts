import * as THREE from "three";
import type { CapsuleCustomization } from "../../shared/customization";
import {
  createFloorFalloffTexture,
  createKnurlBumpTexture,
  createLetterTexture,
} from "./textures";

export type CapsuleMaterialKey = CapsuleCustomization["material"];

export interface PrecisionMaterialBank {
  primary: Record<CapsuleMaterialKey, THREE.MeshPhysicalMaterial>;
  knurledCollar: THREE.MeshPhysicalMaterial;
  titaniumLip: THREE.MeshPhysicalMaterial;
  chamber01Glass: THREE.MeshPhysicalMaterial;
  chamber02SmokedGlass: THREE.MeshPhysicalMaterial;
  chamber03Quartz: THREE.MeshPhysicalMaterial;
  spineMetal: THREE.MeshStandardMaterial;
  bonePaper: THREE.MeshStandardMaterial;
  letterPaper: THREE.MeshStandardMaterial;
  wishScrollPaper: THREE.MeshStandardMaterial;
  vermilionWax: THREE.MeshPhysicalMaterial;
  wishFilament: THREE.MeshStandardMaterial;
  studioFloor: THREE.MeshStandardMaterial;
  shadowCatcher: THREE.ShadowMaterial;
  hitProxy: THREE.MeshBasicMaterial;
  dispose: () => void;
}

export function createPrecisionMaterialBank(isSoftwareGpu = false): PrecisionMaterialBank {
  const knurlBump = createKnurlBumpTexture();
  const letterTex = createLetterTexture();
  const floorAlpha = createFloorFalloffTexture();

  const primary: Record<CapsuleMaterialKey, THREE.MeshPhysicalMaterial> = {
    charcoal: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#1F2126"),
      metalness: 0.72,
      roughness: 0.38,
      clearcoat: 0.14,
      clearcoatRoughness: 0.32,
    }),
    silver: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#C4C2BA"),
      metalness: 0.85,
      roughness: 0.28,
      clearcoat: 0.18,
      clearcoatRoughness: 0.24,
    }),
    gold: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#BFA26B"),
      metalness: 0.82,
      roughness: 0.3,
      clearcoat: 0.16,
      clearcoatRoughness: 0.26,
    }),
    pine: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#22322B"),
      metalness: 0.68,
      roughness: 0.36,
      clearcoat: 0.22,
      clearcoatRoughness: 0.26,
    }),
    ceramic: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#E4E0D6"),
      metalness: 0.04,
      roughness: 0.36,
      clearcoat: 0.35,
      clearcoatRoughness: 0.22,
    }),
    glass: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#D4D7DF"),
      metalness: 0.1,
      roughness: 0.1,
      transparent: true,
      opacity: 0.5,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    }),
  };

  const knurledCollar = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#1C1E23"),
    metalness: 0.74,
    roughness: 0.42,
    bumpMap: knurlBump,
    bumpScale: 0.012,
    clearcoat: 0.1,
  });

  const titaniumLip = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#C9C6BE"),
    metalness: 0.85,
    roughness: 0.28,
    clearcoat: 0.16,
    clearcoatRoughness: 0.22,
  });

  const chamber01Glass = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#F6F6F8"),
    metalness: 0.0,
    roughness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.5,
    transparent: true,
    ...(isSoftwareGpu
      ? { opacity: 0.24, depthWrite: false }
      : {
          transmission: 0.86,
          ior: 1.48,
          thickness: 0.18,
          attenuationColor: new THREE.Color("#E9ECEF"),
          attenuationDistance: 1.8,
        }),
  });

  const chamber02SmokedGlass = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#282B33"),
    metalness: 0.04,
    roughness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.35,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });

  const chamber03Quartz = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#DFDDD5"),
    metalness: 0.0,
    roughness: 0.28,
    clearcoat: 0.7,
    clearcoatRoughness: 0.18,
    envMapIntensity: 1.1,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });

  const spineMetal = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#B4B1A9"),
    metalness: 0.84,
    roughness: 0.3,
  });

  const bonePaper = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#EDE9DF"),
    roughness: 0.88,
    metalness: 0.0,
  });

  const letterPaper = new THREE.MeshStandardMaterial({
    map: letterTex,
    roughness: 0.88,
    metalness: 0.0,
  });

  const wishScrollPaper = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#EFECE3"),
    roughness: 0.78,
    metalness: 0.0,
    transparent: true,
    opacity: 0.92,
  });

  const vermilionWax = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#D95D39"),
    emissive: new THREE.Color("#D95D39"),
    emissiveIntensity: 0.08,
    roughness: 0.24,
    metalness: 0.04,
    clearcoat: 0.68,
    clearcoatRoughness: 0.18,
  });

  const wishFilament = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#F5C37C"),
    emissive: new THREE.Color("#E89B45"),
    emissiveIntensity: 1.4,
    roughness: 0.25,
    metalness: 0.1,
  });

  const studioFloor = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#050608"),
    roughness: 0.78,
    metalness: 0.08,
    envMapIntensity: 0.4,
    alphaMap: floorAlpha,
    transparent: true,
    depthWrite: false,
  });

  const shadowCatcher = new THREE.ShadowMaterial({
    color: new THREE.Color("#000000"),
    opacity: 0.68,
  });

  const hitProxy = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    colorWrite: false,
  });

  return {
    primary,
    knurledCollar,
    titaniumLip,
    chamber01Glass,
    chamber02SmokedGlass,
    chamber03Quartz,
    spineMetal,
    bonePaper,
    letterPaper,
    wishScrollPaper,
    vermilionWax,
    wishFilament,
    studioFloor,
    shadowCatcher,
    hitProxy,
    dispose: () => {
      knurlBump.dispose();
      letterTex.dispose();
      floorAlpha.dispose();
      Object.values(primary).forEach((m) => m.dispose());
      knurledCollar.dispose();
      titaniumLip.dispose();
      chamber01Glass.dispose();
      chamber02SmokedGlass.dispose();
      chamber03Quartz.dispose();
      spineMetal.dispose();
      bonePaper.dispose();
      letterPaper.dispose();
      wishScrollPaper.dispose();
      vermilionWax.dispose();
      wishFilament.dispose();
      studioFloor.dispose();
      shadowCatcher.dispose();
      hitProxy.dispose();
    },
  };
}
