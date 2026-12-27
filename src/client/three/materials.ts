import * as THREE from "three";
import type { CapsuleCustomization } from "../../shared/customization";
import {
  createBeadblastedMetalMaps,
  createDegreeBevelMaps,
  createDiamondKnurlMaps,
  createDustMoteTexture,
  createFrostedGlassLipMap,
  createInnerLetterTexture,
  createLaidLinenMaps,
  createLetterTexture,
  createLinearBrushedMaps,
  createPhotoPaperPbrMaps,
  createRadialContactShadowTexture,
  createRadialLatheMetalMaps,
  createSpunBrassMaps,
  createVellumFiberMaps,
  createWaxSealMaps,
} from "./textures";

export type CapsuleMaterialKey = CapsuleCustomization["material"];

export interface PrecisionMaterialBank {
  primary: Record<CapsuleMaterialKey, THREE.MeshPhysicalMaterial>;
  crownFace: THREE.MeshPhysicalMaterial;
  knurledCollar: THREE.MeshPhysicalMaterial;
  titaniumDivider: THREE.MeshPhysicalMaterial;
  titaniumBevelTop: THREE.MeshPhysicalMaterial;
  titaniumRod: THREE.MeshStandardMaterial;
  champagneBrass: THREE.MeshPhysicalMaterial;
  spunBrass: THREE.MeshPhysicalMaterial;
  opticalGlassOuter: THREE.MeshPhysicalMaterial;
  opticalGlassInner: THREE.MeshPhysicalMaterial;
  frostedGlassLip: THREE.MeshPhysicalMaterial;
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
  dustMote: THREE.PointsMaterial;
  hitProxy: THREE.MeshBasicMaterial;
  photoPaperBump: THREE.CanvasTexture;
  photoPaperRoughness: THREE.CanvasTexture;
  dispose: () => void;
}

