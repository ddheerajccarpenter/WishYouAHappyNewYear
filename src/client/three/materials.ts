import * as THREE from "three";
import type { CapsuleCustomization } from "../../shared/customization";
import {
  createDegreeBevelTexture,
  createInnerLetterTexture,
  createKnurlBumpTexture,
  createLetterTexture,
  createRadialContactShadowTexture,
  createWaxSealReliefBump,
} from "./textures";

export type CapsuleMaterialKey = CapsuleCustomization["material"];

export interface PrecisionMaterialBank {
  primary: Record<CapsuleMaterialKey, THREE.MeshPhysicalMaterial>;
  knurledCollar: THREE.MeshPhysicalMaterial;
  titaniumDivider: THREE.MeshPhysicalMaterial;
  titaniumBevelTop: THREE.MeshPhysicalMaterial;
  titaniumRod: THREE.MeshStandardMaterial;
  champagneBrass: THREE.MeshPhysicalMaterial;
  opticalGlassOuter: THREE.MeshPhysicalMaterial;
  opticalGlassInner: THREE.MeshPhysicalMaterial;
  spineMetal: THREE.MeshStandardMaterial;
  bonePaper: THREE.MeshStandardMaterial;
  letterPaper: THREE.MeshStandardMaterial;
  innerLetterPaper: THREE.MeshStandardMaterial;
  envelopeFlapPaper: THREE.MeshStandardMaterial;
  cradleDark: THREE.MeshStandardMaterial;
  wishScrollPaper: THREE.MeshPhysicalMaterial;
  vermilionWax: THREE.MeshPhysicalMaterial;
  vermilionWaxFace: THREE.MeshPhysicalMaterial;
  vermilionRuby: THREE.MeshPhysicalMaterial;
  wishFilament: THREE.MeshStandardMaterial;
  horologicalStarGold: THREE.MeshPhysicalMaterial;
  wishRingGlow: THREE.MeshBasicMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  hitProxy: THREE.MeshBasicMaterial;
  dispose: () => void;
}

