import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { DEFAULT_CUSTOMIZATION, type CapsuleCustomization } from "../../shared/customization";
import { createPrecisionMaterialBank, type PrecisionMaterialBank } from "./materials";
import {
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
  exploded: boolean;
  activeChamber: ChamberIndex | null;
  isUnlocked?: boolean;
}

export class PrecisionCapsuleRig {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;

  private readonly materials: PrecisionMaterialBank;
  private readonly capsuleRoot: THREE.Group;

  // Modular stacked vertical assemblies
  private readonly baseCapGroup: THREE.Group;
  private readonly chamber03CoreGroup: THREE.Group;
  private readonly chamber03SleeveGroup: THREE.Group;
  private readonly midLowerCollarGroup: THREE.Group;
  private readonly chamber02CoreGroup: THREE.Group;
  private readonly chamber02SleeveGroup: THREE.Group;
  private readonly midUpperCollarGroup: THREE.Group;
  private readonly chamber01CoreGroup: THREE.Group;
  private readonly chamber01SleeveGroup: THREE.Group;
  private readonly topCapGroup: THREE.Group;

  // Material-swappable hardware targets
  private readonly hardwareTargets: THREE.Mesh[] = [];

  // Live-bindable sub-objects
  private readonly photoMeshA: THREE.Mesh;
  private readonly photoMeshB: THREE.Mesh;
  private readonly photoMatA: THREE.MeshStandardMaterial;
  private readonly photoMatB: THREE.MeshStandardMaterial;
  private defaultPhotoTexA: THREE.CanvasTexture;
  private defaultPhotoTexB: THREE.CanvasTexture;
  private customPhotoTexA: THREE.Texture | null = null;
  private customPhotoTexB: THREE.Texture | null = null;
  private lastPhotoKey = "";

  private readonly waxSealGroup: THREE.Group;
  private readonly wishFilamentMesh: THREE.Mesh;
  private readonly wishLight: THREE.PointLight;

  // Studio floor & shadow receiver
  private readonly floorMesh: THREE.Mesh;
  private readonly shadowPlane: THREE.Mesh;

  // Lighting
  private readonly keyLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly fillLight: THREE.DirectionalLight;

  // Raycaster
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly hitMeshes: THREE.Object3D[] = [];

  // Interaction & Animation state
  private isUserInteracting = false;
  private idleResumeTimer = 0;
  private explodedTarget = 0;
  private explodedCurrent = 0;
  private activeChamber: ChamberIndex | null = null;
  private currentConfig: CapsuleCustomization = DEFAULT_CUSTOMIZATION;

  private noteActive = false;
  private wishActive = false;
  private sealSpinRemaining = 0;
  private elapsed = 0;

  // Camera framing
  private viewportWidth = 1440;
  private viewportHeight = 900;
  private drawerOpen = false;
  private viewOffsetX = 0;
  private viewOffsetY = 0;
  private targetViewOffsetX = 0;
  private targetViewOffsetY = 0;
  private baseCameraDist = 5.4;

