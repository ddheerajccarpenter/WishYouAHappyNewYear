import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { DEFAULT_CUSTOMIZATION, type CapsuleCustomization } from "../../shared/customization";
import { createPrecisionMaterialBank, type PrecisionMaterialBank } from "./materials";
import { STUDIO_RIG_PRESETS, type StudioLightingRigKey } from "./studioEnvironment";
import {
  createArchivalBackTexture,
  createArchivalPhotoTexture,
  createPhotoTextureFromUrl,
} from "./textures";

export type ChamberIndex = 1 | 2 | 3;

export interface LiveCapsuleBindings {
  photoUrls: string[];
  noteHasText: boolean;
  noteEmoji?: string;
  wishHasText: boolean;
}

export interface PrecisionRigConfig {
  customization: CapsuleCustomization;
  explodeProgress: number;
  activeChamber: ChamberIndex | null;
  lightingRig: StudioLightingRigKey;
  autoOrbit: boolean;
  isUnlocked?: boolean;
}

function createCurvedPrintGeometry(w: number, h: number): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(w, h, 8, 1);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const normX = x / (w * 0.5);
    const zCurve = (normX * normX - 1) * 0.008;
    pos.setZ(i, zCurve);
  }
  geo.computeVertexNormals();
  return geo;
}

export class PrecisionCapsuleRig {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;

  private readonly materials: PrecisionMaterialBank;
  private readonly capsuleRoot: THREE.Group;

  // Modular stacked vertical assemblies (1:2.4 chronometer silhouette)
  private readonly baseCapGroup: THREE.Group;
  private readonly chamber03CoreGroup: THREE.Group;
  private readonly chamber03SleeveGroup: THREE.Group;
  private readonly midLowerDividerGroup: THREE.Group;
  private readonly chamber02CoreGroup: THREE.Group;
  private readonly chamber02SleeveGroup: THREE.Group;
  private readonly midUpperDividerGroup: THREE.Group;
  private readonly chamber01CoreGroup: THREE.Group;
  private readonly chamber01SleeveGroup: THREE.Group;
  private readonly topCapGroup: THREE.Group;

  // External 120° structural titanium tension rods & hex locknuts
  private readonly externalRodsGroup: THREE.Group;
  private readonly externalRodShafts: THREE.Mesh[] = [];
  private readonly externalHexTopNuts: THREE.Mesh[] = [];

  // Swappable anodized hardware targets
  private readonly hardwareTargets: THREE.Mesh[] = [];

  // Live-bindable chamber internals
  private readonly photoMeshA: THREE.Mesh;
  private readonly photoMeshB: THREE.Mesh;
  private readonly printCardA: THREE.Group;
  private readonly printCardB: THREE.Group;
  private readonly letterGroup: THREE.Group;
  private readonly photoMatA: THREE.MeshPhysicalMaterial;
  private readonly photoMatB: THREE.MeshPhysicalMaterial;
  private readonly archivalBackMatA: THREE.MeshStandardMaterial;
  private readonly archivalBackMatB: THREE.MeshStandardMaterial;
  private defaultPhotoTexA: THREE.CanvasTexture;
  private defaultPhotoTexB: THREE.CanvasTexture;
  private archivalBackTexA: THREE.CanvasTexture;
  private archivalBackTexB: THREE.CanvasTexture;
  private customPhotoTexA: THREE.Texture | null = null;
  private customPhotoTexB: THREE.Texture | null = null;
  private lastPhotoKey = "";

  private readonly waxSealGroup: THREE.Group;
  private readonly wishCoreInnerGroup: THREE.Group;
  private readonly wishFilamentMesh: THREE.Mesh;
  private readonly wishLight: THREE.PointLight;

  // Procedural Gaussian radial ambient-occlusion contact shadow (zero shadow maps)
  private readonly contactShadowMesh: THREE.Mesh;

  // Lighting + smoothly crossfaded studio rigs
  private readonly keyLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly fillLight: THREE.DirectionalLight;
  private targetLightingRig: StudioLightingRigKey = "obsidian";
  private readonly keyColorCur = new THREE.Color("#F6F8FC");
  private readonly rimColorCur = new THREE.Color("#9DB5D8");
  private readonly fillColorCur = new THREE.Color("#D2D5DD");
  private readonly keyColorTarget = new THREE.Color("#F6F8FC");
  private readonly rimColorTarget = new THREE.Color("#9DB5D8");
  private readonly fillColorTarget = new THREE.Color("#D2D5DD");
  private keyIntTarget = 2.35;
  private rimIntTarget = 1.85;
  private fillIntTarget = 0.58;
  private envIntTarget = 1.08;
  private customLightScale = 1.0;

  // Raycaster
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly hitMeshes: THREE.Object3D[] = [];

  // Animation & interaction state
  private isUserInteracting = false;
  private idleResumeTimer = 0;
  private explodeTarget = 0;
  private explodeCurrent = 0;
  private activeChamber: ChamberIndex | null = null;
  private currentConfig: CapsuleCustomization = DEFAULT_CUSTOMIZATION;
  private autoOrbitEnabled = true;

  private noteActive = false;
  private wishActive = false;
  private sealSpinRemaining = 0;
  private elapsed = 0;

  // Subtle idle pointer micro-tilt parallax
  private pointerTiltTargetX = 0;
  private pointerTiltTargetY = 0;
  private pointerTiltX = 0;
  private pointerTiltY = 0;

