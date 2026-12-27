import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { DEFAULT_CUSTOMIZATION, type CapsuleCustomization } from "../../shared/customization";
import {
  computeExplodeMechanics,
  detectDeviceProfile,
  type DeviceQualityProfile,
} from "../lib/deviceProfile";
import {
  createPrecisionMaterialBank,
  type CapsuleMaterialKey,
  type PrecisionMaterialBank,
} from "./materials";
import { STUDIO_RIG_PRESETS, type StudioLightingRigKey } from "./studioEnvironment";
import {
  createArchivalBackTexture,
  createArchivalPhotoTexture,
  createPhotoTextureFromUrl,
} from "./textures";

export type ChamberIndex = 1 | 2 | 3;
export type StagePhase = "overview" | "inside" | "opened";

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
  stage?: StagePhase;
  activePhotoIndex?: number;
  lightingRig: StudioLightingRigKey;
  autoOrbit: boolean;
  isUnlocked?: boolean;
}

export interface CapsuleRaycastResult {
  hit: boolean;
  chamber: ChamberIndex | null;
  photoIndex?: number;
  isChamberObject?: boolean;
}

interface ManagedMaterialEntry {
  material: THREE.Material;
  baseOpacity: number;
  baseTransparent: boolean;
  baseDepthWrite: boolean;
}

interface FadeGroupRecord {
  group: THREE.Group;
  entries: ManagedMaterialEntry[];
  alpha: number;
}

interface PhotoCardEntry {
  cardGroup: THREE.Group;
  clipGroup: THREE.Group;
  frontMat: THREE.MeshPhysicalMaterial;
  backMat: THREE.MeshStandardMaterial;
  edgeMat: THREE.MeshStandardMaterial;
  clipMat: THREE.MeshStandardMaterial;
  baseX: number;
  baseY: number;
  baseZ: number;
  baseRotY: number;
  cardWidth: number;
  cardHeight: number;
  liftProgress: number;
  photoIndex: number;
  customTex: THREE.Texture | null;
  defaultTex: THREE.CanvasTexture | null;
  backTex: THREE.CanvasTexture;
}

type IsolationRole =
  | "lower"
  | "upper"
  | "ch1Core"
  | "ch1Sleeve"
  | "ch2Core"
  | "ch2Sleeve"
  | "ch3Core"
  | "ch3Sleeve";

function createCurvedPrintBoxGeometry(w: number, h: number, depth = 0.005): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, depth, 8, 1, 1);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const normX = x / Math.max(w * 0.5, 0.001);
    const zCurve = (normX * normX - 1) * 0.005;
    pos.setZ(i, z + zCurve);
  }
  geo.computeVertexNormals();
  return geo;
}

function createEnvelopeFlapGeometry(width: number, drop: number, thickness: number): THREE.ExtrudeGeometry {
  const half = width * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-half, 0);
  shape.lineTo(0, -drop);
  shape.lineTo(half, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.0006,
    bevelSize: 0.0006,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -thickness * 0.5);
  return geo;
}