export function createPrecisionMaterialBank(): PrecisionMaterialBank {
  const knurlBump = createKnurlBumpTexture();
  const degreeBevelTex = createDegreeBevelTexture();
  const letterTex = createLetterTexture();
  const innerLetterTex = createInnerLetterTexture();
  const waxReliefBump = createWaxSealReliefBump();
  const contactShadowTex = createRadialContactShadowTexture();

  const primary: Record<CapsuleMaterialKey, THREE.MeshPhysicalMaterial> = {
    charcoal: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#1A1D24"),
      metalness: 0.82,
      roughness: 0.3,
      clearcoat: 0.24,
      clearcoatRoughness: 0.24,
    }),
    silver: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#C8C5BC"),
      metalness: 0.88,
      roughness: 0.24,
      clearcoat: 0.22,
      clearcoatRoughness: 0.2,
    }),
    gold: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#BFA26B"),
      metalness: 0.84,
      roughness: 0.28,
      clearcoat: 0.18,
      clearcoatRoughness: 0.22,
    }),
    pine: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#22322B"),
      metalness: 0.7,
      roughness: 0.34,
      clearcoat: 0.22,
      clearcoatRoughness: 0.24,
    }),
    ceramic: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#E4E0D6"),
      metalness: 0.05,
      roughness: 0.34,
      clearcoat: 0.38,
      clearcoatRoughness: 0.2,
    }),
    glass: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#D4D7DF"),
      metalness: 0.1,
      roughness: 0.08,
      transparent: true,
      opacity: 0.45,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    }),
  };

  const knurledCollar = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#1A1D24"),
    metalness: 0.8,
    roughness: 0.34,
    bumpMap: knurlBump,
    bumpScale: 0.014,
    clearcoat: 0.14,
  });

  const titaniumDivider = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#C8C5BC"),
    metalness: 0.9,
    roughness: 0.22,
    clearcoat: 0.25,
    clearcoatRoughness: 0.16,
  });

  const titaniumBevelTop = new THREE.MeshPhysicalMaterial({
    map: degreeBevelTex,
    color: new THREE.Color("#D8D5CD"),
    metalness: 0.88,
    roughness: 0.24,
    clearcoat: 0.2,
  });

  const titaniumRod = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#C8C5BC"),
    metalness: 0.9,
    roughness: 0.22,
  });

  const champagneBrass = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#CBB17A"),
    metalness: 0.85,
    roughness: 0.26,
    clearcoat: 0.18,
  });

  // Single-pass thin-walled crystal-clear optical borosilicate glass (zero cloudy transmission pass)
  const opticalGlassOuter = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#FFFFFF"),
    transparent: true,
    opacity: 0.16,
    roughness: 0.04,
    metalness: 0.05,
    ior: 1.52,
    reflectivity: 0.95,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    envMapIntensity: 2.2,
    depthWrite: false,
    side: THREE.FrontSide,
  });

  const opticalGlassInner = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#FFFFFF"),
    transparent: true,
    opacity: 0.06,
    roughness: 0.05,
    metalness: 0.04,
    ior: 1.52,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.65,
    depthWrite: false,
    side: THREE.BackSide,
  });

  const spineMetal = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#BDB9B0"),
    metalness: 0.86,
    roughness: 0.26,
  });

  const bonePaper = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#EFECE4"),
    roughness: 0.88,
    metalness: 0.0,
  });

  const letterPaper = new THREE.MeshStandardMaterial({
    map: letterTex,
    roughness: 0.86,
    metalness: 0.0,
  });

  const innerLetterPaper = new THREE.MeshStandardMaterial({
    map: innerLetterTex,
    color: new THREE.Color("#EFECE4"),
    roughness: 0.84,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const envelopeFlapPaper = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#EAE6DC"),
    roughness: 0.84,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const cradleDark = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#181A20"),
    metalness: 0.72,
    roughness: 0.36,
  });

  const wishScrollPaper = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#F3EFE6"),
    roughness: 0.72,
    metalness: 0.0,
    clearcoat: 0.1,
    transparent: true,
    opacity: 0.68,
    side: THREE.DoubleSide,
  });

  const vermilionWax = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#D95D39"),
    emissive: new THREE.Color("#D95D39"),
    emissiveIntensity: 0.06,
    roughness: 0.22,
    metalness: 0.04,
    clearcoat: 0.8,
    clearcoatRoughness: 0.14,
  });

  const vermilionWaxFace = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#D95D39"),
    emissive: new THREE.Color("#D95D39"),
    emissiveIntensity: 0.06,
    bumpMap: waxReliefBump,
    bumpScale: 0.008,
    roughness: 0.22,
    metalness: 0.04,
    clearcoat: 0.82,
    clearcoatRoughness: 0.12,
  });

  const vermilionRuby = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#D95D39"),
    emissive: new THREE.Color("#D95D39"),
    emissiveIntensity: 0.45,
    roughness: 0.08,
    metalness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });

  const wishFilament = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#FFD39A"),
    emissive: new THREE.Color("#FFB86B"),
    emissiveIntensity: 1.75,
    roughness: 0.2,
    metalness: 0.1,
  });

  const horologicalStarGold = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#F5D08A"),
    emissive: new THREE.Color("#F5D08A"),
    emissiveIntensity: 0.28,
    metalness: 0.88,
    roughness: 0.2,
    clearcoat: 0.35,
    clearcoatRoughness: 0.15,
    flatShading: true,
  });

  const wishRingGlow = new THREE.MeshBasicMaterial({
    color: new THREE.Color("#F5D08A"),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const contactShadow = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    opacity: 0.76,
    depthWrite: false,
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
    titaniumDivider,
    titaniumBevelTop,
    titaniumRod,
    champagneBrass,
    opticalGlassOuter,
    opticalGlassInner,
    spineMetal,
    bonePaper,
    letterPaper,
    innerLetterPaper,
    envelopeFlapPaper,
    cradleDark,
    wishScrollPaper,
    vermilionWax,
    vermilionWaxFace,
    vermilionRuby,
    wishFilament,
    horologicalStarGold,
    wishRingGlow,
    contactShadow,
    hitProxy,
    dispose: () => {
      knurlBump.dispose();
      degreeBevelTex.dispose();
      letterTex.dispose();
      innerLetterTex.dispose();
      waxReliefBump.dispose();
      contactShadowTex.dispose();
      Object.values(primary).forEach((m) => m.dispose());
      knurledCollar.dispose();
      titaniumDivider.dispose();
      titaniumBevelTop.dispose();
      titaniumRod.dispose();
      champagneBrass.dispose();
      opticalGlassOuter.dispose();
      opticalGlassInner.dispose();
      spineMetal.dispose();
      bonePaper.dispose();
      letterPaper.dispose();
      innerLetterPaper.dispose();
      envelopeFlapPaper.dispose();
      cradleDark.dispose();
      wishScrollPaper.dispose();
      vermilionWax.dispose();
      vermilionWaxFace.dispose();
      vermilionRuby.dispose();
      wishFilament.dispose();
      horologicalStarGold.dispose();
      wishRingGlow.dispose();
      contactShadow.dispose();
      hitProxy.dispose();
    },
  };
}