  // Camera framing & interruptible transitions
  private viewportWidth = 1440;
  private viewportHeight = 900;
  private drawerOpen = false;
  private viewOffsetX = 0;
  private viewOffsetY = 0;
  private targetViewOffsetX = 0;
  private targetViewOffsetY = 0;
  private baseCameraDist = 5.1;
  private presetDistTarget: number | null = null;
  private presetPolarTarget: number | null = null;
  private targetLookY = 0.02;
  private readonly sphericalTmp = new THREE.Spherical();
  private readonly vecTmp = new THREE.Vector3();

  constructor(domElement: HTMLElement) {
    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 45);
    this.camera.position.set(1.2, 0.72, 4.95);

    this.controls = new OrbitControls(this.camera, domElement);
    this.controls.target.set(0, 0.02, 0);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.068;
    this.controls.enablePan = false;
    this.controls.enableZoom = true;
    this.controls.zoomSpeed = 0.76;
    this.controls.minDistance = 1.85;
    this.controls.maxDistance = 10.2;
    this.controls.rotateSpeed = 0.66;
    this.controls.minPolarAngle = THREE.MathUtils.degToRad(40);
    this.controls.maxPolarAngle = THREE.MathUtils.degToRad(102);
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.62;

    this.controls.addEventListener("start", this.handleOrbitStart);
    this.controls.addEventListener("end", this.handleOrbitEnd);

    this.materials = createPrecisionMaterialBank();
    this.capsuleRoot = new THREE.Group();
    this.scene.add(this.capsuleRoot);

    // 1. Studio Product Lighting (zero shadow maps = low GPU + clean contact shadow)
    const initialPreset = STUDIO_RIG_PRESETS.obsidian;
    this.keyLight = new THREE.DirectionalLight(initialPreset.keyColor, initialPreset.keyIntensity);
    this.keyLight.position.set(3.4, 4.8, 3.9);

    this.rimLight = new THREE.DirectionalLight(initialPreset.rimColor, initialPreset.rimIntensity);
    this.rimLight.position.set(-4.0, 2.5, -3.5);

    this.fillLight = new THREE.DirectionalLight(initialPreset.fillColor, initialPreset.fillIntensity);
    this.fillLight.position.set(-3.0, 0.3, 3.8);

    this.scene.add(this.keyLight, this.rimLight, this.fillLight);