export function createPrecisionMaterialBank(
  pbrSize: 512 | 1024 = 512,
  anisotropy = 4,
): PrecisionMaterialBank {
  const knurlMaps = createDiamondKnurlMaps(pbrSize, anisotropy);
  const radialLatheMaps = createRadialLatheMetalMaps(pbrSize, anisotropy);
  const beadblastedMaps = createBeadblastedMetalMaps(pbrSize, anisotropy);
  const brushedMaps = createLinearBrushedMaps(pbrSize, anisotropy);
  const degreeBevelMaps = createDegreeBevelMaps(pbrSize, anisotropy);
  const frostedLipMap = createFrostedGlassLipMap(pbrSize, anisotropy);
  const photoPaperMaps = createPhotoPaperPbrMaps(pbrSize, anisotropy);
  const linenMaps = createLaidLinenMaps(pbrSize, anisotropy);
  const letterTex = createLetterTexture(pbrSize, anisotropy);
  const innerLetterTex = createInnerLetterTexture(pbrSize, anisotropy);
  const waxMaps = createWaxSealMaps(anisotropy);
  const vellumMaps = createVellumFiberMaps(pbrSize, anisotropy);
  const spunBrassMaps = createSpunBrassMaps(pbrSize, anisotropy);
  const contactShadowTex = createRadialContactShadowTexture();
  const dustMoteTex = createDustMoteTexture();

  const primary: Record<CapsuleMaterialKey, THREE.MeshPhysicalMaterial> = {
    charcoal: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#1C1F27"),
      metalness: 0.84,
      roughness: 0.34,
      roughnessMap: beadblastedMaps.roughnessMap,
      bumpMap: beadblastedMaps.bumpMap,
      bumpScale: 0.004,
      clearcoat: 0.26,
      clearcoatRoughness: 0.22,
    }),
    silver: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#C9C6BD"),
      metalness: 0.9,
      roughness: 0.26,
      roughnessMap: beadblastedMaps.roughnessMap,
      bumpMap: beadblastedMaps.bumpMap,
      bumpScale: 0.003,
      clearcoat: 0.24,
      clearcoatRoughness: 0.18,
    }),
    gold: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#C4A66E"),
      metalness: 0.86,
      roughness: 0.28,
      roughnessMap: beadblastedMaps.roughnessMap,
      bumpMap: beadblastedMaps.bumpMap,
      bumpScale: 0.0035,
      clearcoat: 0.2,
      clearcoatRoughness: 0.2,
    }),
    pine: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#253930"),
      metalness: 0.72,
      roughness: 0.35,
      roughnessMap: beadblastedMaps.roughnessMap,
      bumpMap: beadblastedMaps.bumpMap,
      bumpScale: 0.004,
      clearcoat: 0.24,
      clearcoatRoughness: 0.22,
    }),
    ceramic: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#E4E0D6"),
      metalness: 0.05,
      roughness: 0.34,
      clearcoat: 0.4,
      clearcoatRoughness: 0.18,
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

  const crownFace = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#222630"),
    metalness: 0.86,
    roughness: 0.28,
    roughnessMap: radialLatheMaps.roughnessMap,
    bumpMap: radialLatheMaps.bumpMap,
    bumpScale: 0.005,
    clearcoat: 0.22,
    clearcoatRoughness: 0.2,
  });

  const knurledCollar = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#1A1D24"),
    metalness: 0.82,
    roughness: 0.38,
    roughnessMap: knurlMaps.roughnessMap,
    bumpMap: knurlMaps.bumpMap,
    bumpScale: 0.016,
    clearcoat: 0.16,
  });

  const titaniumDivider = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#C9C6BD"),
    metalness: 0.9,
    roughness: 0.24,
    roughnessMap: brushedMaps.roughnessMap,
    bumpMap: brushedMaps.bumpMap,
    bumpScale: 0.0025,
    clearcoat: 0.26,
    clearcoatRoughness: 0.16,
  });

  const titaniumBevelTop = new THREE.MeshPhysicalMaterial({
    map: degreeBevelMaps.map,
    bumpMap: degreeBevelMaps.bumpMap,
    bumpScale: 0.006,
    color: new THREE.Color("#DDDAD2"),
    metalness: 0.88,
    roughness: 0.24,
    clearcoat: 0.22,
  });

  const titaniumRod = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#C9C6BD"),
    metalness: 0.9,
    roughness: 0.24,
    roughnessMap: brushedMaps.roughnessMap,
    bumpMap: brushedMaps.bumpMap,
    bumpScale: 0.003,
  });

  const champagneBrass = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#CBB17A"),
    metalness: 0.85,
    roughness: 0.26,
    clearcoat: 0.2,
  });

  const spunBrass = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#CBB17A"),
    metalness: 0.88,
    roughness: 0.25,
    roughnessMap: spunBrassMaps.roughnessMap,
    bumpMap: spunBrassMaps.bumpMap,
    bumpScale: 0.004,
    clearcoat: 0.24,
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
    envMapIntensity: 2.25,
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

  // Crisp frosted ground-glass beveled lip where glass seats into titanium grooves
  const frostedGlassLip = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#EBF0F8"),
    transparent: true,
    opacity: 0.34,
    roughness: 0.42,
    roughnessMap: frostedLipMap,
    metalness: 0.04,
    clearcoat: 0.45,
    clearcoatRoughness: 0.24,
    envMapIntensity: 1.9,
    depthWrite: false,
  });

  const spineMetal = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#BDB9B0"),
    metalness: 0.86,
    roughness: 0.26,
    roughnessMap: brushedMaps.roughnessMap,
  });

  const bonePaper = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#EFECE4"),
    roughness: 0.88,
    roughnessMap: linenMaps.roughnessMap,
    bumpMap: linenMaps.bumpMap,
    bumpScale: 0.0025,
    metalness: 0.0,
  });

  const letterPaper = new THREE.MeshStandardMaterial({
    map: letterTex,
    roughness: 0.88,
    roughnessMap: linenMaps.roughnessMap,
    bumpMap: linenMaps.bumpMap,
    bumpScale: 0.003,
    metalness: 0.0,
  });

  const innerLetterPaper = new THREE.MeshStandardMaterial({
    map: innerLetterTex,
    color: new THREE.Color("#EFECE4"),
    roughness: 0.85,
    roughnessMap: linenMaps.roughnessMap,
    bumpMap: linenMaps.bumpMap,
    bumpScale: 0.0025,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const envelopeFlapPaper = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#EAE6DC"),
    roughness: 0.86,
    roughnessMap: linenMaps.roughnessMap,
    bumpMap: linenMaps.bumpMap,
    bumpScale: 0.003,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const cradleDark = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#181A20"),
    metalness: 0.72,
    roughness: 0.36,
    roughnessMap: beadblastedMaps.roughnessMap,
  });

  const wishScrollPaper = new THREE.MeshPhysicalMaterial({
    map: vellumMaps.map,
    bumpMap: vellumMaps.bumpMap,
    bumpScale: 0.003,
    roughnessMap: vellumMaps.roughnessMap,
    color: new THREE.Color("#F5F1E8"),
    roughness: 0.68,
    metalness: 0.0,
    clearcoat: 0.14,
    transparent: true,
    opacity: 0.54,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const vermilionWax = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#D95D39"),
    emissive: new THREE.Color("#D95D39"),
    emissiveIntensity: 0.06,
    roughness: 0.24,
    metalness: 0.04,
    clearcoat: 0.82,
    clearcoatRoughness: 0.14,
  });

  const vermilionWaxFace = new THREE.MeshPhysicalMaterial({
    map: waxMaps.map,
    color: new THREE.Color("#D95D39"),
    emissive: new THREE.Color("#D95D39"),
    emissiveIntensity: 0.06,
    bumpMap: waxMaps.bumpMap,
    bumpScale: 0.026,
    roughnessMap: waxMaps.roughnessMap,
    roughness: 0.26,
    metalness: 0.04,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
  });

  const vermilionRuby = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#D95D39"),
    emissive: new THREE.Color("#D95D39"),
    emissiveIntensity: 0.55,
    roughness: 0.06,
    metalness: 0.12,
    ior: 1.77,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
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

  const dustMote = new THREE.PointsMaterial({
    map: dustMoteTex,
    color: new THREE.Color("#D8E0EE"),
    size: 0.028,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.18,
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
    crownFace,
    knurledCollar,
    titaniumDivider,
    titaniumBevelTop,
    titaniumRod,
    champagneBrass,
    spunBrass,
    opticalGlassOuter,
    opticalGlassInner,
    frostedGlassLip,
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
    dustMote,
    hitProxy,
    photoPaperBump: photoPaperMaps.bumpMap,
    photoPaperRoughness: photoPaperMaps.roughnessMap,
    dispose: () => {
      knurlMaps.bumpMap.dispose();
      knurlMaps.roughnessMap.dispose();
      radialLatheMaps.bumpMap.dispose();
      radialLatheMaps.roughnessMap.dispose();
      beadblastedMaps.bumpMap.dispose();
      beadblastedMaps.roughnessMap.dispose();
      brushedMaps.bumpMap.dispose();
      brushedMaps.roughnessMap.dispose();
      degreeBevelMaps.map.dispose();
      degreeBevelMaps.bumpMap.dispose();
      frostedLipMap.dispose();
      photoPaperMaps.bumpMap.dispose();
      photoPaperMaps.roughnessMap.dispose();
      linenMaps.bumpMap.dispose();
      linenMaps.roughnessMap.dispose();
      letterTex.dispose();
      innerLetterTex.dispose();
      waxMaps.map.dispose();
      waxMaps.bumpMap.dispose();
      waxMaps.roughnessMap.dispose();
      vellumMaps.map.dispose();
      vellumMaps.bumpMap.dispose();
      vellumMaps.roughnessMap.dispose();
      spunBrassMaps.bumpMap.dispose();
      spunBrassMaps.roughnessMap.dispose();
      contactShadowTex.dispose();
      dustMoteTex.dispose();

      Object.values(primary).forEach((m) => m.dispose());
      crownFace.dispose();
      knurledCollar.dispose();
      titaniumDivider.dispose();
      titaniumBevelTop.dispose();
      titaniumRod.dispose();
      champagneBrass.dispose();
      spunBrass.dispose();
      opticalGlassOuter.dispose();
      opticalGlassInner.dispose();
      frostedGlassLip.dispose();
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
      dustMote.dispose();
      hitProxy.dispose();
    },
  };
}