  constructor(domElement: HTMLElement, isSoftwareGpu = false) {
    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(34, 1, 0.1, 45);
    this.camera.position.set(1.35, 0.9, 5.2);

    this.controls = new OrbitControls(this.camera, domElement);
    this.controls.target.set(0, 0.04, 0);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.enablePan = false;
    this.controls.enableZoom = false; // Preserve framing on landing
    this.controls.rotateSpeed = 0.65;
    this.controls.minPolarAngle = THREE.MathUtils.degToRad(56);
    this.controls.maxPolarAngle = THREE.MathUtils.degToRad(100);
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.57; // ~0.06 rad/s

    this.controls.addEventListener("start", this.handleOrbitStart);
    this.controls.addEventListener("end", this.handleOrbitEnd);

    this.materials = createPrecisionMaterialBank(isSoftwareGpu);
    this.capsuleRoot = new THREE.Group();
    this.scene.add(this.capsuleRoot);

    // 1. Studio Product Lighting
    this.keyLight = new THREE.DirectionalLight("#FFFDF9", 2.35);
    this.keyLight.position.set(3.2, 5.2, 3.8);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.left = -2.2;
    this.keyLight.shadow.camera.right = 2.2;
    this.keyLight.shadow.camera.top = 2.6;
    this.keyLight.shadow.camera.bottom = -2.2;
    this.keyLight.shadow.camera.near = 1.0;
    this.keyLight.shadow.camera.far = 14.0;
    this.keyLight.shadow.bias = -0.0003;
    this.keyLight.shadow.normalBias = 0.015;
    this.keyLight.shadow.radius = 4;

    this.rimLight = new THREE.DirectionalLight("#E8ECF4", 1.55);
    this.rimLight.position.set(-3.8, 2.8, -3.4);

    this.fillLight = new THREE.DirectionalLight("#D6D3CB", 0.52);
    this.fillLight.position.set(-3.2, 0.4, 3.6);

    this.scene.add(this.keyLight, this.rimLight, this.fillLight);

    // 2. Subtle Reflective-Matte Studio Floor blending cleanly into #0A0B0E
    this.floorMesh = new THREE.Mesh(
      new THREE.CircleGeometry(2.6, 64),
      this.materials.studioFloor,
    );
    this.floorMesh.rotation.x = -Math.PI / 2;
    this.floorMesh.position.y = -1.26;
    this.floorMesh.receiveShadow = true;

    this.shadowPlane = new THREE.Mesh(
      new THREE.CircleGeometry(4.6, 64),
      this.materials.shadowCatcher,
    );
    this.shadowPlane.rotation.x = -Math.PI / 2;
    this.shadowPlane.position.y = -1.258;
    this.shadowPlane.receiveShadow = true;

    this.scene.add(this.floorMesh, this.shadowPlane);

    // 3. Modular Machined Capsule Assemblies
    this.baseCapGroup = new THREE.Group();
    this.chamber03CoreGroup = new THREE.Group();
    this.chamber03SleeveGroup = new THREE.Group();
    this.midLowerCollarGroup = new THREE.Group();
    this.chamber02CoreGroup = new THREE.Group();
    this.chamber02SleeveGroup = new THREE.Group();
    this.midUpperCollarGroup = new THREE.Group();
    this.chamber01CoreGroup = new THREE.Group();
    this.chamber01SleeveGroup = new THREE.Group();
    this.topCapGroup = new THREE.Group();

    this.defaultPhotoTexA = createArchivalPhotoTexture(0);
    this.defaultPhotoTexB = createArchivalPhotoTexture(1);
    this.photoMatA = new THREE.MeshStandardMaterial({
      map: this.defaultPhotoTexA,
      roughness: 0.86,
      metalness: 0.0,
    });
    this.photoMatB = new THREE.MeshStandardMaterial({
      map: this.defaultPhotoTexB,
      roughness: 0.86,
      metalness: 0.0,
    });

    this.photoMeshA = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.305), this.photoMatA);
    this.photoMeshB = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.305), this.photoMatB);
    this.waxSealGroup = new THREE.Group();

    const helixPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 36; i += 1) {
      const t = i / 36;
      const a = t * Math.PI * 6;
      helixPts.push(new THREE.Vector3(Math.cos(a) * 0.048, -0.64 + t * 0.34, Math.sin(a) * 0.048));
    }
    this.wishFilamentMesh = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helixPts), 48, 0.006, 8, false),
      this.materials.wishFilament,
    );
    this.wishLight = new THREE.PointLight("#F0A954", 0.65, 1.25, 2);
    this.wishLight.position.set(0, -0.47, 0);

    this.buildBaseCap();
    this.buildChamber03();
    this.buildMidLowerCollar();
    this.buildChamber02();
    this.buildMidUpperCollar();
    this.buildChamber01();
    this.buildTopCap();

    this.capsuleRoot.add(
      this.baseCapGroup,
      this.chamber03CoreGroup,
      this.chamber03SleeveGroup,
      this.midLowerCollarGroup,
      this.chamber02CoreGroup,
      this.chamber02SleeveGroup,
      this.midUpperCollarGroup,
      this.chamber01CoreGroup,
      this.chamber01SleeveGroup,
      this.topCapGroup,
    );

    this.updateViewportSize(window.innerWidth, window.innerHeight, false);
  }

  private handleOrbitStart = (): void => {
    this.isUserInteracting = true;
    this.controls.autoRotate = false;
    this.idleResumeTimer = 0;
  };

  private handleOrbitEnd = (): void => {
    this.isUserInteracting = false;
    this.idleResumeTimer = 2.6;
  };

  private registerHardwareMesh(mesh: THREE.Mesh, chamber?: ChamberIndex): void {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.hardwareTargets.push(mesh);
    if (chamber) {
      mesh.userData.chamber = chamber;
      this.hitMeshes.push(mesh);
    }
  }

  private buildBaseCap(): void {
    const capProfile = [
      new THREE.Vector2(0.0, -1.04),
      new THREE.Vector2(0.35, -1.04),
      new THREE.Vector2(0.455, -0.995),
      new THREE.Vector2(0.472, -0.955),
      new THREE.Vector2(0.472, -0.84),
      new THREE.Vector2(0.468, -0.745),
      new THREE.Vector2(0.38, -0.74),
      new THREE.Vector2(0.0, -0.74),
    ];
    const capBody = new THREE.Mesh(
      new THREE.LatheGeometry(capProfile, 56),
      this.materials.primary.charcoal,
    );
    this.registerHardwareMesh(capBody);

    const knurlBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.477, 0.477, 0.095, 56, 1, true),
      this.materials.knurledCollar,
    );
    knurlBand.position.y = -0.89;
    knurlBand.castShadow = true;

    const titaniumLip = new THREE.Mesh(
      new THREE.TorusGeometry(0.47, 0.011, 12, 56),
      this.materials.titaniumLip,
    );
    titaniumLip.rotation.x = Math.PI / 2;
    titaniumLip.position.y = -0.744;

    const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.34, 16), this.materials.hitProxy);
    hit.position.y = -0.88;
    hit.userData.chamber = 3;
    this.hitMeshes.push(hit);

    this.baseCapGroup.add(capBody, knurlBand, titaniumLip, hit);
  }

  private buildChamber03(): void {
    // Internal Wish Core: titanium plinth pin + filament helix + translucent paper scroll
    const pinBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.11, 0.04, 28),
      this.materials.titaniumLip,
    );
    pinBase.position.y = -0.71;

    const scrollCylinder = new THREE.Mesh(
      new THREE.CylinderGeometry(0.145, 0.145, 0.35, 32, 1, true),
      this.materials.wishScrollPaper,
    );
    scrollCylinder.position.y = -0.475;
    scrollCylinder.rotation.z = 0.04;

    const scrollTie = new THREE.Mesh(
      new THREE.TorusGeometry(0.148, 0.006, 8, 32),
      this.materials.primary.charcoal,
    );
    scrollTie.rotation.x = Math.PI / 2;
    scrollTie.position.y = -0.475;

    this.chamber03CoreGroup.add(
      pinBase,
      this.wishFilamentMesh,
      this.wishLight,
      scrollCylinder,
      scrollTie,
    );

    // Frosted Quartz outer sleeve + chamfered titanium rings
    const quartzSleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.442, 0.442, 0.51, 52, 1, true),
      this.materials.chamber03Quartz,
    );
    quartzSleeve.position.y = -0.48;

    const lowerRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.452, 0.012, 12, 52),
      this.materials.titaniumLip,
    );
    lowerRing.rotation.x = Math.PI / 2;
    lowerRing.position.y = -0.73;

    const upperRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.452, 0.012, 12, 52),
      this.materials.titaniumLip,
    );
    upperRing.rotation.x = Math.PI / 2;
    upperRing.position.y = -0.23;

    const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.49, 0.49, 0.52, 16), this.materials.hitProxy);
    hit.position.y = -0.48;
    hit.userData.chamber = 3;
    this.hitMeshes.push(hit);

    this.chamber03SleeveGroup.add(quartzSleeve, lowerRing, upperRing, hit);
  }

  private buildMidLowerCollar(): void {
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.475, 0.475, 0.095, 56),
      this.materials.primary.charcoal,
    );
    collar.position.y = -0.175;
    this.registerHardwareMesh(collar);

    const knurl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.48, 0.48, 0.068, 56, 1, true),
      this.materials.knurledCollar,
    );
    knurl.position.y = -0.175;

    const botLip = new THREE.Mesh(
      new THREE.TorusGeometry(0.474, 0.009, 10, 56),
      this.materials.titaniumLip,
    );
    botLip.rotation.x = Math.PI / 2;
    botLip.position.y = -0.222;

    const topLip = new THREE.Mesh(
      new THREE.TorusGeometry(0.474, 0.009, 10, 56),
      this.materials.titaniumLip,
    );
    topLip.rotation.x = Math.PI / 2;
    topLip.position.y = -0.128;

    this.midLowerCollarGroup.add(collar, knurl, botLip, topLip);
  }

  private buildChamber02(): void {
    // Internal Sealed Note tray holding folded bone-paper letter + vermilion wax seal
    const trayBacking = new THREE.Mesh(
      new THREE.BoxGeometry(0.036, 0.36, 0.08),
      this.materials.spineMetal,
    );
    trayBacking.position.set(0, 0.13, -0.055);
    trayBacking.castShadow = true;

    const letterGroup = new THREE.Group();
    const letterCard = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.28, 0.018),
      this.materials.letterPaper,
    );
    letterCard.castShadow = true;
    letterCard.receiveShadow = true;

    // Vermilion wax seal (#D95D39) centered on letter fold
    const sealDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.054, 0.06, 0.012, 24),
      this.materials.vermilionWax,
    );
    sealDisc.rotation.x = Math.PI / 2;
    sealDisc.position.z = 0.013;

    const sealRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.039, 0.006, 10, 24),
      this.materials.vermilionWax,
    );
    sealRim.position.z = 0.019;

    const sealPip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.016, 0.008, 16),
      this.materials.vermilionWax,
    );
    sealPip.rotation.x = Math.PI / 2;
    sealPip.position.z = 0.02;

    this.waxSealGroup.add(sealDisc, sealRim, sealPip);
    letterGroup.add(letterCard, this.waxSealGroup);
    letterGroup.position.set(0, 0.13, 0.02);
    letterGroup.rotation.set(-0.14, 0.18, 0.03);

    this.chamber02CoreGroup.add(trayBacking, letterGroup);

    // Smoked optical glass sleeve
    const smokedSleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.442, 0.442, 0.49, 52, 1, true),
      this.materials.chamber02SmokedGlass,
    );
    smokedSleeve.position.y = 0.13;

    const botRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.452, 0.011, 12, 52),
      this.materials.titaniumLip,
    );
    botRing.rotation.x = Math.PI / 2;
    botRing.position.y = -0.11;

    const topRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.452, 0.011, 12, 52),
      this.materials.titaniumLip,
    );
    topRing.rotation.x = Math.PI / 2;
    topRing.position.y = 0.37;

    const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.49, 0.49, 0.5, 16), this.materials.hitProxy);
    hit.position.y = 0.13;
    hit.userData.chamber = 2;
    this.hitMeshes.push(hit);

    this.chamber02SleeveGroup.add(smokedSleeve, botRing, topRing, hit);
  }

  private buildMidUpperCollar(): void {
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.475, 0.475, 0.095, 56),
      this.materials.primary.charcoal,
    );
    collar.position.y = 0.425;
    this.registerHardwareMesh(collar);

    const knurl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.48, 0.48, 0.068, 56, 1, true),
      this.materials.knurledCollar,
    );
    knurl.position.y = 0.425;

    const botLip = new THREE.Mesh(
      new THREE.TorusGeometry(0.474, 0.009, 10, 56),
      this.materials.titaniumLip,
    );
    botLip.rotation.x = Math.PI / 2;
    botLip.position.y = 0.378;

    const topLip = new THREE.Mesh(
      new THREE.TorusGeometry(0.474, 0.009, 10, 56),
      this.materials.titaniumLip,
    );
    topLip.rotation.x = Math.PI / 2;
    topLip.position.y = 0.472;

    this.midUpperCollarGroup.add(collar, knurl, botLip, topLip);
  }

  private buildChamber01(): void {
    // Central brushed-metal spine + two angled miniature archival photo prints
    const spine = new THREE.Mesh(
      new THREE.BoxGeometry(0.036, 0.42, 0.036),
      this.materials.spineMetal,
    );
    spine.position.y = 0.72;
    spine.castShadow = true;

    const clipTop = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.022, 0.052),
      this.materials.titaniumLip,
    );
    clipTop.position.y = 0.89;

    const buildPrintCard = (frontMesh: THREE.Mesh) => {
      const card = new THREE.Group();
      const backing = new THREE.Mesh(
        new THREE.BoxGeometry(0.244, 0.31, 0.008),
        this.materials.bonePaper,
      );
      backing.castShadow = true;
      backing.receiveShadow = true;
      frontMesh.position.z = 0.0048;
      card.add(backing, frontMesh);
      return card;
    };

    const cardA = buildPrintCard(this.photoMeshA);
    cardA.position.set(-0.108, 0.71, 0.035);
    cardA.rotation.set(-0.08, 0.28, 0.06);

    const cardB = buildPrintCard(this.photoMeshB);
    cardB.position.set(0.108, 0.71, -0.025);
    cardB.rotation.set(0.06, Math.PI - 0.28, -0.05);

    this.chamber01CoreGroup.add(spine, clipTop, cardA, cardB);

    // Clear thick-walled optical glass cylinder
    const clearGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.45, 0.48, 56, 1, true),
      this.materials.chamber01Glass,
    );
    clearGlass.position.y = 0.72;

    const botRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.458, 0.011, 12, 56),
      this.materials.titaniumLip,
    );
    botRing.rotation.x = Math.PI / 2;
    botRing.position.y = 0.48;

    const topRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.458, 0.011, 12, 56),
      this.materials.titaniumLip,
    );
    topRing.rotation.x = Math.PI / 2;
    topRing.position.y = 0.96;

    const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.49, 0.49, 0.49, 16), this.materials.hitProxy);
    hit.position.y = 0.72;
    hit.userData.chamber = 1;
    this.hitMeshes.push(hit);

    this.chamber01SleeveGroup.add(clearGlass, botRing, topRing, hit);
  }

  private buildTopCap(): void {
    const crownProfile = [
      new THREE.Vector2(0.0, 0.96),
      new THREE.Vector2(0.38, 0.96),
      new THREE.Vector2(0.472, 0.965),
      new THREE.Vector2(0.472, 1.075),
      new THREE.Vector2(0.445, 1.115),
      new THREE.Vector2(0.34, 1.135),
      new THREE.Vector2(0.32, 1.155),
      new THREE.Vector2(0.0, 1.155),
    ];
    const crownBody = new THREE.Mesh(
      new THREE.LatheGeometry(crownProfile, 56),
      this.materials.primary.charcoal,
    );
    this.registerHardwareMesh(crownBody);

    const knurlBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.477, 0.477, 0.072, 56, 1, true),
      this.materials.knurledCollar,
    );
    knurlBand.position.y = 1.022;

    const titaniumBezel = new THREE.Mesh(
      new THREE.TorusGeometry(0.47, 0.011, 12, 56),
      this.materials.titaniumLip,
    );
    titaniumBezel.rotation.x = Math.PI / 2;
    titaniumBezel.position.y = 0.965;

    // Tiny flush vermilion horological index dot on front crown bezel
    const indexDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.016, 12, 12),
      this.materials.vermilionWax,
    );
    indexDot.position.set(0, 1.095, 0.462);

    const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.24, 16), this.materials.hitProxy);
    hit.position.y = 1.06;
    hit.userData.chamber = 1;
    this.hitMeshes.push(hit);

    this.topCapGroup.add(crownBody, knurlBand, titaniumBezel, indexDot, hit);
  }

  applyConfig(config: PrecisionRigConfig): void {
    this.currentConfig = config.customization;
    this.explodedTarget = config.exploded || config.isUnlocked ? 1 : 0;
    this.activeChamber = config.activeChamber;

    const mat =
      this.materials.primary[config.customization.material] ?? this.materials.primary.charcoal;
    for (const mesh of this.hardwareTargets) {
      mesh.material = mat;
    }

    const intensity = config.customization.environment.lightIntensity;
    this.keyLight.intensity = 2.35 * intensity;
    this.rimLight.intensity = 1.55 * intensity;
    this.fillLight.intensity = 0.52 * intensity;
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

      createPhotoTextureFromUrl(url, slot === "A" ? "FIG. 01 — 2026" : "FIG. 02 — 2026")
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
          // Keep default archival print if preview URL fails
        });
    };

    loadSlot(bindings.photoUrls[0], "A");
    if (bindings.photoUrls.length === 1) {
      // Mirror single uploaded print cleanly onto slot B or keep Fig 02
      loadSlot(undefined, "B");
    } else {
      loadSlot(bindings.photoUrls[1], "B");
    }
  }

  triggerSealSequence(): void {
    this.explodedTarget = 0;
    this.activeChamber = null;
    this.sealSpinRemaining = Math.PI * 0.5;
  }

  updateViewportSize(width: number, height: number, drawerOpen: boolean): void {
    this.viewportWidth = Math.max(width, 1);
    this.viewportHeight = Math.max(height, 1);
    this.drawerOpen = drawerOpen;

    const aspect = this.viewportWidth / this.viewportHeight;
    this.camera.aspect = aspect;

    const isMobile = this.viewportWidth < 768;
    if (isMobile) {
      // Fit full exploded capsule comfortably in the center-upper half on 390x844
      this.baseCameraDist = 9.8;
      this.targetViewOffsetX = 0;
      this.targetViewOffsetY = Math.round(this.viewportHeight * 0.075);
    } else {
      const verticalFactor = THREE.MathUtils.clamp(900 / Math.max(this.viewportHeight, 660), 1.0, 1.18);
      this.baseCameraDist = 5.95 * verticalFactor;
      this.targetViewOffsetX = drawerOpen && this.viewportWidth >= 1024 ? 228 : 0;
      this.targetViewOffsetY = 0;
    }

    if (this.elapsed < 0.12) {
      const dir = new THREE.Vector3(0.24, 0.16, 0.96).normalize();
      this.camera.position.copy(this.controls.target).addScaledVector(dir, this.baseCameraDist);
      this.viewOffsetX = this.targetViewOffsetX;
      this.viewOffsetY = this.targetViewOffsetY;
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

    // Smooth view offset interpolation for desktop drawer / mobile upper-half framing
    const offsetLerp = 1 - Math.exp(-8 * dt);
    if (
      Math.abs(this.targetViewOffsetX - this.viewOffsetX) > 0.25 ||
      Math.abs(this.targetViewOffsetY - this.viewOffsetY) > 0.25
    ) {
      this.viewOffsetX += (this.targetViewOffsetX - this.viewOffsetX) * offsetLerp;
      this.viewOffsetY += (this.targetViewOffsetY - this.viewOffsetY) * offsetLerp;
      this.applyCameraProjection();
    }

    // Idle rotation control (~0.06 rad/s) yielding immediately on interaction
    if (!animateMotion || !this.currentConfig.effects.celebrationLoop) {
      this.controls.autoRotate = false;
    } else if (!this.isUserInteracting) {
      if (this.idleResumeTimer > 0) {
        this.idleResumeTimer = Math.max(0, this.idleResumeTimer - dt);
        if (this.idleResumeTimer === 0) {
          this.controls.autoRotate = true;
        }
      } else {
        this.controls.autoRotate = true;
      }
    }

    // Mechanical exploded Y-axis damping
    const expLerp = 1 - Math.exp(-7 * dt);
    this.explodedCurrent += (this.explodedTarget - this.explodedCurrent) * expLerp;
    const e = this.explodedCurrent;

    this.baseCapGroup.position.y = -0.34 * e;
    this.chamber03CoreGroup.position.y = -0.18 * e;
    this.chamber03SleeveGroup.position.y = -0.28 * e;
    this.midLowerCollarGroup.position.y = -0.05 * e;
    this.chamber02CoreGroup.position.y = 0.08 * e;
    this.chamber02SleeveGroup.position.y = 0.20 * e;
    this.midUpperCollarGroup.position.y = 0.31 * e;
    this.chamber01CoreGroup.position.y = 0.45 * e;
    this.chamber01SleeveGroup.position.y = 0.62 * e;
    this.topCapGroup.position.y = 0.78 * e;

    // Chamber focus target Y & subtle distance adaptation
    let targetY = 0.04 + 0.16 * e;
    let desiredDist = this.baseCameraDist * (1 + 0.22 * e);
    if (this.activeChamber === 1) {
      targetY = 0.36 + 0.24 * e;
      desiredDist = this.baseCameraDist * (this.viewportWidth < 768 ? 1.2 : 1.14);
    } else if (this.activeChamber === 2) {
      targetY = 0.1 + 0.06 * e;
      desiredDist = this.baseCameraDist * (this.viewportWidth < 768 ? 1.18 : 1.1);
    } else if (this.activeChamber === 3) {
      targetY = -0.32 - 0.1 * e;
      desiredDist = this.baseCameraDist * (this.viewportWidth < 768 ? 1.18 : 1.1);
    }

    const camLerp = 1 - Math.exp(-6.5 * dt);
    this.controls.target.y += (targetY - this.controls.target.y) * camLerp;

    const currentDist = this.camera.position.distanceTo(this.controls.target);
    if (Math.abs(desiredDist - currentDist) > 0.01 && !this.isUserInteracting) {
      const nextDist = currentDist + (desiredDist - currentDist) * camLerp;
      const offset = this.camera.position.clone().sub(this.controls.target).normalize().multiplyScalar(nextDist);
      this.camera.position.copy(this.controls.target).add(offset);
    }

    // Seal lock rotation sequence
    if (this.sealSpinRemaining > 0.001) {
      const step = this.sealSpinRemaining * (1 - Math.exp(-8 * dt));
      this.capsuleRoot.rotation.y += step;
      this.sealSpinRemaining -= step;
    }

    // Subtle 1-second horological breath on Chamber 03 filament + live bindings
    const secFrac = (Date.now() % 1000) / 1000;
    const breath = animateMotion ? 0.5 + 0.5 * Math.sin(secFrac * Math.PI * 2) : 0.5;
    const wishBase = this.wishActive ? 2.4 : 1.15;
    this.materials.wishFilament.emissiveIntensity = wishBase + breath * (this.wishActive ? 0.65 : 0.35);
    this.wishLight.intensity = (this.wishActive ? 1.25 : 0.58) + breath * 0.18;

    // Subtle vermilion wax-seal pulse when typing in Chamber 02
    if (this.noteActive) {
      const pulse = animateMotion ? 0.5 + 0.5 * Math.sin(this.elapsed * 4.2) : 0.5;
      this.materials.vermilionWax.emissiveIntensity = 0.28 + pulse * 0.32;
      const s = 1 + pulse * 0.05;
      this.waxSealGroup.scale.setScalar(s);
    } else {
      this.materials.vermilionWax.emissiveIntensity = 0.06;
      this.waxSealGroup.scale.setScalar(1);
    }

    // Subtle hover float of the entire sealed chronometer above studio floor
    if (animateMotion && !this.drawerOpen) {
      this.capsuleRoot.position.y = Math.sin(this.elapsed * 1.1) * 0.015;
    } else {
      this.capsuleRoot.position.y = 0;
    }

    this.controls.update();
  }

  dispose(): void {
    this.controls.removeEventListener("start", this.handleOrbitStart);
    this.controls.removeEventListener("end", this.handleOrbitEnd);
    this.controls.dispose();

    this.defaultPhotoTexA.dispose();
    this.defaultPhotoTexB.dispose();
    this.customPhotoTexA?.dispose();
    this.customPhotoTexB?.dispose();
    this.photoMatA.dispose();
    this.photoMatB.dispose();
    this.materials.dispose();

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry?.dispose();
      }
    });
  }
}