    // 2. Single procedural Gaussian ambient-occlusion contact shadow plane
    this.contactShadowMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.35, 2.35),
      this.materials.contactShadow,
    );
    this.contactShadowMesh.rotation.x = -Math.PI / 2;
    this.contactShadowMesh.position.y = -1.16;
    this.scene.add(this.contactShadowMesh);

    // 3. Modular Sculpted Chronometer Sub-Assemblies (width ~0.86, height ~2.04 -> ~1:2.4)
    this.baseCapGroup = new THREE.Group();
    this.chamber03CoreGroup = new THREE.Group();
    this.chamber03SleeveGroup = new THREE.Group();
    this.midLowerDividerGroup = new THREE.Group();
    this.chamber02CoreGroup = new THREE.Group();
    this.chamber02SleeveGroup = new THREE.Group();
    this.midUpperDividerGroup = new THREE.Group();
    this.chamber01CoreGroup = new THREE.Group();
    this.chamber01SleeveGroup = new THREE.Group();
    this.topCapGroup = new THREE.Group();
    this.externalRodsGroup = new THREE.Group();

    this.defaultPhotoTexA = createArchivalPhotoTexture(0);
    this.defaultPhotoTexB = createArchivalPhotoTexture(1);
    this.archivalBackTexA = createArchivalBackTexture("01 · ARCHIVE");
    this.archivalBackTexB = createArchivalBackTexture("02 · ARCHIVE");

    this.photoMatA = new THREE.MeshPhysicalMaterial({
      map: this.defaultPhotoTexA,
      roughness: 0.78,
      metalness: 0.0,
      clearcoat: 0.28,
      clearcoatRoughness: 0.24,
    });
    this.photoMatB = new THREE.MeshPhysicalMaterial({
      map: this.defaultPhotoTexB,
      roughness: 0.78,
      metalness: 0.0,
      clearcoat: 0.28,
      clearcoatRoughness: 0.24,
    });
    this.archivalBackMatA = new THREE.MeshStandardMaterial({
      map: this.archivalBackTexA,
      roughness: 0.88,
      metalness: 0.0,
    });
    this.archivalBackMatB = new THREE.MeshStandardMaterial({
      map: this.archivalBackTexB,
      roughness: 0.88,
      metalness: 0.0,
    });

    this.photoMeshA = new THREE.Mesh(createCurvedPrintGeometry(0.215, 0.275), this.photoMatA);
    this.photoMeshB = new THREE.Mesh(createCurvedPrintGeometry(0.215, 0.275), this.photoMatB);
    this.printCardA = new THREE.Group();
    this.printCardB = new THREE.Group();
    this.letterGroup = new THREE.Group();
    this.waxSealGroup = new THREE.Group();
    this.wishCoreInnerGroup = new THREE.Group();

    const helixPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 40; i += 1) {
      const t = i / 40;
      const a = t * Math.PI * 5.5;
      helixPts.push(new THREE.Vector3(Math.cos(a) * 0.044, -0.63 + t * 0.34, Math.sin(a) * 0.044));
    }
    this.wishFilamentMesh = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helixPts), 48, 0.0055, 8, false),
      this.materials.wishFilament,
    );
    this.wishLight = new THREE.PointLight("#FFB86B", 0.78, 1.35, 2);
    this.wishLight.position.set(0, -0.46, 0);

    this.buildBaseCap();
    this.buildChamber03();
    this.buildMidLowerDivider();
    this.buildChamber02();
    this.buildMidUpperDivider();
    this.buildChamber01();
    this.buildTopCap();
    this.buildExternalTensionRods();

    this.capsuleRoot.add(
      this.externalRodsGroup,
      this.baseCapGroup,
      this.chamber03CoreGroup,
      this.chamber03SleeveGroup,
      this.midLowerDividerGroup,
      this.chamber02CoreGroup,
      this.chamber02SleeveGroup,
      this.midUpperDividerGroup,
      this.chamber01CoreGroup,
      this.chamber01SleeveGroup,
      this.topCapGroup,
    );

    this.updateViewportSize(window.innerWidth, window.innerHeight, false);
  }

  private handleOrbitStart = (): void => {
    this.isUserInteracting = true;
    this.presetDistTarget = null;
    this.presetPolarTarget = null;
    this.controls.autoRotate = false;
    this.idleResumeTimer = 0;
  };

  private handleOrbitEnd = (): void => {
    this.isUserInteracting = false;
    this.idleResumeTimer = 2.4;
  };

  private buildOpticalSleeve(
    parent: THREE.Group,
    radius: number,
    height: number,
    yCenter: number,
    chamber: ChamberIndex,
  ): void {
    const outer = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, height, 52, 1, true),
      this.materials.opticalGlassOuter,
    );
    outer.position.y = yCenter;

    const inner = new THREE.Mesh(
      new THREE.CylinderGeometry(radius - 0.008, radius - 0.008, height - 0.006, 48, 1, true),
      this.materials.opticalGlassInner,
    );
    inner.position.y = yCenter;

    const botTrim = new THREE.Mesh(
      new THREE.TorusGeometry(radius + 0.004, 0.0085, 10, 52),
      this.materials.titaniumDivider,
    );
    botTrim.rotation.x = Math.PI / 2;
    botTrim.position.y = yCenter - height * 0.5;

    const topTrim = new THREE.Mesh(
      new THREE.TorusGeometry(radius + 0.004, 0.0085, 10, 52),
      this.materials.titaniumDivider,
    );
    topTrim.rotation.x = Math.PI / 2;
    topTrim.position.y = yCenter + height * 0.5;

    const hit = new THREE.Mesh(
      new THREE.CylinderGeometry(radius + 0.05, radius + 0.05, height + 0.02, 16),
      this.materials.hitProxy,
    );
    hit.position.y = yCenter;
    hit.userData.chamber = chamber;
    this.hitMeshes.push(hit);

    parent.add(outer, inner, botTrim, topTrim, hit);
  }

  private buildPrecisionDivider(parent: THREE.Group, radius: number, yCenter: number): void {
    // Double-chamfered slim titanium divider ring with etched top bevel degree markings
    const coreBand = new THREE.Mesh(
      new THREE.CylinderGeometry(radius + 0.006, radius + 0.006, 0.036, 52),
      this.materials.titaniumDivider,
    );
    coreBand.position.y = yCenter;

    const bevelRing = new THREE.Mesh(
      new THREE.RingGeometry(radius - 0.038, radius + 0.006, 52),
      this.materials.titaniumBevelTop,
    );
    bevelRing.rotation.x = -Math.PI / 2;
    bevelRing.position.y = yCenter + 0.0185;

    const lowerChamfer = new THREE.Mesh(
      new THREE.TorusGeometry(radius + 0.004, 0.008, 10, 52),
      this.materials.titaniumDivider,
    );
    lowerChamfer.rotation.x = Math.PI / 2;
    lowerChamfer.position.y = yCenter - 0.018;

    const upperChamfer = new THREE.Mesh(
      new THREE.TorusGeometry(radius + 0.004, 0.008, 10, 52),
      this.materials.titaniumDivider,
    );
    upperChamfer.rotation.x = Math.PI / 2;
    upperChamfer.position.y = yCenter + 0.018;

    const recessedGroove = new THREE.Mesh(
      new THREE.TorusGeometry(radius + 0.005, 0.004, 8, 52),
      this.materials.cradleDark,
    );
    recessedGroove.rotation.x = Math.PI / 2;
    recessedGroove.position.y = yCenter;

    parent.add(coreBand, bevelRing, lowerChamfer, upperChamfer, recessedGroove);
  }

  private buildBaseCap(): void {
    const profile = [
      new THREE.Vector2(0.0, -1.01),
      new THREE.Vector2(0.32, -1.01),
      new THREE.Vector2(0.415, -0.975),
      new THREE.Vector2(0.435, -0.93),
      new THREE.Vector2(0.435, -0.82),
      new THREE.Vector2(0.422, -0.745),
      new THREE.Vector2(0.34, -0.74),
      new THREE.Vector2(0.0, -0.74),
    ];
    const body = new THREE.Mesh(
      new THREE.LatheGeometry(profile, 56),
      this.materials.primary.charcoal,
    );
    this.hardwareTargets.push(body);

    const knurlBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.438, 0.438, 0.088, 56, 1, true),
      this.materials.knurledCollar,
    );
    knurlBand.position.y = -0.875;

    const titaniumLip = new THREE.Mesh(
      new THREE.TorusGeometry(0.422, 0.01, 12, 56),
      this.materials.titaniumDivider,
    );
    titaniumLip.rotation.x = Math.PI / 2;
    titaniumLip.position.y = -0.744;

    const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.28, 16), this.materials.hitProxy);
    hit.position.y = -0.87;
    hit.userData.chamber = 3;
    this.hitMeshes.push(hit);

    this.baseCapGroup.add(body, knurlBand, titaniumLip, hit);
  }

  private buildChamber03(): void {
    // Brass wire wish cradle suspending translucent vellum scroll & tungsten filament
    const cradleBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.1, 0.032, 28),
      this.materials.champagneBrass,
    );
    cradleBase.position.y = -0.715;

    const wireRingTop = new THREE.Mesh(
      new THREE.TorusGeometry(0.138, 0.005, 8, 36),
      this.materials.champagneBrass,
    );
    wireRingTop.rotation.x = Math.PI / 2;
    wireRingTop.position.y = -0.34;

    const wireRingBot = new THREE.Mesh(
      new THREE.TorusGeometry(0.138, 0.005, 8, 36),
      this.materials.champagneBrass,
    );
    wireRingBot.rotation.x = Math.PI / 2;
    wireRingBot.position.y = -0.61;

    const scrollCylinder = new THREE.Mesh(
      new THREE.CylinderGeometry(0.125, 0.125, 0.34, 32, 1, true),
      this.materials.wishScrollPaper,
    );
    scrollCylinder.position.y = -0.475;
    scrollCylinder.rotation.z = 0.035;

    const scrollTie = new THREE.Mesh(
      new THREE.TorusGeometry(0.128, 0.0055, 8, 32),
      this.materials.vermilionWax,
    );
    scrollTie.rotation.x = Math.PI / 2;
    scrollTie.position.y = -0.475;

    this.wishCoreInnerGroup.add(this.wishFilamentMesh, wireRingTop, wireRingBot);

    this.chamber03CoreGroup.add(
      cradleBase,
      this.wishCoreInnerGroup,
      this.wishLight,
      scrollCylinder,
      scrollTie,
    );

    this.buildOpticalSleeve(this.chamber03SleeveGroup, 0.395, 0.49, -0.48, 3);
  }

  private buildMidLowerDivider(): void {
    this.buildPrecisionDivider(this.midLowerDividerGroup, 0.405, -0.195);
  }

  private buildChamber02(): void {
    // Dark pedestal cradle tilted 8° holding warm cotton-rag envelope with sculpted embossed wax stamp
    const cradle = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.03, 0.075),
      this.materials.cradleDark,
    );
    cradle.position.set(0, -0.04, -0.02);

    const cradleSpine = new THREE.Mesh(
      new THREE.BoxGeometry(0.028, 0.28, 0.035),
      this.materials.spineMetal,
    );
    cradleSpine.position.set(0, 0.1, -0.045);

    const letterCard = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.24, 0.014),
      this.materials.letterPaper,
    );

    const sealOuterRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.054, 0.004, 10, 28),
      this.materials.champagneBrass,
    );
    sealOuterRing.position.z = 0.009;

    const sealBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.055, 0.01, 28),
      this.materials.vermilionWax,
    );
    sealBase.rotation.x = Math.PI / 2;
    sealBase.position.z = 0.011;

    const sealFace = new THREE.Mesh(
      new THREE.CircleGeometry(0.044, 28),
      this.materials.vermilionWaxFace,
    );
    sealFace.position.z = 0.0165;

    this.waxSealGroup.add(sealOuterRing, sealBase, sealFace);
    this.letterGroup.add(letterCard, this.waxSealGroup);
    this.letterGroup.position.set(0, 0.11, 0.015);
    // Artful ~8° tilt (0.14 rad)
    this.letterGroup.rotation.set(-0.14, 0.16, 0.04);

    this.chamber02CoreGroup.add(cradle, cradleSpine, this.letterGroup);
    this.buildOpticalSleeve(this.chamber02SleeveGroup, 0.39, 0.47, 0.095, 2);
  }

  private buildMidUpperDivider(): void {
    this.buildPrecisionDivider(this.midUpperDividerGroup, 0.398, 0.37);
  }

  private buildChamber01(): void {
    // Thin brushed-metal twin-clip stand + two curved archival instant-film prints
    const spine = new THREE.Mesh(
      new THREE.BoxGeometry(0.028, 0.38, 0.028),
      this.materials.spineMetal,
    );
    spine.position.y = 0.67;

    const twinClip = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.018, 0.044),
      this.materials.titaniumDivider,
    );
    twinClip.position.y = 0.82;

    const buildCard = (
      targetGroup: THREE.Group,
      frontMesh: THREE.Mesh,
      backMat: THREE.MeshStandardMaterial,
    ) => {
      frontMesh.position.z = 0.004;
      const backMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.215, 0.275), backMat);
      backMesh.position.z = -0.004;
      backMesh.rotation.y = Math.PI;
      targetGroup.add(frontMesh, backMesh);
    };

    buildCard(this.printCardA, this.photoMeshA, this.archivalBackMatA);
    this.printCardA.position.set(-0.088, 0.66, 0.032);
    this.printCardA.rotation.set(-0.05, 0.26, 0.045);

    buildCard(this.printCardB, this.photoMeshB, this.archivalBackMatB);
    this.printCardB.position.set(0.088, 0.66, 0.008);
    this.printCardB.rotation.set(0.04, -0.28, -0.045);

    this.chamber01CoreGroup.add(spine, twinClip, this.printCardA, this.printCardB);
    this.buildOpticalSleeve(this.chamber01SleeveGroup, 0.382, 0.45, 0.645, 1);
  }

  private buildTopCap(): void {
    // Sleek gently tapered crown matching 1:2.4 proportion
    const profile = [
      new THREE.Vector2(0.0, 0.89),
      new THREE.Vector2(0.32, 0.89),
      new THREE.Vector2(0.405, 0.895),
      new THREE.Vector2(0.405, 0.99),
      new THREE.Vector2(0.382, 1.03),
      new THREE.Vector2(0.285, 1.055),
      new THREE.Vector2(0.0, 1.06),
    ];
    const body = new THREE.Mesh(
      new THREE.LatheGeometry(profile, 56),
      this.materials.primary.charcoal,
    );
    this.hardwareTargets.push(body);

    const knurlBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.409, 0.409, 0.064, 56, 1, true),
      this.materials.knurledCollar,
    );
    knurlBand.position.y = 0.945;

    const bezelLip = new THREE.Mesh(
      new THREE.TorusGeometry(0.404, 0.0095, 12, 56),
      this.materials.titaniumDivider,
    );
    bezelLip.rotation.x = Math.PI / 2;
    bezelLip.position.y = 0.895;

    // Recessed vermilion sapphire ruby (#D95D39) inside titanium bezel cup
    const rubyCup = new THREE.Mesh(
      new THREE.TorusGeometry(0.02, 0.004, 8, 24),
      this.materials.titaniumDivider,
    );
    rubyCup.position.set(0, 1.002, 0.394);
    rubyCup.rotation.x = -0.35;

    const ruby = new THREE.Mesh(
      new THREE.SphereGeometry(0.015, 14, 14),
      this.materials.vermilionRuby,
    );
    ruby.position.set(0, 1.001, 0.394);

    const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.22, 16), this.materials.hitProxy);
    hit.position.y = 0.98;
    hit.userData.chamber = 1;
    this.hitMeshes.push(hit);

    this.topCapGroup.add(body, knurlBand, bezelLip, rubyCup, ruby, hit);
  }

  private buildExternalTensionRods(): void {
    // 3 slim external brushed-titanium tension rods (120° apart) outside glass + milled lugs & hex locknuts
    const rodGeo = new THREE.CylinderGeometry(0.0095, 0.0095, 1.88, 12);
    const hexGeo = new THREE.CylinderGeometry(0.023, 0.023, 0.032, 6);
    const collarGeo = new THREE.CylinderGeometry(0.019, 0.019, 0.026, 16);
    const armGeo = new THREE.BoxGeometry(0.026, 0.024, 0.075);

    for (let i = 0; i < 3; i += 1) {
      const angle = (i / 3) * Math.PI * 2 + Math.PI / 6;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const rx = cosA * 0.456;
      const rz = sinA * 0.456;

      // Exterior brushed-titanium shaft bridging base lugs to upper crown lugs
      const rod = new THREE.Mesh(rodGeo, this.materials.titaniumRod);
      rod.position.set(rx, 0.04, rz);
      this.externalRodShafts.push(rod);
      this.externalRodsGroup.add(rod);

      // Base milled bracket arm + lug sleeve + hex nut
      const armBot = new THREE.Mesh(armGeo, this.materials.titaniumDivider);
      armBot.position.set(cosA * 0.422, -0.85, sinA * 0.422);
      armBot.rotation.y = Math.atan2(cosA, sinA);
      const lugBot = new THREE.Mesh(collarGeo, this.materials.titaniumDivider);
      lugBot.position.set(rx, -0.85, rz);
      const hexBot = new THREE.Mesh(hexGeo, this.materials.champagneBrass);
      hexBot.position.set(rx, -0.9, rz);
      this.baseCapGroup.add(armBot, lugBot, hexBot);

      // Top milled bracket arm + lug collar + hex locknut
      const armTop = new THREE.Mesh(armGeo, this.materials.titaniumDivider);
      armTop.position.set(cosA * 0.418, 0.94, sinA * 0.418);
      armTop.rotation.y = Math.atan2(cosA, sinA);
      const lugTop = new THREE.Mesh(collarGeo, this.materials.titaniumDivider);
      lugTop.position.set(rx, 0.94, rz);
      const hexTop = new THREE.Mesh(hexGeo, this.materials.champagneBrass);
      hexTop.position.set(rx, 0.985, rz);
      this.externalHexTopNuts.push(hexTop);
      this.topCapGroup.add(armTop, lugTop, hexTop);
    }
  }

  applyConfig(config: PrecisionRigConfig): void {
    const prevExploded = this.explodeTarget;
    const prevChamber = this.activeChamber;

    this.currentConfig = config.customization;
    this.explodeTarget = config.isUnlocked ? 1 : THREE.MathUtils.clamp(config.explodeProgress, 0, 1);
    this.activeChamber = config.activeChamber;
    this.autoOrbitEnabled = config.autoOrbit;

    const mat =
      this.materials.primary[config.customization.material] ?? this.materials.primary.charcoal;
    for (const mesh of this.hardwareTargets) {
      mesh.material = mat;
    }

    // Crossfade Lighting Rig targets
    this.targetLightingRig = config.lightingRig;
    const preset = STUDIO_RIG_PRESETS[this.targetLightingRig];
    this.customLightScale = config.customization.environment.lightIntensity;
    this.keyColorTarget.set(preset.keyColor);
    this.rimColorTarget.set(preset.rimColor);
    this.fillColorTarget.set(preset.fillColor);
    this.keyIntTarget = preset.keyIntensity * this.customLightScale;
    this.rimIntTarget = preset.rimIntensity * this.customLightScale;
    this.fillIntTarget = preset.fillIntensity * this.customLightScale;
    this.envIntTarget = preset.envIntensity;

    const modeChanged =
      Math.abs(prevExploded - this.explodeTarget) > 0.35 || prevChamber !== this.activeChamber;
    if (modeChanged) {
      this.scheduleCameraForMode();
    }
  }

  setLiveBindings(bindings: LiveCapsuleBindings): void {
    this.noteActive = bindings.noteHasText;
    this.wishActive = bindings.wishHasText;

    const key = bindings.photoUrls.join("|");
    if (key === this.lastPhotoKey) return;
    this.lastPhotoKey = key;

    const loadSlot = (url: string | undefined, slot: "A" | "B") => {
      if (!url) {
        if (slot === "A") {
          this.customPhotoTexA?.dispose();
          this.customPhotoTexA = null;
          this.photoMatA.map = this.defaultPhotoTexA;
          this.photoMatA.needsUpdate = true;
        } else {
          this.customPhotoTexB?.dispose();
          this.customPhotoTexB = null;
          this.photoMatB.map = this.defaultPhotoTexB;
          this.photoMatB.needsUpdate = true;
        }
        return;
      }

      createPhotoTextureFromUrl(url, slot === "A" ? "01 · 2026" : "02 · 2026")
        .then((tex) => {
          if (slot === "A") {
            this.customPhotoTexA?.dispose();
            this.customPhotoTexA = tex;
            this.photoMatA.map = tex;
            this.photoMatA.needsUpdate = true;
          } else {
            this.customPhotoTexB?.dispose();
            this.customPhotoTexB = tex;
            this.photoMatB.map = tex;
            this.photoMatB.needsUpdate = true;
          }
        })
        .catch(() => {
          // Keep default archival print
        });
    };

    loadSlot(bindings.photoUrls[0], "A");
    loadSlot(bindings.photoUrls.length > 1 ? bindings.photoUrls[1] : undefined, "B");
  }

  setPointerParallax(nx: number, ny: number): void {
    this.pointerTiltTargetX = THREE.MathUtils.clamp(ny, -1, 1) * 0.045;
    this.pointerTiltTargetY = THREE.MathUtils.clamp(nx, -1, 1) * 0.055;
  }

  triggerSealSequence(): void {
    this.explodeTarget = 0;
    this.activeChamber = null;
    this.sealSpinRemaining = Math.PI * 0.5;
    this.scheduleCameraForMode(true);
  }

  resetView(): void {
    this.activeChamber = null;
    this.scheduleCameraForMode(true);
  }

  private scheduleCameraForMode(forcePolarReset = false): void {
    const isMobile = this.viewportWidth < 768;
    const isExploded = this.explodeTarget > 0.35;
    const drawerPad = this.drawerOpen && !isMobile ? 1.14 : 1.0;

    if (this.activeChamber === 1) {
      this.targetLookY = isExploded ? 0.54 : 0.62;
      this.presetDistTarget = this.baseCameraDist * (isMobile ? 0.7 : 0.64 * drawerPad);
      this.presetPolarTarget = THREE.MathUtils.degToRad(77);
    } else if (this.activeChamber === 2) {
      this.targetLookY = isExploded ? 0.12 : 0.1;
      this.presetDistTarget = this.baseCameraDist * (isMobile ? 0.66 : 0.59 * drawerPad);
      this.presetPolarTarget = THREE.MathUtils.degToRad(82);
    } else if (this.activeChamber === 3) {
      this.targetLookY = isExploded ? -0.44 : -0.46;
      this.presetDistTarget = this.baseCameraDist * (isMobile ? 0.68 : 0.61 * drawerPad);
      this.presetPolarTarget = THREE.MathUtils.degToRad(74);
    } else if (isExploded) {
      this.targetLookY = isMobile ? 0.18 : 0.22;
      this.presetDistTarget = this.baseCameraDist * (isMobile ? 1.24 : 1.38);
      if (forcePolarReset) {
        this.presetPolarTarget = THREE.MathUtils.degToRad(78);
      }
    } else {
      this.targetLookY = 0.02;
      this.presetDistTarget = this.baseCameraDist * drawerPad;
      if (forcePolarReset) {
        this.presetPolarTarget = THREE.MathUtils.degToRad(78);
      }
    }
  }

  updateViewportSize(width: number, height: number, drawerOpen: boolean): void {
    const prevDrawer = this.drawerOpen;
    const prevMobile = this.viewportWidth < 768;
    const prevDist = this.baseCameraDist;
    this.viewportWidth = Math.max(width, 1);
    this.viewportHeight = Math.max(height, 1);
    this.drawerOpen = drawerOpen;

    this.camera.aspect = this.viewportWidth / this.viewportHeight;

    const isMobile = this.viewportWidth < 768;
    if (isMobile) {
      this.baseCameraDist = 9.0;
      this.targetViewOffsetX = 0;
      this.targetViewOffsetY = Math.round(this.viewportHeight * 0.085);
    } else {
      const verticalFactor = THREE.MathUtils.clamp(900 / Math.max(this.viewportHeight, 660), 1.0, 1.18);
      this.baseCameraDist = 5.1 * verticalFactor;
      this.targetViewOffsetX = drawerOpen && this.viewportWidth >= 1024 ? 228 : 0;
      this.targetViewOffsetY = 0;
    }

    if (this.elapsed < 0.12) {
      const dir = new THREE.Vector3(0.24, 0.14, 0.96).normalize();
      this.camera.position.copy(this.controls.target).addScaledVector(dir, this.baseCameraDist);
      this.viewOffsetX = this.targetViewOffsetX;
      this.viewOffsetY = this.targetViewOffsetY;
    } else if (
      prevDrawer !== drawerOpen ||
      prevMobile !== isMobile ||
      Math.abs(prevDist - this.baseCameraDist) > 0.1
    ) {
      this.scheduleCameraForMode();
    }

    this.applyCameraProjection();
  }

  private applyCameraProjection(): void {
    if (Math.abs(this.viewOffsetX) > 0.5 || Math.abs(this.viewOffsetY) > 0.5) {
      this.camera.setViewOffset(
        this.viewportWidth,
        this.viewportHeight,
        this.viewOffsetX,
        this.viewOffsetY,
        this.viewportWidth,
        this.viewportHeight,
      );
    } else {
      this.camera.clearViewOffset();
    }
    this.camera.updateProjectionMatrix();
  }

  raycastCapsule(clientX: number, clientY: number): { hit: boolean; chamber: ChamberIndex | null } {
    if (this.isUserInteracting) return { hit: false, chamber: null };
    this.pointerNdc.set(
      (clientX / Math.max(this.viewportWidth, 1)) * 2 - 1,
      -(clientY / Math.max(this.viewportHeight, 1)) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitMeshes, false);
    if (hits.length === 0) return { hit: false, chamber: null };
    const ch = (hits[0].object.userData?.chamber as ChamberIndex | undefined) ?? null;
    return { hit: true, chamber: ch };
  }

  update(dt: number, animateMotion: boolean): void {
    this.elapsed += dt;

    // Crossfade Lighting Studio Rig smoothly (~5x/sec exponential)
    const lightLerp = 1 - Math.exp(-5 * dt);
    this.keyColorCur.lerp(this.keyColorTarget, lightLerp);
    this.rimColorCur.lerp(this.rimColorTarget, lightLerp);
    this.fillColorCur.lerp(this.fillColorTarget, lightLerp);
    this.keyLight.color.copy(this.keyColorCur);
    this.rimLight.color.copy(this.rimColorCur);
    this.fillLight.color.copy(this.fillColorCur);
    this.keyLight.intensity += (this.keyIntTarget - this.keyLight.intensity) * lightLerp;
    this.rimLight.intensity += (this.rimIntTarget - this.rimLight.intensity) * lightLerp;
    this.fillLight.intensity += (this.fillIntTarget - this.fillLight.intensity) * lightLerp;
    this.scene.environmentIntensity +=
      (this.envIntTarget - this.scene.environmentIntensity) * lightLerp;

    // Smooth view offset interpolation
    const offsetLerp = 1 - Math.exp(-8 * dt);
    if (
      Math.abs(this.targetViewOffsetX - this.viewOffsetX) > 0.25 ||
      Math.abs(this.targetViewOffsetY - this.viewOffsetY) > 0.25
    ) {
      this.viewOffsetX += (this.targetViewOffsetX - this.viewOffsetX) * offsetLerp;
      this.viewOffsetY += (this.targetViewOffsetY - this.viewOffsetY) * offsetLerp;
      this.applyCameraProjection();
    }

    // Auto-orbit state respecting user toggle & manual pointer drag
    const distNow = this.camera.position.distanceTo(this.controls.target);
    this.controls.autoRotateSpeed =
      0.62 * THREE.MathUtils.clamp(distNow / Math.max(this.baseCameraDist, 1), 0.28, 1.15);

    if (!animateMotion || !this.autoOrbitEnabled || !this.currentConfig.effects.celebrationLoop) {
      this.controls.autoRotate = false;
    } else if (!this.isUserInteracting) {
      if (this.idleResumeTimer > 0) {
        this.idleResumeTimer = Math.max(0, this.idleResumeTimer - dt);
        if (this.idleResumeTimer === 0) this.controls.autoRotate = true;
      } else {
        this.controls.autoRotate = true;
      }
    }

    // Spring-damped continuous Explode progression (0% to 100%)
    const expLerp = 1 - Math.exp(-9.5 * dt);
    this.explodeCurrent += (this.explodeTarget - this.explodeCurrent) * expLerp;
    const e = this.explodeCurrent;

    this.baseCapGroup.position.y = -0.34 * e;
    this.chamber03SleeveGroup.position.y = -0.31 * e;
    this.chamber03CoreGroup.position.y = -0.15 * e;
    this.midLowerDividerGroup.position.y = -0.05 * e;
    this.chamber02CoreGroup.position.y = 0.08 * e;
    this.chamber02SleeveGroup.position.y = 0.22 * e;
    this.midUpperDividerGroup.position.y = 0.34 * e;
    this.chamber01CoreGroup.position.y = 0.48 * e;
    this.chamber01SleeveGroup.position.y = 0.67 * e;
    this.topCapGroup.position.y = 0.85 * e;

    // Unlock hex nuts & smoothly telescope external tension rods from base (-1.00 - 0.34e) to crown (0.985 + 0.85e)
    this.topCapGroup.rotation.y = Math.sin(THREE.MathUtils.smoothstep(e, 0, 0.45) * Math.PI) * 0.2;
    for (const hex of this.externalHexTopNuts) {
      hex.rotation.y = e * Math.PI * 1.5;
    }
    this.externalRodsGroup.position.y = 0.255 * e;
    this.externalRodsGroup.scale.y = 1 + 0.63 * e;

    // Kinetic interior chamber poses
    const sway = animateMotion ? Math.sin(this.elapsed * 1.4) : 0;
    const fanOpen = e * 0.14;
    this.printCardA.rotation.y = 0.26 + fanOpen + sway * 0.02;
    this.printCardA.position.x = -0.088 - fanOpen * 0.16;
    this.printCardB.rotation.y = -0.28 - fanOpen - sway * 0.02;
    this.printCardB.position.x = 0.088 + fanOpen * 0.16;

    const ch2Inspect = e * 0.14 + (this.activeChamber === 2 ? 0.08 : 0);
    this.letterGroup.position.z = 0.015 + ch2Inspect * 0.22;
    this.letterGroup.rotation.x = -0.14 + ch2Inspect * 0.45;

    if (animateMotion) {
      this.wishCoreInnerGroup.rotation.y += dt * (this.activeChamber === 3 ? 0.65 : 0.36);
    }

    // Damped target lookY & interruptible preset camera transitions
    const camLerp = 1 - Math.exp(-7 * dt);
    this.controls.target.y += (this.targetLookY - this.controls.target.y) * camLerp;

    if ((this.presetDistTarget !== null || this.presetPolarTarget !== null) && !this.isUserInteracting) {
      this.vecTmp.copy(this.camera.position).sub(this.controls.target);
      this.sphericalTmp.setFromVector3(this.vecTmp);

      let active = false;
      if (this.presetDistTarget !== null) {
        const diffD = this.presetDistTarget - this.sphericalTmp.radius;
        if (Math.abs(diffD) > 0.012) {
          this.sphericalTmp.radius += diffD * camLerp;
          active = true;
        } else {
          this.sphericalTmp.radius = this.presetDistTarget;
          this.presetDistTarget = null;
        }
      }
      if (this.presetPolarTarget !== null) {
        const diffP = this.presetPolarTarget - this.sphericalTmp.phi;
        if (Math.abs(diffP) > 0.004) {
          this.sphericalTmp.phi += diffP * camLerp;
          active = true;
        } else {
          this.sphericalTmp.phi = this.presetPolarTarget;
          this.presetPolarTarget = null;
        }
      }

      this.vecTmp.setFromSpherical(this.sphericalTmp);
      this.camera.position.copy(this.controls.target).add(this.vecTmp);
      if (!active) {
        this.presetDistTarget = null;
        this.presetPolarTarget = null;
      }
    }

    // Seal spin lock
    if (this.sealSpinRemaining > 0.001) {
      const step = this.sealSpinRemaining * (1 - Math.exp(-8 * dt));
      this.capsuleRoot.rotation.y += step;
      this.sealSpinRemaining -= step;
    }

    // Breathing countdown ruby & tungsten wish core
    const secFrac = (Date.now() % 1000) / 1000;
    const breath = animateMotion ? 0.5 + 0.5 * Math.sin(secFrac * Math.PI * 2) : 0.5;
    const wishBase = this.wishActive ? 2.5 : 1.55;
    this.materials.wishFilament.emissiveIntensity = wishBase + breath * (this.wishActive ? 0.75 : 0.45);
    this.wishLight.intensity = (this.wishActive ? 1.45 : 0.78) + breath * 0.24;
    this.materials.vermilionRuby.emissiveIntensity = animateMotion ? (secFrac < 0.22 ? 1.5 : 0.28) : 0.28;

    // Vermilion wax pulse while typing note
    if (this.noteActive) {
      const pulse = animateMotion ? 0.5 + 0.5 * Math.sin(this.elapsed * 4.2) : 0.5;
      this.materials.vermilionWaxFace.emissiveIntensity = 0.28 + pulse * 0.3;
      this.materials.vermilionWax.emissiveIntensity = 0.28 + pulse * 0.3;
      this.waxSealGroup.scale.setScalar(1 + pulse * 0.06);
    } else {
      this.materials.vermilionWaxFace.emissiveIntensity = 0.06;
      this.materials.vermilionWax.emissiveIntensity = 0.06;
      this.waxSealGroup.scale.setScalar(1);
    }

    // Subtle weightless capsule float + idle pointer micro-tilt parallax
    const floatY = animateMotion && !this.drawerOpen ? Math.sin(this.elapsed * 1.15) * 0.018 : 0;
    this.capsuleRoot.position.y = floatY;

    const tiltLerp = 1 - Math.exp(-5 * dt);
    if (animateMotion && !this.isUserInteracting && !this.drawerOpen) {
      this.pointerTiltX += (this.pointerTiltTargetX - this.pointerTiltX) * tiltLerp;
      this.pointerTiltY += (this.pointerTiltTargetY - this.pointerTiltY) * tiltLerp;
    } else {
      this.pointerTiltX += (0 - this.pointerTiltX) * tiltLerp;
      this.pointerTiltY += (0 - this.pointerTiltY) * tiltLerp;
    }
    this.capsuleRoot.rotation.x = this.pointerTiltX;
    this.capsuleRoot.rotation.z = -this.pointerTiltY * 0.65;

    // Contact shadow scale & opacity track capsule float and explode lift
    const shadowLift = Math.max(0, e * 0.34 - floatY);
    this.contactShadowMesh.scale.setScalar(1 + shadowLift * 0.32);
    this.materials.contactShadow.opacity = THREE.MathUtils.clamp(0.76 - shadowLift * 0.42, 0.38, 0.8);

    this.controls.update();
  }

  dispose(): void {
    this.controls.removeEventListener("start", this.handleOrbitStart);
    this.controls.removeEventListener("end", this.handleOrbitEnd);
    this.controls.dispose();

    this.defaultPhotoTexA.dispose();
    this.defaultPhotoTexB.dispose();
    this.archivalBackTexA.dispose();
    this.archivalBackTexB.dispose();
    this.customPhotoTexA?.dispose();
    this.customPhotoTexB?.dispose();
    this.photoMatA.dispose();
    this.photoMatB.dispose();
    this.archivalBackMatA.dispose();
    this.archivalBackMatB.dispose();
    this.materials.dispose();

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry?.dispose();
      }
    });
  }
}