function createFacetedHorologicalStarGeometry(
  outerR = 0.088,
  secondaryR = 0.054,
  innerR = 0.024,
  apexZ = 0.022,
): THREE.BufferGeometry {
  const pts: Array<[number, number]> = [];
  const totalTips = 8;
  for (let i = 0; i < totalTips * 2; i += 1) {
    const angle = (i * Math.PI) / totalTips + Math.PI / 2;
    const isPoint = i % 2 === 0;
    let r = innerR;
    if (isPoint) {
      const tipIdx = i / 2;
      r = tipIdx % 2 === 0 ? outerR : secondaryR;
    }
    pts.push([Math.cos(angle) * r, Math.sin(angle) * r]);
  }

  const positions: number[] = [];
  const pushTri = (
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    cx: number,
    cy: number,
    cz: number,
  ) => {
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
  };

  for (let i = 0; i < pts.length; i += 1) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    pushTri(0, 0, apexZ, x1, y1, 0, x2, y2, 0);
    pushTri(0, 0, -apexZ, x2, y2, 0, x1, y1, 0);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

function shortestAngleDiff(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

function isBranchVisible(obj: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  return true;
}

export class PrecisionCapsuleRig {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;

  private readonly profile: DeviceQualityProfile;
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
  private readonly externalHexBotNuts: THREE.Mesh[] = [];

  // Per-chamber titanium ring trim meshes for hover illumination
  private readonly chamberTrimMats: Record<ChamberIndex, THREE.MeshPhysicalMaterial[]> = {
    1: [],
    2: [],
    3: [],
  };

  // Per-assembly fade records with cloned materials so fading one assembly never mutates another
  private readonly fadeGroups = new Map<THREE.Group, FadeGroupRecord>();
  private readonly allClonedMaterials: THREE.Material[] = [];

  // Swappable anodized hardware targets per cap (kept independent for fade isolation)
  private baseCapBodyMesh: THREE.Mesh | null = null;
  private topCapBodyMesh: THREE.Mesh | null = null;
  private readonly basePrimaryMats = {} as Record<CapsuleMaterialKey, THREE.MeshPhysicalMaterial>;
  private readonly topPrimaryMats = {} as Record<CapsuleMaterialKey, THREE.MeshPhysicalMaterial>;
  private activeMaterialKey: CapsuleMaterialKey = "charcoal";

  // Chamber 01: Rear-mounted stand + dynamic 1..N fanned prints
  private chamber01StandRail: THREE.Mesh | null = null;
  private readonly chamber01CardsContainer = new THREE.Group();
  private photoCards: PhotoCardEntry[] = [];
  private photoLoadToken = 0;
  private lastPhotoUrls: string[] = [];
  private lastPhotoKey = "__init__";

  // Chamber 02: Hinged envelope, wax seal & interior folded bone paper
  private readonly envelopeAssembly = new THREE.Group();
  private readonly envelopeFlapPivot = new THREE.Group();
  private readonly letterInsertGroup = new THREE.Group();
  private readonly waxSealGroup = new THREE.Group();
  private waxSealMats: THREE.MeshPhysicalMaterial[] = [];

  // Chamber 03: Wish core, sculpted faceted star & expanding rings
  private readonly wishCoreInnerGroup = new THREE.Group();
  private readonly wishScrollGroup = new THREE.Group();
  private readonly wishStarGroup = new THREE.Group();
  private wishStarMesh: THREE.Mesh | null = null;
  private wishRingA: THREE.Mesh | null = null;
  private wishRingB: THREE.Mesh | null = null;
  private wishRingMatA: THREE.MeshBasicMaterial | null = null;
  private wishRingMatB: THREE.MeshBasicMaterial | null = null;
  private wishFilamentMesh: THREE.Mesh;
  private wishFilamentMat: THREE.MeshStandardMaterial | null = null;
  private wishStarMat: THREE.MeshPhysicalMaterial | null = null;
  private readonly wishLight: THREE.PointLight;
  private rubyMat: THREE.MeshPhysicalMaterial | null = null;

  // Atmospheric floating studio dust motes
  private readonly dustPoints: THREE.Points;
  private readonly dustBasePositions: Float32Array;
  private readonly dustPhases: Float32Array;

  // Procedural Gaussian radial ambient-occlusion contact shadow
  private readonly contactShadowMesh: THREE.Mesh;

  // Lighting + smoothly crossfaded studio rigs + cursor-tracked specular accent light
  private readonly keyLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly fillLight: THREE.DirectionalLight;
  private readonly cursorSpecularLight: THREE.PointLight;
  private targetLightingRig: StudioLightingRigKey = "obsidian";
  private readonly keyColorCur = new THREE.Color("#F6F8FC");
  private readonly rimColorCur = new THREE.Color("#9DB5D8");
  private readonly fillColorCur = new THREE.Color("#D2D5DD");
  private readonly cursorColorCur = new THREE.Color("#FFFFFF");
  private readonly keyColorTarget = new THREE.Color("#F6F8FC");
  private readonly rimColorTarget = new THREE.Color("#9DB5D8");
  private readonly fillColorTarget = new THREE.Color("#D2D5DD");
  private readonly cursorColorTarget = new THREE.Color("#FFFFFF");
  private readonly trimHighlightColor = new THREE.Color("#EAEFF8");
  private keyIntTarget = 2.35;
  private rimIntTarget = 1.85;
  private fillIntTarget = 0.58;
  private envIntTarget = 1.08;
  private customLightScale = 1.0;

  // Zero-allocation Raycasting
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly sleeveHitMeshes: THREE.Object3D[] = [];
  private readonly chamberObjectHitMeshes: THREE.Object3D[] = [];
  private readonly hitTargetsScratch: THREE.Object3D[] = [];

  // Animation & interaction state machine
  private isUserInteracting = false;
  private idleResumeTimer = 0;
  private explodeTarget = 0;
  private explodeCurrent = 0;
  private explodeCoreFollow = 0;
  private explodeCoreVel = 0;
  private activeChamber: ChamberIndex | null = null;
  private lastIsolatedChamber: ChamberIndex | null = null;
  private hoveredChamber: ChamberIndex | null = null;
  private readonly hoverBlends: [number, number, number] = [0, 0, 0];
  private stage: StagePhase = "overview";
  private activePhotoIndex = 0;
  private isolationCurrent = 0;
  private currentConfig: CapsuleCustomization = DEFAULT_CUSTOMIZATION;
  private autoOrbitEnabled = true;

  // Chamber-specific Beat B open timelines (0..1, interruptible)
  private noteOpenProgress = 0;
  private wishOpenProgress = 0;
  private wishPopOvershoot = 0;
  private wishRingTime = 0;
  private lockShakeChamber: ChamberIndex | null = null;
  private lockShakeTime = 0;

  private noteActive = false;
  private wishActive = false;
  private sealSpinRemaining = 0;
  private elapsed = 0;

  // Subtle idle pointer micro-tilt parallax & cursor specular arc
  private pointerNdcX = 0;
  private pointerNdcY = 0;
  private pointerTiltTargetX = 0;
  private pointerTiltTargetY = 0;
  private pointerTiltX = 0;
  private pointerTiltY = 0;
  private cursorLightX = 0.8;
  private cursorLightY = 0.7;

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
  private presetAzimuthTarget: number | null = null;
  private targetLookY = 0.02;
  private readonly sphericalTmp = new THREE.Spherical();
  private readonly vecTmp = new THREE.Vector3();
  private readonly dummyMatrix = new THREE.Matrix4();
  private readonly dummyPos = new THREE.Vector3();
  private readonly dummyQuat = new THREE.Quaternion();
  private readonly dummyScale = new THREE.Vector3(1, 1, 1);

  constructor(domElement: HTMLElement, profile: DeviceQualityProfile = detectDeviceProfile()) {
    this.profile = profile;
    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(32, 1, 0.04, 45);
    this.camera.position.set(1.2, 0.72, 4.95);

    this.controls = new OrbitControls(this.camera, domElement);
    this.controls.target.set(0, 0.02, 0);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.075;
    this.controls.enablePan = false;
    this.controls.enableZoom = true;
    this.controls.zoomSpeed = 0.76;
    this.controls.minDistance = 1.85;
    this.controls.maxDistance = 10.6;
    this.controls.rotateSpeed = 0.66;
    this.controls.minPolarAngle = THREE.MathUtils.degToRad(40);
    this.controls.maxPolarAngle = THREE.MathUtils.degToRad(102);
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.62;

    this.controls.addEventListener("start", this.handleOrbitStart);
    this.controls.addEventListener("end", this.handleOrbitEnd);

    this.materials = createPrecisionMaterialBank(profile.pbrTextureSize, profile.maxAnisotropy);
    for (const key of Object.keys(this.materials.primary) as CapsuleMaterialKey[]) {
      const baseClone = this.materials.primary[key].clone();
      const topClone = this.materials.primary[key].clone();
      this.basePrimaryMats[key] = baseClone;
      this.topPrimaryMats[key] = topClone;
      this.allClonedMaterials.push(baseClone, topClone);
    }

    this.capsuleRoot = new THREE.Group();
    this.scene.add(this.capsuleRoot);

    // 1. Studio Product Lighting + Cursor-Tracked Specular Softbox Accent Light
    const initialPreset = STUDIO_RIG_PRESETS.obsidian;
    this.keyLight = new THREE.DirectionalLight(initialPreset.keyColor, initialPreset.keyIntensity);
    this.keyLight.position.set(3.4, 4.8, 3.9);

    this.rimLight = new THREE.DirectionalLight(initialPreset.rimColor, initialPreset.rimIntensity);
    this.rimLight.position.set(-4.0, 2.5, -3.5);

    this.fillLight = new THREE.DirectionalLight(initialPreset.fillColor, initialPreset.fillIntensity);
    this.fillLight.position.set(-3.0, 0.3, 3.8);

    this.cursorSpecularLight = new THREE.PointLight("#FFFFFF", 1.35, 9.5, 1.4);
    this.cursorSpecularLight.position.set(0.8, 0.7, 3.15);

    this.scene.add(this.keyLight, this.rimLight, this.fillLight, this.cursorSpecularLight);

    // 2. Subtle Atmospheric Studio Dust Motes (Points with soft radial alpha sprite)
    const moteCount = profile.dustMoteCount;
    this.dustBasePositions = new Float32Array(moteCount * 3);
    this.dustPhases = new Float32Array(moteCount);
    const livePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i += 1) {
      const angle = (i / moteCount) * Math.PI * 2 + (i % 5) * 0.43;
      const radius = 0.85 + ((i * 37) % 19) * 0.085;
      const px = Math.cos(angle) * radius;
      const py = (((i * 29) % 23) / 23 - 0.5) * 2.5;
      const pz = Math.sin(angle) * radius;
      this.dustBasePositions[i * 3] = px;
      this.dustBasePositions[i * 3 + 1] = py;
      this.dustBasePositions[i * 3 + 2] = pz;
      livePos[i * 3] = px;
      livePos[i * 3 + 1] = py;
      livePos[i * 3 + 2] = pz;
      this.dustPhases[i] = i * 1.17;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute("position", new THREE.BufferAttribute(livePos, 3));
    this.dustPoints = new THREE.Points(dustGeo, this.materials.dustMote);
    this.scene.add(this.dustPoints);

    // 3. Single procedural Gaussian ambient-occlusion contact shadow plane
    this.contactShadowMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.35, 2.35),
      this.materials.contactShadow,
    );
    this.contactShadowMesh.rotation.x = -Math.PI / 2;
    this.contactShadowMesh.position.y = -1.16;
    this.scene.add(this.contactShadowMesh);

    // 4. Modular Sculpted Chronometer Sub-Assemblies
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
    this.wishLight = new THREE.PointLight("#FFB86B", 0.78, 1.45, 2);
    this.wishLight.position.set(0, -0.45, 0.06);

    this.buildBaseCap();
    this.buildChamber03();
    this.buildMidLowerDivider();
    this.buildChamber02();
    this.buildMidUpperDivider();
    this.buildChamber01();
    this.buildTopCap();
    this.buildExternalTensionRods();

    // Clone materials per assembly group so opacity & depthWrite fade independently
    this.registerFadeGroup(this.baseCapGroup);
    this.registerFadeGroup(this.chamber03CoreGroup);
    this.registerFadeGroup(this.chamber03SleeveGroup);
    this.registerFadeGroup(this.midLowerDividerGroup);
    this.registerFadeGroup(this.chamber02CoreGroup);
    this.registerFadeGroup(this.chamber02SleeveGroup);
    this.registerFadeGroup(this.midUpperDividerGroup);
    this.registerFadeGroup(this.chamber01CoreGroup);
    this.registerFadeGroup(this.chamber01SleeveGroup);
    this.registerFadeGroup(this.topCapGroup);
    this.registerFadeGroup(this.externalRodsGroup);

    this.syncDynamicMaterialRefs();
    this.rebuildPhotoCards([]);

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

  private registerFadeGroup(group: THREE.Group): void {
    const groupClones = new Map<THREE.Material, THREE.Material>();
    const entries: ManagedMaterialEntry[] = [];

    group.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (obj.material === this.materials.hitProxy) return;
      if (obj === this.baseCapBodyMesh || obj === this.topCapBodyMesh) return;

      const cloneOne = (src: THREE.Material): THREE.Material => {
        const existing = groupClones.get(src);
        if (existing) return existing;
        const cloned = src.clone();
        groupClones.set(src, cloned);
        this.allClonedMaterials.push(cloned);
        entries.push({
          material: cloned,
          baseOpacity: src.opacity,
          baseTransparent: src.transparent,
          baseDepthWrite: src.depthWrite,
        });
        return cloned;
      };

      if (Array.isArray(obj.material)) {
        obj.material = obj.material.map(cloneOne);
      } else if (obj.material) {
        obj.material = cloneOne(obj.material);
      }
    });

    this.fadeGroups.set(group, { group, entries, alpha: 1 });
  }

  private syncDynamicMaterialRefs(): void {
    this.waxSealMats = [];
    this.waxSealGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshPhysicalMaterial) {
        if (obj.material.color.getHexString() === this.materials.vermilionWax.color.getHexString()) {
          this.waxSealMats.push(obj.material);
        }
      }
    });

    if (this.wishFilamentMesh.material instanceof THREE.MeshStandardMaterial) {
      this.wishFilamentMat = this.wishFilamentMesh.material;
    }
    if (this.wishStarMesh && this.wishStarMesh.material instanceof THREE.MeshPhysicalMaterial) {
      this.wishStarMat = this.wishStarMesh.material;
    }
    if (this.wishRingA && this.wishRingA.material instanceof THREE.MeshBasicMaterial) {
      this.wishRingMatA = this.wishRingA.material;
    }
    if (this.wishRingB && this.wishRingB.material instanceof THREE.MeshBasicMaterial) {
      this.wishRingMatB = this.wishRingB.material;
    }

    this.topCapGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.geometry instanceof THREE.SphereGeometry) {
        if (obj.material instanceof THREE.MeshPhysicalMaterial) {
          this.rubyMat = obj.material;
        }
      }
    });

    const captureTrimMats = (sleeveGroup: THREE.Group, ch: ChamberIndex) => {
      this.chamberTrimMats[ch] = [];
      sleeveGroup.traverse((obj) => {
        if (
          obj instanceof THREE.Mesh &&
          obj.geometry instanceof THREE.TorusGeometry &&
          obj.material instanceof THREE.MeshPhysicalMaterial &&
          obj.userData?.isHoverTrim === true
        ) {
          this.chamberTrimMats[ch].push(obj.material);
        }
      });
    };
    captureTrimMats(this.chamber01SleeveGroup, 1);
    captureTrimMats(this.chamber02SleeveGroup, 2);
    captureTrimMats(this.chamber03SleeveGroup, 3);
  }

  private setFadeGroupAlpha(group: THREE.Group, alpha: number): void {
    const rec = this.fadeGroups.get(group);
    if (!rec) return;
    const clamped = THREE.MathUtils.clamp(alpha, 0, 1);
    rec.alpha = clamped;

    if (clamped <= 0.02) {
      group.visible = false;
      for (let i = 0; i < rec.entries.length; i += 1) {
        rec.entries[i].material.opacity = 0;
      }
      return;
    }

    group.visible = true;
    const isFading = clamped < 0.995;
    for (let i = 0; i < rec.entries.length; i += 1) {
      const entry = rec.entries[i];
      entry.material.opacity = entry.baseOpacity * clamped;
      entry.material.transparent = entry.baseTransparent || isFading;
      entry.material.depthWrite = isFading ? false : entry.baseDepthWrite;
    }

    if (group === this.baseCapGroup) {
      const mat = this.basePrimaryMats[this.activeMaterialKey];
      const baseOp = this.materials.primary[this.activeMaterialKey].opacity;
      const baseTrans = this.materials.primary[this.activeMaterialKey].transparent;
      const baseDW = this.materials.primary[this.activeMaterialKey].depthWrite;
      mat.opacity = baseOp * clamped;
      mat.transparent = baseTrans || isFading;
      mat.depthWrite = isFading ? false : baseDW;
    } else if (group === this.topCapGroup) {
      const mat = this.topPrimaryMats[this.activeMaterialKey];
      const baseOp = this.materials.primary[this.activeMaterialKey].opacity;
      const baseTrans = this.materials.primary[this.activeMaterialKey].transparent;
      const baseDW = this.materials.primary[this.activeMaterialKey].depthWrite;
      mat.opacity = baseOp * clamped;
      mat.transparent = baseTrans || isFading;
      mat.depthWrite = isFading ? false : baseDW;
    }

    if (group === this.chamber01CoreGroup) {
      for (let i = 0; i < this.photoCards.length; i += 1) {
        const card = this.photoCards[i];
        card.frontMat.opacity = clamped;
        card.frontMat.transparent = isFading;
        card.frontMat.depthWrite = !isFading;

        card.backMat.opacity = clamped;
        card.backMat.transparent = isFading;
        card.backMat.depthWrite = !isFading;

        card.edgeMat.opacity = clamped;
        card.edgeMat.transparent = isFading;
        card.edgeMat.depthWrite = !isFading;

        card.clipMat.opacity = clamped;
        card.clipMat.transparent = isFading;
        card.clipMat.depthWrite = !isFading;
      }
    }
  }

  private handleOrbitStart = (): void => {
    this.isUserInteracting = true;
    this.presetDistTarget = null;
    this.presetPolarTarget = null;
    this.presetAzimuthTarget = null;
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
    const segs = this.profile.radialSegments;

    const outer = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, height, segs, 1, true),
      this.materials.opticalGlassOuter,
    );
    outer.position.y = yCenter;

    const inner = new THREE.Mesh(
      new THREE.CylinderGeometry(radius - 0.008, radius - 0.008, height - 0.006, segs, 1, true),
      this.materials.opticalGlassInner,
    );
    inner.position.y = yCenter;

    // Frosted ground-glass beveled lip rings where cylinder seats into metal grooves
    const botFrostedLip = new THREE.Mesh(
      new THREE.CylinderGeometry(radius - 0.001, radius - 0.006, 0.016, segs, 1, true),
      this.materials.frostedGlassLip,
    );
    botFrostedLip.position.y = yCenter - height * 0.5 + 0.008;

    const topFrostedLip = new THREE.Mesh(
      new THREE.CylinderGeometry(radius - 0.006, radius - 0.001, 0.016, segs, 1, true),
      this.materials.frostedGlassLip,
    );
    topFrostedLip.position.y = yCenter + height * 0.5 - 0.008;

    const botTrim = new THREE.Mesh(
      new THREE.TorusGeometry(radius + 0.004, 0.0085, 10, segs),
      this.materials.titaniumDivider,
    );
    botTrim.rotation.x = Math.PI / 2;
    botTrim.position.y = yCenter - height * 0.5;
    botTrim.userData = { isHoverTrim: true };

    const topTrim = new THREE.Mesh(
      new THREE.TorusGeometry(radius + 0.004, 0.0085, 10, segs),
      this.materials.titaniumDivider,
    );
    topTrim.rotation.x = Math.PI / 2;
    topTrim.position.y = yCenter + height * 0.5;
    topTrim.userData = { isHoverTrim: true };

    const hit = new THREE.Mesh(
      new THREE.CylinderGeometry(radius + 0.05, radius + 0.05, height + 0.02, 16),
      this.materials.hitProxy,
    );
    hit.position.y = yCenter;
    hit.userData = { chamber, isChamberObject: false };
    this.sleeveHitMeshes.push(hit);

    parent.add(outer, inner, botFrostedLip, topFrostedLip, botTrim, topTrim, hit);
  }

  private buildPrecisionDivider(parent: THREE.Group, radius: number, yCenter: number): void {
    const segs = this.profile.radialSegments;

    const coreBand = new THREE.Mesh(
      new THREE.CylinderGeometry(radius + 0.006, radius + 0.006, 0.036, segs),
      this.materials.titaniumDivider,
    );
    coreBand.position.y = yCenter;

    const bevelRing = new THREE.Mesh(
      new THREE.RingGeometry(radius - 0.068, radius + 0.006, segs),
      this.materials.titaniumBevelTop,
    );
    bevelRing.rotation.x = -Math.PI / 2;
    bevelRing.position.y = yCenter + 0.0185;

    const lowerChamfer = new THREE.Mesh(
      new THREE.TorusGeometry(radius + 0.004, 0.008, 10, segs),
      this.materials.titaniumDivider,
    );
    lowerChamfer.rotation.x = Math.PI / 2;
    lowerChamfer.position.y = yCenter - 0.018;

    const upperChamfer = new THREE.Mesh(
      new THREE.TorusGeometry(radius + 0.004, 0.008, 10, segs),
      this.materials.titaniumDivider,
    );
    upperChamfer.rotation.x = Math.PI / 2;
    upperChamfer.position.y = yCenter + 0.018;

    const recessedGroove = new THREE.Mesh(
      new THREE.TorusGeometry(radius + 0.005, 0.004, 8, segs),
      this.materials.cradleDark,
    );
    recessedGroove.rotation.x = Math.PI / 2;
    recessedGroove.position.y = yCenter;

    parent.add(coreBand, bevelRing, lowerChamfer, upperChamfer, recessedGroove);
  }

  private buildMicroCrownScrews(radius: number, yPos: number, tiltOut: number, count = 8): THREE.InstancedMesh {
    const pinGeo = new THREE.CylinderGeometry(0.009, 0.009, 0.006, 8);
    const instanced = new THREE.InstancedMesh(pinGeo, this.materials.titaniumDivider, count);
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * Math.PI * 2 + Math.PI / count;
      this.dummyPos.set(Math.cos(a) * radius, yPos, Math.sin(a) * radius);
      this.dummyQuat.setFromAxisAngle(new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)), tiltOut);
      this.dummyMatrix.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
      instanced.setMatrixAt(i, this.dummyMatrix);
    }
    instanced.instanceMatrix.needsUpdate = true;
    return instanced;
  }

  private buildBaseCap(): void {
    const segs = this.profile.radialSegments;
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
      new THREE.LatheGeometry(profile, segs),
      this.basePrimaryMats.charcoal,
    );
    this.baseCapBodyMesh = body;

    // Radial lathe-turned brushed underside & upper seating face
    const bottomLatheFace = new THREE.Mesh(
      new THREE.CircleGeometry(0.318, segs),
      this.materials.crownFace,
    );
    bottomLatheFace.rotation.x = Math.PI / 2;
    bottomLatheFace.position.y = -1.0105;

    const knurlBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.438, 0.438, 0.088, segs, 1, true),
      this.materials.knurledCollar,
    );
    knurlBand.position.y = -0.875;

    const titaniumLip = new THREE.Mesh(
      new THREE.TorusGeometry(0.422, 0.01, 12, segs),
      this.materials.titaniumDivider,
    );
    titaniumLip.rotation.x = Math.PI / 2;
    titaniumLip.position.y = -0.744;

    const lowerChamferRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.412, 0.0045, 8, segs),
      this.materials.titaniumDivider,
    );
    lowerChamferRing.rotation.x = Math.PI / 2;
    lowerChamferRing.position.y = -0.975;

    const microScrews = this.buildMicroCrownScrews(0.382, -0.988, -0.35, 8);

    const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.28, 16), this.materials.hitProxy);
    hit.position.y = -0.87;
    hit.userData = { chamber: 3, isChamberObject: false };
    this.sleeveHitMeshes.push(hit);

    this.baseCapGroup.add(body, bottomLatheFace, knurlBand, titaniumLip, lowerChamferRing, microScrews, hit);
  }

  private buildChamber03(): void {
    const segs = Math.min(this.profile.radialSegments, 48);
    // Spun-brass shimmer cradle base suspending translucent vellum scroll, tungsten filament & sculpted 3D star
    const cradleBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.082, 0.104, 0.032, segs),
      this.materials.spunBrass,
    );
    cradleBase.position.y = -0.715;

    const cradleTopRing = new THREE.Mesh(
      new THREE.CircleGeometry(0.081, segs),
      this.materials.spunBrass,
    );
    cradleTopRing.rotation.x = -Math.PI / 2;
    cradleTopRing.position.y = -0.6985;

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
    scrollCylinder.rotation.z = 0.035;

    const scrollTie = new THREE.Mesh(
      new THREE.TorusGeometry(0.128, 0.0055, 8, 32),
      this.materials.vermilionWax,
    );
    scrollTie.rotation.x = Math.PI / 2;

    this.wishScrollGroup.position.y = -0.475;
    this.wishScrollGroup.add(scrollCylinder, scrollTie);

    this.wishStarMesh = new THREE.Mesh(
      createFacetedHorologicalStarGeometry(0.088, 0.054, 0.024, 0.022),
      this.materials.horologicalStarGold,
    );
    const starJewelRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.024, 0.0025, 8, 24),
      this.materials.champagneBrass,
    );
    this.wishStarGroup.add(this.wishStarMesh, starJewelRing);
    this.wishStarGroup.position.set(0, -0.49, 0.015);
    this.wishStarGroup.scale.setScalar(0.5);

    this.wishRingA = new THREE.Mesh(
      new THREE.TorusGeometry(0.11, 0.0024, 8, 48),
      this.materials.wishRingGlow.clone(),
    );
    this.wishRingA.rotation.x = Math.PI / 2;
    this.wishRingA.position.y = -0.31;

    this.wishRingB = new THREE.Mesh(
      new THREE.TorusGeometry(0.11, 0.002, 8, 48),
      this.materials.wishRingGlow.clone(),
    );
    this.wishRingB.rotation.x = Math.PI / 2;
    this.wishRingB.position.y = -0.31;

    const wishCoreHit = new THREE.Mesh(
      new THREE.CylinderGeometry(0.17, 0.17, 0.42, 16),
      this.materials.hitProxy,
    );
    wishCoreHit.position.y = -0.46;
    wishCoreHit.userData = { chamber: 3, isChamberObject: true };
    this.chamberObjectHitMeshes.push(wishCoreHit);

    this.wishCoreInnerGroup.add(this.wishFilamentMesh, wireRingTop, wireRingBot);

    this.chamber03CoreGroup.add(
      cradleBase,
      cradleTopRing,
      this.wishCoreInnerGroup,
      this.wishLight,
      this.wishScrollGroup,
      this.wishStarGroup,
      this.wishRingA,
      this.wishRingB,
      wishCoreHit,
    );

    this.buildOpticalSleeve(this.chamber03SleeveGroup, 0.395, 0.49, -0.48, 3);
  }

  private buildMidLowerDivider(): void {
    this.buildPrecisionDivider(this.midLowerDividerGroup, 0.405, -0.195);
  }

  private buildChamber02(): void {
    const cradle = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.03, 0.075),
      this.materials.cradleDark,
    );
    cradle.position.set(0, -0.04, -0.042);

    const cradleSpine = new THREE.Mesh(
      new THREE.BoxGeometry(0.028, 0.28, 0.032),
      this.materials.spineMetal,
    );
    cradleSpine.position.set(0, 0.095, -0.068);

    const envelopeWidth = 0.32;
    const envelopeHeight = 0.22;

    const envelopeBackPanel = new THREE.Mesh(
      new THREE.BoxGeometry(envelopeWidth, envelopeHeight, 0.004),
      this.materials.envelopeFlapPaper,
    );
    envelopeBackPanel.position.z = -0.004;
    envelopeBackPanel.userData = { chamber: 2, isChamberObject: true };
    this.chamberObjectHitMeshes.push(envelopeBackPanel);

    const pocketInteriorShadow = new THREE.Mesh(
      new THREE.BoxGeometry(envelopeWidth - 0.024, 0.008, 0.0012),
      this.materials.cradleDark,
    );
    pocketInteriorShadow.position.set(0, envelopeHeight * 0.5 - 0.005, -0.0012);

    const letterInsertMesh = new THREE.Mesh(
      new THREE.BoxGeometry(envelopeWidth - 0.036, envelopeHeight - 0.028, 0.0024),
      this.materials.innerLetterPaper,
    );
    letterInsertMesh.userData = { chamber: 2, isChamberObject: true };
    this.chamberObjectHitMeshes.push(letterInsertMesh);
    this.letterInsertGroup.add(letterInsertMesh);
    this.letterInsertGroup.position.set(0, -0.004, 0.0012);

    const envelopeFrontPocket = new THREE.Mesh(
      new THREE.BoxGeometry(envelopeWidth, envelopeHeight - 0.008, 0.0036),
      this.materials.letterPaper,
    );
    envelopeFrontPocket.position.set(0, -0.004, 0.0052);
    envelopeFrontPocket.userData = { chamber: 2, isChamberObject: true };
    this.chamberObjectHitMeshes.push(envelopeFrontPocket);

    const flapMesh = new THREE.Mesh(
      createEnvelopeFlapGeometry(envelopeWidth - 0.002, 0.118, 0.0034),
      this.materials.envelopeFlapPaper,
    );
    flapMesh.userData = { chamber: 2, isChamberObject: true };
    this.chamberObjectHitMeshes.push(flapMesh);
    this.envelopeFlapPivot.add(flapMesh);
    this.envelopeFlapPivot.position.set(0, envelopeHeight * 0.5, 0.0088);

    const sealOuterRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.048, 0.0038, 10, 28),
      this.materials.champagneBrass,
    );
    sealOuterRing.position.z = 0.004;

    const sealBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.044, 0.049, 0.009, 28),
      this.materials.vermilionWax,
    );
    sealBase.rotation.x = Math.PI / 2;
    sealBase.position.z = 0.006;
    sealBase.userData = { chamber: 2, isChamberObject: true };
    this.chamberObjectHitMeshes.push(sealBase);

    const sealFace = new THREE.Mesh(
      new THREE.CircleGeometry(0.039, 28),
      this.materials.vermilionWaxFace,
    );
    sealFace.position.z = 0.011;
    sealFace.userData = { chamber: 2, isChamberObject: true };
    this.chamberObjectHitMeshes.push(sealFace);

    this.waxSealGroup.add(sealOuterRing, sealBase, sealFace);
    this.waxSealGroup.position.set(0, -0.008, 0.0145);

    this.envelopeAssembly.add(
      envelopeBackPanel,
      pocketInteriorShadow,
      this.letterInsertGroup,
      envelopeFrontPocket,
      this.envelopeFlapPivot,
      this.waxSealGroup,
    );
    this.envelopeAssembly.position.set(0, 0.11, 0.015);
    this.envelopeAssembly.rotation.set(-0.14, 0.12, 0.03);

    this.chamber02CoreGroup.add(cradle, cradleSpine, this.envelopeAssembly);
    this.buildOpticalSleeve(this.chamber02SleeveGroup, 0.39, 0.47, 0.095, 2);
  }

  private buildMidUpperDivider(): void {
    this.buildPrecisionDivider(this.midUpperDividerGroup, 0.398, 0.37);
  }

  private buildChamber01(): void {
    // Repositioned brushed-metal gallery stand cleanly BEHIND prints (-Z) so zero metal intersects front photo faces
    const standBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.062, 0.018, 24),
      this.materials.cradleDark,
    );
    standBase.position.set(0, 0.455, -0.118);

    const spine = new THREE.Mesh(
      new THREE.BoxGeometry(0.024, 0.355, 0.024),
      this.materials.spineMetal,
    );
    spine.position.set(0, 0.635, -0.118);

    const rearArm = new THREE.Mesh(
      new THREE.BoxGeometry(0.024, 0.015, 0.05),
      this.materials.titaniumDivider,
    );
    rearArm.position.set(0, 0.778, -0.095);

    this.chamber01StandRail = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.013, 0.014),
      this.materials.titaniumDivider,
    );
    this.chamber01StandRail.position.set(0, 0.778, -0.072);

    this.chamber01CoreGroup.add(
      standBase,
      spine,
      rearArm,
      this.chamber01StandRail,
      this.chamber01CardsContainer,
    );
    this.buildOpticalSleeve(this.chamber01SleeveGroup, 0.382, 0.45, 0.645, 1);
  }

  private disposePhotoCards(): void {
    for (const card of this.photoCards) {
      card.cardGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          const posIdx = this.chamberObjectHitMeshes.indexOf(obj);
          if (posIdx >= 0) this.chamberObjectHitMeshes.splice(posIdx, 1);
          obj.geometry?.dispose();
        }
      });
      card.clipGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh) obj.geometry?.dispose();
      });
      card.customTex?.dispose();
      card.defaultTex?.dispose();
      card.backTex.dispose();
      card.frontMat.dispose();
      card.backMat.dispose();
      card.edgeMat.dispose();
      card.clipMat.dispose();
    }
    this.photoCards = [];
    this.chamber01CardsContainer.clear();
  }

  private rebuildPhotoCards(urls: string[]): void {
    this.photoLoadToken += 1;
    const loadToken = this.photoLoadToken;
    this.disposePhotoCards();

    const displayUrls = urls.slice(0, 6);
    const count = displayUrls.length > 0 ? displayUrls.length : 2;
    const isUsingCustom = displayUrls.length > 0;

    let cardW = 0.19;
    let cardH = 0.244;
    let spanHalf = 0.115;

    if (count === 1) {
      cardW = 0.215;
      cardH = 0.272;
      spanHalf = 0;
    } else if (count === 2) {
      cardW = 0.185;
      cardH = 0.238;
      spanHalf = 0.112;
    } else if (count === 3) {
      cardW = 0.158;
      cardH = 0.206;
      spanHalf = 0.172;
    } else {
      cardW = Math.min(0.138, 0.48 / count);
      cardH = cardW * 1.28;
      spanHalf = 0.2;
    }

    if (this.chamber01StandRail) {
      const targetRailW = Math.max(0.18, spanHalf * 2 + cardW * 0.55);
      this.chamber01StandRail.scale.x = targetRailW / 0.4;
    }

    const topEdgeY = 0.772;
    const centerY = topEdgeY - cardH * 0.5;
    const currentAlpha = this.fadeGroups.get(this.chamber01CoreGroup)?.alpha ?? 1;
    const isFading = currentAlpha < 0.995;

    for (let i = 0; i < count; i += 1) {
      const u = count === 1 ? 0 : (i / (count - 1)) * 2 - 1;
      const baseX = u * spanHalf;
      const baseZ = count === 1 ? 0.036 : 0.048 - 0.03 * u * u;
      const baseRotY = count === 1 ? 0 : -u * 0.22;

      const variant = (i % 3) as 0 | 1 | 2;
      const defaultTex = createArchivalPhotoTexture(variant, this.profile.maxAnisotropy);
      const backTex = createArchivalBackTexture(`0${i + 1} · ARCHIVE`, this.profile.maxAnisotropy);

      // Cotton-paper grain bump + satin photo-emulsion vs. matte paper border roughness contrast
      const frontMat = new THREE.MeshPhysicalMaterial({
        map: defaultTex,
        bumpMap: this.materials.photoPaperBump,
        bumpScale: 0.0025,
        roughnessMap: this.materials.photoPaperRoughness,
        roughness: 0.78,
        metalness: 0.0,
        clearcoat: 0.28,
        clearcoatRoughness: 0.2,
        opacity: currentAlpha,
        transparent: isFading,
        depthWrite: !isFading,
      });
      const backMat = new THREE.MeshStandardMaterial({
        map: backTex,
        bumpMap: this.materials.photoPaperBump,
        bumpScale: 0.002,
        roughness: 0.88,
        metalness: 0.0,
        opacity: currentAlpha,
        transparent: isFading,
        depthWrite: !isFading,
      });
      const edgeMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color("#EAE6DC"),
        roughness: 0.86,
        metalness: 0.0,
        opacity: currentAlpha,
        transparent: isFading,
        depthWrite: !isFading,
      });
      const clipMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color("#CBB17A"),
        metalness: 0.85,
        roughness: 0.26,
        opacity: currentAlpha,
        transparent: isFading,
        depthWrite: !isFading,
      });

      const cardGroup = new THREE.Group();
      const cardMesh = new THREE.Mesh(
        createCurvedPrintBoxGeometry(cardW, cardH, 0.0054),
        [edgeMat, edgeMat, edgeMat, edgeMat, frontMat, backMat],
      );
      cardMesh.userData = { chamber: 1, photoIndex: i, isChamberObject: true };
      this.chamberObjectHitMeshes.push(cardMesh);
      cardGroup.add(cardMesh);
      cardGroup.position.set(baseX, centerY, baseZ);
      cardGroup.rotation.set(0, baseRotY, 0);

      // Tiny top-border clip seated cleanly behind the top paper margin + rear strut to rail (z = -0.072)
      // At x = 0 of the print, curved z center is baseZ - 0.005; back face is baseZ - 0.0077
      const clipGroup = new THREE.Group();
      const clipBackPlate = new THREE.Mesh(
        new THREE.BoxGeometry(0.022, 0.012, 0.004),
        clipMat,
      );
      clipBackPlate.position.set(baseX, topEdgeY - 0.002, baseZ - 0.01);
      clipBackPlate.rotation.y = baseRotY;

      const clipTopLip = new THREE.Mesh(
        new THREE.BoxGeometry(0.022, 0.0035, 0.0095),
        clipMat,
      );
      clipTopLip.position.set(baseX, topEdgeY + 0.0025, baseZ - 0.0065);
      clipTopLip.rotation.y = baseRotY;

      const strutEndZ = baseZ - 0.011;
      const strutDepth = Math.max(0.02, strutEndZ - -0.072);
      const rearStrut = new THREE.Mesh(
        new THREE.BoxGeometry(0.007, 0.007, strutDepth),
        clipMat,
      );
      rearStrut.position.set(baseX, 0.778, -0.072 + strutDepth * 0.5);

      clipGroup.add(clipBackPlate, clipTopLip, rearStrut);
      this.chamber01CardsContainer.add(clipGroup, cardGroup);

      const entry: PhotoCardEntry = {
        cardGroup,
        clipGroup,
        frontMat,
        backMat,
        edgeMat,
        clipMat,
        baseX,
        baseY: centerY,
        baseZ,
        baseRotY,
        cardWidth: cardW,
        cardHeight: cardH,
        liftProgress: 0,
        photoIndex: i,
        customTex: null,
        defaultTex,
        backTex,
      };
      this.photoCards.push(entry);

      if (isUsingCustom && displayUrls[i]) {
        const url = displayUrls[i];
        createPhotoTextureFromUrl(url, `0${i + 1} · 2026`, this.profile.maxAnisotropy)
          .then((tex) => {
            if (loadToken !== this.photoLoadToken) {
              tex.dispose();
              return;
            }
            entry.customTex?.dispose();
            entry.customTex = tex;
            entry.frontMat.map = tex;
            entry.frontMat.needsUpdate = true;
          })
          .catch(() => {
            // Keep crisp archival fallback texture
          });
      }
    }
  }

  private buildTopCap(): void {
    const segs = this.profile.radialSegments;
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
      new THREE.LatheGeometry(profile, segs),
      this.topPrimaryMats.charcoal,
    );
    this.topCapBodyMesh = body;

    // Radial lathe-turned brushed crown top disc
    const topLatheFace = new THREE.Mesh(
      new THREE.CircleGeometry(0.283, segs),
      this.materials.crownFace,
    );
    topLatheFace.rotation.x = -Math.PI / 2;
    topLatheFace.position.y = 1.0585;

    const knurlBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.409, 0.409, 0.064, segs, 1, true),
      this.materials.knurledCollar,
    );
    knurlBand.position.y = 0.945;

    const bezelLip = new THREE.Mesh(
      new THREE.TorusGeometry(0.404, 0.0095, 12, segs),
      this.materials.titaniumDivider,
    );
    bezelLip.rotation.x = Math.PI / 2;
    bezelLip.position.y = 0.895;

    const topChamferRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.381, 0.0045, 8, segs),
      this.materials.titaniumDivider,
    );
    topChamferRing.rotation.x = Math.PI / 2;
    topChamferRing.position.y = 1.03;

    const microScrews = this.buildMicroCrownScrews(0.34, 1.044, 0.28, 8);

    // Sapphire status ruby with machined bezel collar + subtle caustic reflection rim
    const rubyCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.027, 0.01, 24),
      this.materials.titaniumDivider,
    );
    rubyCollar.position.set(0, 1.001, 0.391);
    rubyCollar.rotation.x = Math.PI / 2 - 0.35;

    const rubyCup = new THREE.Mesh(
      new THREE.TorusGeometry(0.021, 0.0042, 10, 24),
      this.materials.titaniumDivider,
    );
    rubyCup.position.set(0, 1.003, 0.396);
    rubyCup.rotation.x = -0.35;

    const ruby = new THREE.Mesh(
      new THREE.SphereGeometry(0.0155, 16, 16),
      this.materials.vermilionRuby,
    );
    ruby.position.set(0, 1.001, 0.396);

    const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.22, 16), this.materials.hitProxy);
    hit.position.y = 0.98;
    hit.userData = { chamber: 1, isChamberObject: false };
    this.sleeveHitMeshes.push(hit);

    this.topCapGroup.add(
      body,
      topLatheFace,
      knurlBand,
      bezelLip,
      topChamferRing,
      microScrews,
      rubyCollar,
      rubyCup,
      ruby,
      hit,
    );
  }

  private buildExternalTensionRods(): void {
    const rodGeo = new THREE.CylinderGeometry(0.0095, 0.0095, 1.88, 12);
    const hexGeo = new THREE.CylinderGeometry(0.023, 0.023, 0.032, 6);
    const collarGeo = new THREE.CylinderGeometry(0.0195, 0.0195, 0.028, 20);
    const armGeo = new THREE.BoxGeometry(0.026, 0.024, 0.075);

    for (let i = 0; i < 3; i += 1) {
      const angle = (i / 3) * Math.PI * 2 + Math.PI / 6;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const rx = cosA * 0.456;
      const rz = sinA * 0.456;

      const rod = new THREE.Mesh(rodGeo, this.materials.titaniumRod);
      rod.position.set(rx, 0.04, rz);
      this.externalRodShafts.push(rod);
      this.externalRodsGroup.add(rod);

      const armBot = new THREE.Mesh(armGeo, this.materials.titaniumDivider);
      armBot.position.set(cosA * 0.422, -0.85, sinA * 0.422);
      armBot.rotation.y = Math.atan2(cosA, sinA);
      const lugBot = new THREE.Mesh(collarGeo, this.materials.knurledCollar);
      lugBot.position.set(rx, -0.85, rz);
      const hexBot = new THREE.Mesh(hexGeo, this.materials.champagneBrass);
      hexBot.position.set(rx, -0.9, rz);
      this.externalHexBotNuts.push(hexBot);
      this.baseCapGroup.add(armBot, lugBot, hexBot);

      const armTop = new THREE.Mesh(armGeo, this.materials.titaniumDivider);
      armTop.position.set(cosA * 0.418, 0.94, sinA * 0.418);
      armTop.rotation.y = Math.atan2(cosA, sinA);
      const lugTop = new THREE.Mesh(collarGeo, this.materials.knurledCollar);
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
    const prevStage = this.stage;

    this.currentConfig = config.customization;
    this.explodeTarget = THREE.MathUtils.clamp(config.explodeProgress, 0, 1);
    this.activeChamber = config.activeChamber;
    if (config.activeChamber !== null) {
      this.lastIsolatedChamber = config.activeChamber;
      this.hoveredChamber = null;
    }
    this.stage = config.stage ?? (config.activeChamber !== null ? "inside" : "overview");
    this.activePhotoIndex = Math.max(0, config.activePhotoIndex ?? 0);
    this.autoOrbitEnabled = config.autoOrbit;

    const nextMatKey = config.customization.material;
    this.activeMaterialKey = nextMatKey;
    if (this.baseCapBodyMesh) {
      this.baseCapBodyMesh.material = this.basePrimaryMats[nextMatKey] ?? this.basePrimaryMats.charcoal;
    }
    if (this.topCapBodyMesh) {
      this.topCapBodyMesh.material = this.topPrimaryMats[nextMatKey] ?? this.topPrimaryMats.charcoal;
    }

    this.targetLightingRig = config.lightingRig;
    const preset = STUDIO_RIG_PRESETS[this.targetLightingRig];
    this.customLightScale = config.customization.environment.lightIntensity;
    this.keyColorTarget.set(preset.keyColor);
    this.rimColorTarget.set(preset.rimColor);
    this.fillColorTarget.set(preset.fillColor);
    this.cursorColorTarget.set(preset.keyColor);
    this.keyIntTarget = preset.keyIntensity * this.customLightScale;
    this.rimIntTarget = preset.rimIntensity * this.customLightScale;
    this.fillIntTarget = preset.fillIntensity * this.customLightScale;
    this.envIntTarget = preset.envIntensity;

    if (this.stage === "opened") {
      this.controls.enabled = false;
      this.controls.autoRotate = false;
    } else if (this.activeChamber !== null) {
      this.controls.enabled = true;
      this.controls.autoRotate = false;
      this.controls.minAzimuthAngle = -0.52;
      this.controls.maxAzimuthAngle = 0.52;
      this.controls.minPolarAngle = THREE.MathUtils.degToRad(62);
      this.controls.maxPolarAngle = THREE.MathUtils.degToRad(104);
      this.controls.minDistance = 0.92;
      this.controls.maxDistance = 3.1;
    } else {
      this.controls.enabled = true;
      this.controls.minAzimuthAngle = -Infinity;
      this.controls.maxAzimuthAngle = Infinity;
      this.controls.minPolarAngle = THREE.MathUtils.degToRad(40);
      this.controls.maxPolarAngle = THREE.MathUtils.degToRad(102);
      this.controls.minDistance = 1.85;
      this.controls.maxDistance = 10.6;
    }

    if (prevStage !== "opened" && this.stage === "opened" && this.activeChamber === 3) {
      this.wishRingTime = 0;
    }

    const modeChanged =
      Math.abs(prevExploded - this.explodeTarget) > 0.35 ||
      prevChamber !== this.activeChamber ||
      prevStage !== this.stage;
    if (modeChanged) {
      this.scheduleCameraForMode(prevChamber !== this.activeChamber || this.activeChamber === null);
    }
  }

  setLiveBindings(bindings: LiveCapsuleBindings): void {
    this.noteActive = bindings.noteHasText;
    this.wishActive = bindings.wishHasText;

    const key = bindings.photoUrls.join("|");
    if (key === this.lastPhotoKey) return;
    this.lastPhotoKey = key;
    this.lastPhotoUrls = bindings.photoUrls;
    this.rebuildPhotoCards(this.lastPhotoUrls);
  }

  setPointerParallax(nx: number, ny: number): void {
    this.pointerNdcX = THREE.MathUtils.clamp(nx, -1, 1);
    this.pointerNdcY = THREE.MathUtils.clamp(ny, -1, 1);
    this.pointerTiltTargetX = this.pointerNdcY * 0.045;
    this.pointerTiltTargetY = this.pointerNdcX * 0.055;
  }

  setHoveredChamber(chamber: ChamberIndex | null): void {
    if (this.stage !== "overview") {
      this.hoveredChamber = null;
      return;
    }
    this.hoveredChamber = chamber;
  }

  triggerLockShake(chamber: ChamberIndex): void {
    this.lockShakeChamber = chamber;
    this.lockShakeTime = 0.42;
  }

  triggerSealSequence(): void {
    this.explodeTarget = 0;
    this.activeChamber = null;
    this.hoveredChamber = null;
    this.stage = "overview";
    this.sealSpinRemaining = Math.PI * 0.5;
    this.scheduleCameraForMode(true);
  }

  resetView(): void {
    this.activeChamber = null;
    this.hoveredChamber = null;
    this.stage = "overview";
    this.controls.enabled = true;
    this.controls.minAzimuthAngle = -Infinity;
    this.controls.maxAzimuthAngle = Infinity;
    this.controls.minPolarAngle = THREE.MathUtils.degToRad(40);
    this.controls.maxPolarAngle = THREE.MathUtils.degToRad(102);
    this.controls.minDistance = 1.85;
    this.controls.maxDistance = 10.6;
    this.scheduleCameraForMode(true);
  }

  getStudioRingAngleDeg(): number {
    const az = this.controls.getAzimuthalAngle();
    const raw = this.pointerNdcX * 0.85 + Math.sin(az) * 1.1;
    return THREE.MathUtils.clamp(raw, -2.0, 2.0);
  }

  private scheduleCameraForMode(forcePolarReset = false): void {
    const isMobile = this.viewportWidth < 768;
    const isExploded = this.explodeTarget > 0.35;
    const drawerPad = this.drawerOpen && !isMobile ? 1.18 : 1.0;

    if (this.activeChamber === 1) {
      this.targetLookY = 0.655;
      this.presetDistTarget = (isMobile ? 2.25 : 1.46) * drawerPad;
      this.presetPolarTarget = THREE.MathUtils.degToRad(84);
      this.presetAzimuthTarget = 0.04;
    } else if (this.activeChamber === 2) {
      this.targetLookY = this.stage === "opened" ? 0.13 : 0.08;
      this.presetDistTarget = (isMobile ? 1.84 : 1.24) * drawerPad;
      this.presetPolarTarget = THREE.MathUtils.degToRad(84);
      this.presetAzimuthTarget = 0.06;
    } else if (this.activeChamber === 3) {
      this.targetLookY = this.stage === "opened" ? -0.44 : -0.52;
      this.presetDistTarget = (isMobile ? 2.02 : 1.44) * drawerPad;
      this.presetPolarTarget = THREE.MathUtils.degToRad(78);
      this.presetAzimuthTarget = 0.04;
    } else if (isExploded) {
      this.targetLookY = isMobile ? 0.24 : 0.28;
      this.presetDistTarget = this.baseCameraDist * (isMobile ? 1.28 : 1.46);
      if (forcePolarReset) {
        this.presetPolarTarget = THREE.MathUtils.degToRad(78);
        this.presetAzimuthTarget = null;
      }
    } else {
      this.targetLookY = 0.02;
      this.presetDistTarget = this.baseCameraDist * drawerPad;
      if (forcePolarReset) {
        this.presetPolarTarget = THREE.MathUtils.degToRad(78);
        this.presetAzimuthTarget = null;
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

    const aspect = this.viewportWidth / this.viewportHeight;
    this.camera.aspect = aspect;

    // Aspect-ratio-aware camera framing across ultrawide (21:9), laptops, tablets, and portrait phones
    const isMobile = this.viewportWidth < 768;
    const tanHalfV = Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
    const safeVerticalFraction = isMobile ? 0.62 : 0.72;
    const requiredHeightDist = (2.15 / safeVerticalFraction) / (2 * tanHalfV);
    const requiredWidthDist = (1.18 / Math.max(aspect, 0.42)) / (2 * tanHalfV);
    const computedDist = Math.max(requiredHeightDist, requiredWidthDist);

    if (isMobile) {
      this.baseCameraDist = THREE.MathUtils.clamp(computedDist, 6.4, 9.2);
      this.targetViewOffsetX = 0;
      this.targetViewOffsetY = Math.round(this.viewportHeight * 0.065);
    } else {
      this.baseCameraDist = THREE.MathUtils.clamp(computedDist, 4.95, 6.8);
      this.targetViewOffsetX = drawerOpen && this.viewportWidth >= 1024 ? 228 : 0;
      this.targetViewOffsetY = 0;
    }

    if (this.elapsed < 0.12) {
      this.vecTmp.set(0.24, 0.14, 0.96).normalize();
      this.camera.position.copy(this.controls.target).addScaledVector(this.vecTmp, this.baseCameraDist);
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

  raycastCapsule(
    clientX: number,
    clientY: number,
    allowDuringRelease = false,
  ): CapsuleRaycastResult {
    if ((!allowDuringRelease && this.isUserInteracting) || this.stage === "opened") {
      return { hit: false, chamber: null };
    }
    this.pointerNdc.set(
      (clientX / Math.max(this.viewportWidth, 1)) * 2 - 1,
      -(clientY / Math.max(this.viewportHeight, 1)) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    this.hitTargetsScratch.length = 0;
    if (this.activeChamber !== null) {
      for (let i = 0; i < this.chamberObjectHitMeshes.length; i += 1) {
        const obj = this.chamberObjectHitMeshes[i];
        if (obj.userData?.chamber === this.activeChamber && isBranchVisible(obj)) {
          this.hitTargetsScratch.push(obj);
        }
      }
      const hits = this.raycaster.intersectObjects(this.hitTargetsScratch, false);
      if (hits.length === 0) return { hit: false, chamber: null };
      const ud = hits[0].object.userData as {
        chamber?: ChamberIndex;
        photoIndex?: number;
        isChamberObject?: boolean;
      };
      return {
        hit: true,
        chamber: ud.chamber ?? this.activeChamber,
        photoIndex: ud.photoIndex,
        isChamberObject: Boolean(ud.isChamberObject),
      };
    }

    for (let i = 0; i < this.sleeveHitMeshes.length; i += 1) {
      const obj = this.sleeveHitMeshes[i];
      if (isBranchVisible(obj)) this.hitTargetsScratch.push(obj);
    }
    for (let i = 0; i < this.chamberObjectHitMeshes.length; i += 1) {
      const obj = this.chamberObjectHitMeshes[i];
      if (isBranchVisible(obj)) this.hitTargetsScratch.push(obj);
    }
    const hits = this.raycaster.intersectObjects(this.hitTargetsScratch, false);
    if (hits.length === 0) return { hit: false, chamber: null };
    const ud = hits[0].object.userData as {
      chamber?: ChamberIndex;
      photoIndex?: number;
      isChamberObject?: boolean;
    };
    return {
      hit: true,
      chamber: ud.chamber ?? null,
      photoIndex: ud.photoIndex,
      isChamberObject: Boolean(ud.isChamberObject),
    };
  }

  private applyIsolationToGroup(
    group: THREE.Group,
    overviewY: number,
    role: IsolationRole,
    focusChamber: ChamberIndex | null,
    iso: number,
    slideDist: number,
    thresholdFade: number,
    alphaLerp: number,
  ): void {
    let isolatedY = overviewY;
    let targetAlpha = 1;

    if (focusChamber !== null && iso > 0.001) {
      if (role === "lower") {
        isolatedY = -slideDist;
        targetAlpha = thresholdFade;
      } else if (role === "upper") {
        isolatedY = slideDist;
        targetAlpha = thresholdFade;
      } else if (role === "ch1Sleeve") {
        isolatedY = focusChamber === 1 ? 0 : slideDist;
        targetAlpha = thresholdFade;
      } else if (role === "ch1Core") {
        isolatedY = focusChamber === 1 ? 0 : slideDist;
        targetAlpha = focusChamber === 1 ? 1 : thresholdFade;
      } else if (role === "ch2Sleeve") {
        isolatedY = focusChamber === 2 ? 0 : focusChamber === 1 ? -slideDist : slideDist;
        targetAlpha = thresholdFade;
      } else if (role === "ch2Core") {
        isolatedY = focusChamber === 2 ? 0 : focusChamber === 1 ? -slideDist : slideDist;
        targetAlpha = focusChamber === 2 ? 1 : thresholdFade;
      } else if (role === "ch3Sleeve") {
        isolatedY = focusChamber === 3 ? 0 : -slideDist;
        targetAlpha = thresholdFade;
      } else if (role === "ch3Core") {
        isolatedY = focusChamber === 3 ? 0 : -slideDist;
        targetAlpha = focusChamber === 3 ? 1 : thresholdFade;
      }
    }

    const groupRec = this.fadeGroups.get(group);
    const prevAlpha = groupRec ? groupRec.alpha : 1;
    const nextAlpha = prevAlpha + (targetAlpha - prevAlpha) * alphaLerp;

    group.position.y = THREE.MathUtils.lerp(overviewY, isolatedY, iso);
    this.setFadeGroupAlpha(group, nextAlpha);
  }

  isSettled(): boolean {
    if (this.lockShakeTime > 0.01) return false;
    if (this.sealSpinRemaining > 0.005) return false;
    if (Math.abs(this.explodeTarget - this.explodeCurrent) > 0.006) return false;
    if (Math.abs(this.explodeCurrent - this.explodeCoreFollow) > 0.006) return false;
    if (
      Math.abs(this.targetViewOffsetX - this.viewOffsetX) > 0.5 ||
      Math.abs(this.targetViewOffsetY - this.viewOffsetY) > 0.5
    ) {
      return false;
    }
    if (
      this.presetDistTarget !== null ||
      this.presetPolarTarget !== null ||
      this.presetAzimuthTarget !== null
    ) {
      return false;
    }

    const isoTarget = this.activeChamber !== null ? 1 : 0;
    if (Math.abs(isoTarget - this.isolationCurrent) > 0.01) return false;

    if (this.activeChamber === 2) {
      const noteTarget = this.stage === "opened" ? 1 : 0;
      if (Math.abs(noteTarget - this.noteOpenProgress) > 0.01) return false;
    }
    if (this.activeChamber === 3) {
      const wishTarget = this.stage === "opened" ? 1 : 0;
      if (Math.abs(wishTarget - this.wishOpenProgress) > 0.01) return false;
    }
    if (this.activeChamber === 1) {
      const len = Math.max(this.photoCards.length, 1);
      for (let i = 0; i < this.photoCards.length; i += 1) {
        const card = this.photoCards[i];
        const targetLift =
          this.stage === "opened" && card.photoIndex === this.activePhotoIndex % len ? 1 : 0;
        if (Math.abs(targetLift - card.liftProgress) > 0.015) return false;
      }
    }
    return true;
  }

  update(dt: number, animateMotion: boolean): void {
    this.elapsed += dt;

    // 1. Crossfade Lighting Studio Rig & Cursor-Tracked Specular Softbox Light
    const lightLerp = 1 - Math.exp(-5 * dt);
    this.keyColorCur.lerp(this.keyColorTarget, lightLerp);
    this.rimColorCur.lerp(this.rimColorTarget, lightLerp);
    this.fillColorCur.lerp(this.fillColorTarget, lightLerp);
    this.cursorColorCur.lerp(this.cursorColorTarget, lightLerp);
    this.keyLight.color.copy(this.keyColorCur);
    this.rimLight.color.copy(this.rimColorCur);
    this.fillLight.color.copy(this.fillColorCur);
    this.cursorSpecularLight.color.copy(this.cursorColorCur);

    this.keyLight.intensity += (this.keyIntTarget - this.keyLight.intensity) * lightLerp;
    this.rimLight.intensity += (this.rimIntTarget - this.rimLight.intensity) * lightLerp;
    this.fillLight.intensity += (this.fillIntTarget - this.fillLight.intensity) * lightLerp;
    this.scene.environmentIntensity +=
      (this.envIntTarget - this.scene.environmentIntensity) * lightLerp;

    const specLerp = 1 - Math.exp(-7 * dt);
    const targetCursorX = this.pointerNdcX * 2.55;
    const targetCursorY = 0.55 - this.pointerNdcY * 1.25;
    this.cursorLightX += (targetCursorX - this.cursorLightX) * specLerp;
    this.cursorLightY += (targetCursorY - this.cursorLightY) * specLerp;
    this.cursorSpecularLight.position.set(
      this.cursorLightX,
      this.cursorLightY,
      3.1 - Math.abs(this.pointerNdcX) * 0.45,
    );
    this.cursorSpecularLight.intensity = 1.35 * this.customLightScale;

    // 2. Smooth view offset interpolation
    const offsetLerp = 1 - Math.exp(-8 * dt);
    if (
      Math.abs(this.targetViewOffsetX - this.viewOffsetX) > 0.25 ||
      Math.abs(this.targetViewOffsetY - this.viewOffsetY) > 0.25
    ) {
      this.viewOffsetX += (this.targetViewOffsetX - this.viewOffsetX) * offsetLerp;
      this.viewOffsetY += (this.targetViewOffsetY - this.viewOffsetY) * offsetLerp;
      this.applyCameraProjection();
    }

    // 3. Auto-orbit state (disabled inside chambers or opened overlays)
    const distNow = this.camera.position.distanceTo(this.controls.target);
    this.controls.autoRotateSpeed =
      0.62 * THREE.MathUtils.clamp(distNow / Math.max(this.baseCameraDist, 1), 0.28, 1.15);

    if (
      this.activeChamber !== null ||
      this.stage !== "overview" ||
      !animateMotion ||
      !this.autoOrbitEnabled ||
      !this.currentConfig.effects.celebrationLoop
    ) {
      this.controls.autoRotate = false;
    } else if (!this.isUserInteracting) {
      if (this.idleResumeTimer > 0) {
        this.idleResumeTimer = Math.max(0, this.idleResumeTimer - dt);
        if (this.idleResumeTimer === 0) this.controls.autoRotate = true;
      } else {
        this.controls.autoRotate = true;
      }
    }

    // 4. Two-Stage Mechanical Explode Choreography (0->15% Bayonet Unlock, 15->100% Spring-Damped Separation)
    const expLerp = 1 - Math.exp(-9.5 * dt);
    this.explodeCurrent += (this.explodeTarget - this.explodeCurrent) * expLerp;

    // Secondary follow-through spring (~75ms lag + buoyant inertia for keepsakes inside chambers)
    if (!animateMotion) {
      this.explodeCoreFollow = this.explodeCurrent;
      this.explodeCoreVel = 0;
    } else {
      const springForce = (this.explodeCurrent - this.explodeCoreFollow) * 76;
      this.explodeCoreVel = (this.explodeCoreVel + springForce * dt) * Math.exp(-13.5 * dt);
      this.explodeCoreFollow = THREE.MathUtils.clamp(
        this.explodeCoreFollow + this.explodeCoreVel * dt,
        -0.04,
        1.06,
      );
    }

    const mechOuter = computeExplodeMechanics(this.explodeCurrent);
    const mechCore = computeExplodeMechanics(Math.max(0, this.explodeCoreFollow));
    const sepOuter = mechOuter.separationPhase;
    const sepCore = mechCore.separationPhase;

    // 5. True Chamber Isolation
    const isoTarget = this.activeChamber !== null ? 1 : 0;
    const isoLerp = 1 - Math.exp(-(animateMotion ? 10 : 35) * dt);
    this.isolationCurrent += (isoTarget - this.isolationCurrent) * isoLerp;
    if (Math.abs(isoTarget - this.isolationCurrent) < 0.002) {
      this.isolationCurrent = isoTarget;
    }
    const iso = this.isolationCurrent;
    const focusChamber = this.activeChamber ?? this.lastIsolatedChamber;
    const slideDist = 1.68;
    const thresholdFade = Math.max(0, 1 - iso * 2.25);
    const alphaLerp = 1 - Math.exp(-(animateMotion ? 16 : 40) * dt);

    this.applyIsolationToGroup(
      this.baseCapGroup,
      -0.34 * sepOuter,
      "lower",
      focusChamber,
      iso,
      slideDist,
      thresholdFade,
      alphaLerp,
    );
    this.applyIsolationToGroup(
      this.chamber03SleeveGroup,
      -0.31 * sepOuter,
      "ch3Sleeve",
      focusChamber,
      iso,
      slideDist,
      thresholdFade,
      alphaLerp,
    );
    this.applyIsolationToGroup(
      this.chamber03CoreGroup,
      -0.15 * sepCore,
      "ch3Core",
      focusChamber,
      iso,
      slideDist,
      thresholdFade,
      alphaLerp,
    );
    this.applyIsolationToGroup(
      this.midLowerDividerGroup,
      -0.05 * sepOuter,
      focusChamber === 3 ? "upper" : "lower",
      focusChamber,
      iso,
      slideDist,
      thresholdFade,
      alphaLerp,
    );
    this.applyIsolationToGroup(
      this.chamber02CoreGroup,
      0.08 * sepCore,
      "ch2Core",
      focusChamber,
      iso,
      slideDist,
      thresholdFade,
      alphaLerp,
    );
    this.applyIsolationToGroup(
      this.chamber02SleeveGroup,
      0.22 * sepOuter,
      "ch2Sleeve",
      focusChamber,
      iso,
      slideDist,
      thresholdFade,
      alphaLerp,
    );
    this.applyIsolationToGroup(
      this.midUpperDividerGroup,
      0.34 * sepOuter,
      focusChamber === 1 ? "lower" : "upper",
      focusChamber,
      iso,
      slideDist,
      thresholdFade,
      alphaLerp,
    );
    this.applyIsolationToGroup(
      this.chamber01CoreGroup,
      0.48 * sepCore,
      "ch1Core",
      focusChamber,
      iso,
      slideDist,
      thresholdFade,
      alphaLerp,
    );
    this.applyIsolationToGroup(
      this.chamber01SleeveGroup,
      0.67 * sepOuter,
      "ch1Sleeve",
      focusChamber,
      iso,
      slideDist,
      thresholdFade,
      alphaLerp,
    );
    this.applyIsolationToGroup(
      this.topCapGroup,
      0.85 * sepOuter,
      "upper",
      focusChamber,
      iso,
      slideDist,
      thresholdFade,
      alphaLerp,
    );

    // Bayonet quarter-turn unlock (18°) on top & bottom crowns + locking hex collars unseating (0% -> 15%)
    const unlockRot = mechOuter.bayonetAngleRad * (1 - iso);
    this.topCapGroup.rotation.y = unlockRot;
    this.baseCapGroup.rotation.y = -unlockRot;

    const nutUnseat = mechOuter.bayonetPhase * 0.026;
    for (let i = 0; i < this.externalHexTopNuts.length; i += 1) {
      this.externalHexTopNuts[i].rotation.y = mechOuter.bayonetPhase * Math.PI * 0.75 + sepOuter * Math.PI;
      this.externalHexTopNuts[i].position.y = 0.985 + nutUnseat;
    }
    for (let i = 0; i < this.externalHexBotNuts.length; i += 1) {
      this.externalHexBotNuts[i].rotation.y = -mechOuter.bayonetPhase * Math.PI * 0.75 - sepOuter * Math.PI;
      this.externalHexBotNuts[i].position.y = -0.9 - nutUnseat;
    }
    this.externalRodsGroup.position.y = 0.255 * sepOuter;
    this.externalRodsGroup.scale.y = 1 + 0.63 * sepOuter;
    this.setFadeGroupAlpha(this.externalRodsGroup, thresholdFade);

    // 6. Direct 3D Hover Blends & Titanium Rim Illumination
    const hoverLerp = 1 - Math.exp(-10 * dt);
    for (let c = 0; c < 3; c += 1) {
      const ch = (c + 1) as ChamberIndex;
      const target = this.stage === "overview" && this.hoveredChamber === ch ? 1 : 0;
      this.hoverBlends[c] += (target - this.hoverBlends[c]) * hoverLerp;

      const trimMats = this.chamberTrimMats[ch];
      const glowAmt = this.hoverBlends[c] * 0.28 * (1 - iso);
      for (let m = 0; m < trimMats.length; m += 1) {
        trimMats[m].emissive.copy(this.trimHighlightColor);
        trimMats[m].emissiveIntensity = glowAmt;
      }
    }
    const hover1 = this.hoverBlends[0];
    const hover2 = this.hoverBlends[1];
    const hover3 = this.hoverBlends[2];

    // 7. Tactile Lock Shake
    let shakeOffsetX = 0;
    if (this.lockShakeTime > 0) {
      this.lockShakeTime = Math.max(0, this.lockShakeTime - dt);
      const t = 0.42 - this.lockShakeTime;
      shakeOffsetX = Math.sin(t * 48) * 0.022 * Math.exp(-7 * t);
      if (this.lockShakeTime === 0) {
        this.lockShakeChamber = null;
      }
    }

    // 8. Chamber 01 Photo Card Choreography (Fan + Hover ~4° Fan & Tilt + Dive-Into-Photo Lift)
    const sway = animateMotion && this.stage === "overview" ? Math.sin(this.elapsed * 1.4) : 0;
    const fanOpen = sepCore * 0.08 + (this.activeChamber === 1 ? 0.06 : 0) + hover1 * 0.08;
    const activeCardIdx =
      this.photoCards.length > 0 ? this.activePhotoIndex % this.photoCards.length : 0;

    this.chamber01CardsContainer.position.x = this.lockShakeChamber === 1 ? shakeOffsetX : 0;
    const cardLerp = 1 - Math.exp(-(animateMotion ? 10 : 35) * dt);

    for (let i = 0; i < this.photoCards.length; i += 1) {
      const card = this.photoCards[i];
      const isLifting =
        this.activeChamber === 1 && this.stage === "opened" && card.photoIndex === activeCardIdx;
      const targetLift = isLifting ? 1 : 0;
      card.liftProgress += (targetLift - card.liftProgress) * cardLerp;
      const lp = card.liftProgress;

      const fannedX = card.baseX * (1 + fanOpen);
      const targetX = THREE.MathUtils.lerp(fannedX, 0, lp);
      const targetY = THREE.MathUtils.lerp(card.baseY, 0.655, lp);
      const targetZ = THREE.MathUtils.lerp(card.baseZ + hover1 * 0.008, 0.44, lp);
      const hoverFanSign = card.baseX === 0 ? 0 : card.baseX < 0 ? 1 : -1;
      const targetRotY = THREE.MathUtils.lerp(
        card.baseRotY + sway * 0.015 * hoverFanSign + hover1 * 0.07 * hoverFanSign,
        0,
        lp,
      );
      const targetRotX = THREE.MathUtils.lerp(hover1 * 0.045, 0, lp);
      const targetScale = THREE.MathUtils.lerp(1, 1.38, lp);

      card.cardGroup.position.set(targetX, targetY, targetZ);
      card.cardGroup.rotation.set(targetRotX, targetRotY, 0);
      card.cardGroup.scale.setScalar(targetScale);
    }

    // 9. Chamber 02 Envelope Choreography (Hover 2mm Lift + Wax Seal Pop -> Hinged Flap -> Bone Letter Slide)
    const noteTarget = this.activeChamber === 2 && this.stage === "opened" ? 1 : 0;
    const noteRate = noteTarget > this.noteOpenProgress ? 1 / 1.02 : 1 / 0.68;
    if (this.noteOpenProgress < noteTarget) {
      this.noteOpenProgress = Math.min(noteTarget, this.noteOpenProgress + dt * noteRate);
    } else if (this.noteOpenProgress > noteTarget) {
      this.noteOpenProgress = Math.max(noteTarget, this.noteOpenProgress - dt * noteRate);
    }
    const np = !animateMotion ? noteTarget : this.noteOpenProgress;

    const tSeal = THREE.MathUtils.smoothstep(np, 0.0, 0.28);
    const tFlap = THREE.MathUtils.smoothstep(np, 0.22, 0.62);
    const tLetter = THREE.MathUtils.smoothstep(np, 0.5, 0.98);
    const tTilt = THREE.MathUtils.smoothstep(np, 0.0, 0.42);

    const ch2Inspect = sepCore * 0.14 + (this.activeChamber === 2 ? 0.08 : 0);
    this.envelopeAssembly.position.x = this.lockShakeChamber === 2 ? shakeOffsetX : 0;
    this.envelopeAssembly.position.y = 0.11 + hover2 * 0.012;
    this.envelopeAssembly.position.z = 0.015 + ch2Inspect * 0.18 + hover2 * 0.008;
    this.envelopeAssembly.rotation.set(
      THREE.MathUtils.lerp(-0.14 + ch2Inspect * 0.25 + hover2 * 0.04, -0.02, tTilt),
      THREE.MathUtils.lerp(0.12 - hover2 * 0.05, 0.02, tTilt),
      THREE.MathUtils.lerp(0.03, 0, tTilt),
    );

    this.waxSealGroup.position.z = 0.0145 + tSeal * 0.09;
    this.waxSealGroup.position.y = -0.008 + tSeal * 0.02;
    this.waxSealGroup.rotation.x = -tSeal * 0.42;
    const ch2Alpha = this.fadeGroups.get(this.chamber02CoreGroup)?.alpha ?? 1;
    const waxAlpha = (1 - tSeal) * ch2Alpha;
    this.waxSealGroup.visible = waxAlpha > 0.02;
    for (let i = 0; i < this.waxSealMats.length; i += 1) {
      const wm = this.waxSealMats[i];
      wm.opacity = waxAlpha;
      wm.transparent = waxAlpha < 0.995;
      wm.depthWrite = waxAlpha >= 0.995;
    }

    this.envelopeFlapPivot.rotation.x = -tFlap * THREE.MathUtils.degToRad(165);
    const letterSlideZ = 0.0012 + THREE.MathUtils.smoothstep(tLetter, 0.25, 0.95) * 0.135;
    this.letterInsertGroup.position.set(0, -0.004 + tLetter * 0.23, letterSlideZ);
    this.letterInsertGroup.rotation.x = tLetter * 0.08;

    // 10. Chamber 03 Wish Core & Sculpted Faceted 3D Star Pop-Up Choreography
    const wishTarget = this.activeChamber === 3 && this.stage === "opened" ? 1 : 0;
    const wishRate = wishTarget > this.wishOpenProgress ? 1 / 0.7 : 1 / 0.52;
    if (this.wishOpenProgress < wishTarget) {
      this.wishOpenProgress = Math.min(wishTarget, this.wishOpenProgress + dt * wishRate);
    } else if (this.wishOpenProgress > wishTarget) {
      this.wishOpenProgress = Math.max(wishTarget, this.wishOpenProgress - dt * wishRate);
    }
    const wp = !animateMotion ? wishTarget : this.wishOpenProgress;
    const wpSpring =
      wp <= 0
        ? 0
        : wp >= 1
          ? 1
          : 1 - Math.exp(-6.5 * wp) * Math.cos(wp * Math.PI * 1.45);
    this.wishPopOvershoot = wpSpring;

    this.chamber03CoreGroup.position.x = this.lockShakeChamber === 3 ? shakeOffsetX : 0;

    if (animateMotion) {
      this.wishCoreInnerGroup.rotation.y += dt * (this.activeChamber === 3 ? 0.55 : 0.36 + hover3 * 0.28);
    }

    this.wishStarGroup.position.set(0, -0.49 + this.wishPopOvershoot * 0.23 + hover3 * 0.012, 0.015 + wp * 0.035);
    this.wishStarGroup.scale.setScalar(0.52 + this.wishPopOvershoot * 0.62 + hover3 * 0.06);
    if (animateMotion) {
      this.wishStarGroup.rotation.y += dt * (wp > 0.1 ? 0.85 : 0.32 + hover3 * 0.3);
    }
    if (this.wishStarMat) {
      this.wishStarMat.emissiveIntensity = 0.22 + wp * 0.65 + hover3 * 0.18;
    }

    this.wishScrollGroup.position.y = -0.475 - wp * 0.045 + hover3 * 0.014;

    const ch3Alpha = this.fadeGroups.get(this.chamber03CoreGroup)?.alpha ?? 1;
    if (wp > 0.04) {
      this.wishRingTime += dt;
    } else {
      this.wishRingTime = 0;
    }
    this.updateWishRing(this.wishRingA, this.wishRingMatA, 0.0, wp, ch3Alpha, animateMotion);
    this.updateWishRing(this.wishRingB, this.wishRingMatB, 0.45, wp, ch3Alpha, animateMotion);

    // 11. Damped Target lookY & Interruptible Preset Camera Transitions
    const camLerp = 1 - Math.exp(-(animateMotion ? 7.5 : 30) * dt);
    this.controls.target.y += (this.targetLookY - this.controls.target.y) * camLerp;

    if (
      (this.presetDistTarget !== null ||
        this.presetPolarTarget !== null ||
        this.presetAzimuthTarget !== null) &&
      !this.isUserInteracting
    ) {
      this.vecTmp.copy(this.camera.position).sub(this.controls.target);
      this.sphericalTmp.setFromVector3(this.vecTmp);

      let active = false;
      if (this.presetDistTarget !== null) {
        const diffD = this.presetDistTarget - this.sphericalTmp.radius;
        if (Math.abs(diffD) > 0.01) {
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
      if (this.presetAzimuthTarget !== null) {
        const diffA = shortestAngleDiff(this.sphericalTmp.theta, this.presetAzimuthTarget);
        if (Math.abs(diffA) > 0.005) {
          this.sphericalTmp.theta += diffA * camLerp;
          active = true;
        } else {
          this.sphericalTmp.theta = this.presetAzimuthTarget;
          this.presetAzimuthTarget = null;
        }
      }

      this.vecTmp.setFromSpherical(this.sphericalTmp);
      this.camera.position.copy(this.controls.target).add(this.vecTmp);
      if (!active) {
        this.presetDistTarget = null;
        this.presetPolarTarget = null;
        this.presetAzimuthTarget = null;
      }
    }

    // 12. Seal spin lock
    if (this.sealSpinRemaining > 0.001) {
      const step = this.sealSpinRemaining * (1 - Math.exp(-8 * dt));
      this.capsuleRoot.rotation.y += step;
      this.sealSpinRemaining -= step;
    }

    // 13. Breathing countdown ruby, tungsten wish core & point light pulse
    const secFrac = (Date.now() % 1000) / 1000;
    const breath = animateMotion ? 0.5 + 0.5 * Math.sin(secFrac * Math.PI * 2) : 0.5;
    const wishBase = this.wishActive ? 2.4 : 1.55;
    if (this.wishFilamentMat) {
      this.wishFilamentMat.emissiveIntensity =
        wishBase + breath * (this.wishActive ? 0.7 : 0.45) + wp * 1.1 + hover3 * 0.65;
    }
    const pulseWave = wp > 0 && wp < 0.85 ? Math.sin((wp / 0.85) * Math.PI) * 1.6 : 0;
    this.wishLight.intensity =
      (this.wishActive ? 1.45 : 0.8) + breath * 0.24 + wp * 0.9 + pulseWave + hover3 * 0.32;

    if (this.rubyMat) {
      this.rubyMat.emissiveIntensity = animateMotion ? (secFrac < 0.22 ? 1.65 : 0.32) : 0.32;
    }

    // 14. Vermilion wax pulse while typing note or hovering Chamber 02
    if (this.noteActive && np < 0.05) {
      const pulse = animateMotion ? 0.5 + 0.5 * Math.sin(this.elapsed * 4.2) : 0.5;
      for (let i = 0; i < this.waxSealMats.length; i += 1) {
        this.waxSealMats[i].emissiveIntensity = 0.28 + pulse * 0.3;
      }
      this.waxSealGroup.scale.setScalar(1 + pulse * 0.06);
    } else {
      for (let i = 0; i < this.waxSealMats.length; i += 1) {
        this.waxSealMats[i].emissiveIntensity = 0.06 + hover2 * 0.24;
      }
      this.waxSealGroup.scale.setScalar(1 + tSeal * 0.14 + hover2 * 0.03);
    }

    // 15. Subtle organic levitation breathing + pointer micro-parallax
    const floatAmp = this.activeChamber !== null ? 0.004 : 0.016;
    const floatY = animateMotion && !this.drawerOpen ? Math.sin(this.elapsed * 1.15) * floatAmp : 0;
    this.capsuleRoot.position.y = floatY;

    const tiltLerp = 1 - Math.exp(-5 * dt);
    const parallaxScale = this.stage === "opened" ? 0 : this.activeChamber !== null ? 0.42 : 1.0;
    if (animateMotion && !this.isUserInteracting && !this.drawerOpen && parallaxScale > 0) {
      this.pointerTiltX += (this.pointerTiltTargetX * parallaxScale - this.pointerTiltX) * tiltLerp;
      this.pointerTiltY += (this.pointerTiltTargetY * parallaxScale - this.pointerTiltY) * tiltLerp;
    } else {
      this.pointerTiltX += (0 - this.pointerTiltX) * tiltLerp;
      this.pointerTiltY += (0 - this.pointerTiltY) * tiltLerp;
    }
    this.capsuleRoot.rotation.x = this.pointerTiltX;
    this.capsuleRoot.rotation.z = -this.pointerTiltY * 0.65;

    // 16. Slow deterministic Brownian drift for studio dust motes
    const dustAlpha = 0.17 * (1 - iso * 0.6);
    this.materials.dustMote.opacity = dustAlpha;
    this.dustPoints.visible = dustAlpha > 0.02 && !this.drawerOpen;
    if (animateMotion && this.dustPoints.visible) {
      const posAttr = this.dustPoints.geometry.getAttribute("position") as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const count = this.dustPhases.length;
      for (let i = 0; i < count; i += 1) {
        const ph = this.dustPhases[i];
        const i3 = i * 3;
        arr[i3] = this.dustBasePositions[i3] + Math.sin(this.elapsed * 0.28 + ph) * 0.08;
        arr[i3 + 1] = this.dustBasePositions[i3 + 1] + Math.cos(this.elapsed * 0.22 + ph * 1.3) * 0.09;
        arr[i3 + 2] = this.dustBasePositions[i3 + 2] + Math.sin(this.elapsed * 0.24 + ph * 0.7) * 0.08;
      }
      posAttr.needsUpdate = true;
    }

    // 17. Contact shadow fades cleanly out when inside an isolated chamber
    const shadowLift = Math.max(0, sepOuter * 0.34 - floatY);
    this.contactShadowMesh.scale.setScalar(1 + shadowLift * 0.32);
    const shadowOpacity = THREE.MathUtils.clamp(0.76 - shadowLift * 0.42, 0.38, 0.8) * (1 - iso);
    this.materials.contactShadow.opacity = shadowOpacity;
    this.contactShadowMesh.visible = shadowOpacity > 0.02;

    this.controls.update();
  }

  private updateWishRing(
    ring: THREE.Mesh | null,
    mat: THREE.MeshBasicMaterial | null,
    delay: number,
    wp: number,
    ch3Alpha: number,
    animateMotion: boolean,
  ): void {
    if (!ring || !mat) return;
    if (wp <= 0.04 || !animateMotion) {
      ring.visible = false;
      mat.opacity = 0;
      return;
    }
    const cycle = (((this.wishRingTime - delay) % 1.4) + 1.4) % 1.4;
    const t = THREE.MathUtils.clamp(cycle / 1.25, 0, 1);
    if (this.wishRingTime < delay) {
      ring.visible = false;
      return;
    }
    ring.visible = ch3Alpha > 0.02;
    const scale = 0.45 + t * 1.95;
    ring.scale.setScalar(scale);
    ring.position.y = -0.26;
    mat.opacity = Math.sin(t * Math.PI) * 0.58 * wp * ch3Alpha;
  }

  dispose(): void {
    this.controls.removeEventListener("start", this.handleOrbitStart);
    this.controls.removeEventListener("end", this.handleOrbitEnd);
    this.controls.dispose();

    this.disposePhotoCards();
    for (let i = 0; i < this.allClonedMaterials.length; i += 1) {
      this.allClonedMaterials[i].dispose();
    }
    this.materials.dispose();

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.InstancedMesh) {
        obj.geometry?.dispose();
        obj.dispose();
      } else if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
        obj.geometry?.dispose();
      }
    });
  }
}
