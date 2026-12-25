import * as THREE from "three";

export type StudioLightingRigKey = "obsidian" | "titanium" | "tungsten";

export interface StudioRigPreset {
  key: StudioLightingRigKey;
  label: string;
  keyColor: string;
  keyIntensity: number;
  rimColor: string;
  rimIntensity: number;
  fillColor: string;
  fillIntensity: number;
  envIntensity: number;
}

export const STUDIO_RIG_PRESETS: Record<StudioLightingRigKey, StudioRigPreset> = {
  obsidian: {
    key: "obsidian",
    label: "Obsidian",
    keyColor: "#F6F8FC",
    keyIntensity: 2.35,
    rimColor: "#9DB5D8",
    rimIntensity: 1.85,
    fillColor: "#D2D5DD",
    fillIntensity: 0.58,
    envIntensity: 1.08,
  },
  titanium: {
    key: "titanium",
    label: "Titanium",
    keyColor: "#FFFFFF",
    keyIntensity: 2.85,
    rimColor: "#DCE7FA",
    rimIntensity: 2.25,
    fillColor: "#E4E6EB",
    fillIntensity: 0.92,
    envIntensity: 1.32,
  },
  tungsten: {
    key: "tungsten",
    label: "Warm Tungsten",
    keyColor: "#FFE6C2",
    keyIntensity: 2.55,
    rimColor: "#E8996B",
    rimIntensity: 1.95,
    fillColor: "#DFCFC0",
    fillIntensity: 0.68,
    envIntensity: 1.12,
  },
};

export function createStudioSoftboxPMREM(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color("#06070A");

  // Dark matte studio enclosure
  const domeGeo = new THREE.SphereGeometry(26, 32, 24);
  const domeMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color("#07080B"),
    side: THREE.BackSide,
  });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));

  // Crisp tall vertical white key strip — sharp watch-photography glass highlight
  const stripWhiteGeo = new THREE.PlaneGeometry(1.45, 14.5);
  const stripWhiteMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color("#FFFFFF").multiplyScalar(3.1),
    side: THREE.DoubleSide,
  });
  const stripWhite = new THREE.Mesh(stripWhiteGeo, stripWhiteMat);
  stripWhite.position.set(-5.6, 1.2, 4.3);
  stripWhite.lookAt(0, 0.4, 0);
  envScene.add(stripWhite);

  // Cool-blue secondary vertical edge strip — sharp right bevel separation
  const stripCoolGeo = new THREE.PlaneGeometry(1.15, 13.5);
  const stripCoolMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color("#C7DCFF").multiplyScalar(2.4),
    side: THREE.DoubleSide,
  });
  const stripCool = new THREE.Mesh(stripCoolGeo, stripCoolMat);
  stripCool.position.set(5.9, 1.4, -3.2);
  stripCool.lookAt(0, 0.4, 0);
  envScene.add(stripCool);

  // Warm-edge subtle back-left accent strip for metallic & wax gleam
  const stripWarmGeo = new THREE.PlaneGeometry(0.95, 12.0);
  const stripWarmMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color("#FFD8B2").multiplyScalar(1.9),
    side: THREE.DoubleSide,
  });
  const stripWarm = new THREE.Mesh(stripWarmGeo, stripWarmMat);
  stripWarm.position.set(-4.2, 1.1, -5.0);
  stripWarm.lookAt(0, 0.2, 0);
  envScene.add(stripWarm);

  // Soft overhead diffuser for crown & titanium bevel degree rings
  const overheadGeo = new THREE.PlaneGeometry(6.2, 1.6);
  const overheadMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color("#F5F4EF").multiplyScalar(1.85),
    side: THREE.DoubleSide,
  });
  const overhead = new THREE.Mesh(overheadGeo, overheadMat);
  overhead.position.set(0.2, 7.2, 1.6);
  overhead.lookAt(0, 0, 0);
  envScene.add(overhead);

  // Gentle front fill reflector card so internal letter & prints stay legible
  const frontCardGeo = new THREE.PlaneGeometry(3.4, 6.8);
  const frontCardMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color("#DDE0E6").multiplyScalar(0.82),
    side: THREE.DoubleSide,
  });
  const frontCard = new THREE.Mesh(frontCardGeo, frontCardMat);
  frontCard.position.set(4.1, 0.3, 5.4);
  frontCard.lookAt(0, 0.2, 0);
  envScene.add(frontCard);

  const target = pmrem.fromScene(envScene, 0.016);

  domeGeo.dispose();
  domeMat.dispose();
  stripWhiteGeo.dispose();
  stripWhiteMat.dispose();
  stripCoolGeo.dispose();
  stripCoolMat.dispose();
  stripWarmGeo.dispose();
  stripWarmMat.dispose();
  overheadGeo.dispose();
  overheadMat.dispose();
  frontCardGeo.dispose();
  frontCardMat.dispose();
  pmrem.dispose();

  return target;
}
