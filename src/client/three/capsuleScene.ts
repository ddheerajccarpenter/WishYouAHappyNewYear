import * as THREE from "three";
import { DEFAULT_CUSTOMIZATION, type CapsuleCustomization } from "../../shared/customization";
import {
  createCapsuleMaterialBank,
  createPlaqueTexture,
  createSoftSparkTexture,
  type CapsuleMaterialBank,
} from "./materials";

export interface CapsuleViewportOptions {
  mode: "capsule" | "wish_jar";
  customization: CapsuleCustomization;
  recipientName: string;
  revealProgress: number; // 0 = sealed, 1 = opened
  interactiveHover: boolean;
}

export class CapsuleStageRig {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  private readonly materials: CapsuleMaterialBank;
  private readonly root: THREE.Group;

  // Base groups (reusable geometry, never rebuilt on config change)
  private readonly timeCapsuleGroup: THREE.Group;
  private readonly timeCapsuleLid: THREE.Group;
  private readonly sculpture2027Group: THREE.Group;
  private readonly orreryGroup: THREE.Group;
  private readonly orreryRings: THREE.Mesh[] = [];
  private readonly wishJarGroup: THREE.Group;
  private readonly wishJarStars: THREE.Mesh[] = [];

  // Swappable material targets
  private readonly bodyMaterialTargets: THREE.Mesh[] = [];

  // Reusable decoration groups
  private readonly decoStars: THREE.Group;
  private readonly decoRibbons: THREE.Group;
  private readonly decoNotes: THREE.Group;
  private readonly decoFireworks: THREE.Group;
  private readonly decoOrnaments: THREE.Group;

  // Platform & plaque
  private readonly platformGroup: THREE.Group;
  private readonly platformMesh: THREE.Mesh;
  private readonly plaqueMesh: THREE.Mesh;
  private readonly plaqueMaterial: THREE.MeshStandardMaterial;
  private plaqueTexture: THREE.CanvasTexture | null = null;
  private lastPlaqueKey = "";

  // Poster ribbon / sign
  private readonly posterBannerMesh: THREE.Mesh;
  private readonly posterMaterial: THREE.MeshStandardMaterial;
  private posterTexture: THREE.CanvasTexture | null = null;
  private lastPosterKey = "";

  // Lights
  private readonly ambientLight: THREE.AmbientLight;
  private readonly keyLight: THREE.DirectionalLight;
  private readonly warmRimLight: THREE.PointLight;
  private readonly coreGlowLight: THREE.PointLight;
  private readonly festivalLightA: THREE.PointLight;
  private readonly festivalLightB: THREE.PointLight;

  // Restrained soft bokeh particle system
  private readonly particleGeometry: THREE.BufferGeometry;
  private readonly particleMaterial: THREE.PointsMaterial;
  private readonly particleTexture: THREE.CanvasTexture;
  private readonly particlePoints: THREE.Points;
  private readonly particleCount = 36;
  private readonly particleSeeds: Float32Array;

  private currentConfig: CapsuleCustomization = DEFAULT_CUSTOMIZATION;
  private currentMode: "capsule" | "wish_jar" = "capsule";
  private revealTarget = 0;
  private revealCurrent = 0;
  private hoverMix = 0;
  private isHovered = false;
  private dragYaw = 0;
  private dragPitch = 0;
  private velYaw = 0;
  private velPitch = 0;
  private elapsed = 0;

  constructor() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(35, 1, 0.1, 45);
    this.camera.position.set(0, 0.38, 6.75);
    this.camera.lookAt(0, 0.12, 0);

    this.materials = createCapsuleMaterialBank();
    this.root = new THREE.Group();
    this.scene.add(this.root);

    // Three-point studio + core rim lighting for realistic gold/glass separation
    this.ambientLight = new THREE.AmbientLight("#F6EDE0", 0.65);
    this.keyLight = new THREE.DirectionalLight("#FFF4DF", 2.1);
    this.keyLight.position.set(3.4, 5.0, 4.2);

    this.warmRimLight = new THREE.PointLight("#E6BD6A", 3.2, 14);
    this.warmRimLight.position.set(-2.6, 1.9, 2.6);

    this.coreGlowLight = new THREE.PointLight("#F3CF86", 1.8, 5);
    this.coreGlowLight.position.set(0, 0.25, 0.8);

    this.festivalLightA = new THREE.PointLight("#E6B86A", 0, 10);
    this.festivalLightA.position.set(2.5, 1.2, 1.8);

    this.festivalLightB = new THREE.PointLight("#C7D2E2", 0, 10);
    this.festivalLightB.position.set(-2.2, -0.4, 2.2);

    this.scene.add(
      this.ambientLight,
      this.keyLight,
      this.warmRimLight,
      this.coreGlowLight,
      this.festivalLightA,
      this.festivalLightB,
    );

    // 1. Time Capsule Base
    this.timeCapsuleGroup = new THREE.Group();
    this.timeCapsuleLid = new THREE.Group();
    this.buildTimeCapsuleGeometry();
    this.root.add(this.timeCapsuleGroup);

    // 2. 2027 Sculpture Base
    this.sculpture2027Group = new THREE.Group();
    this.buildSculpture2027Geometry();
    this.sculpture2027Group.visible = false;
    this.root.add(this.sculpture2027Group);

    // 3. Celestial Orrery Base
    this.orreryGroup = new THREE.Group();
    this.buildOrreryGeometry();
    this.orreryGroup.visible = false;
    this.root.add(this.orreryGroup);

    // 4. Wish Jar 2027 Rig
    this.wishJarGroup = new THREE.Group();
    this.buildWishJarGeometry();
    this.wishJarGroup.visible = false;
    this.root.add(this.wishJarGroup);

    // Decorations
    this.decoStars = this.buildStarDecorations();
    this.decoRibbons = this.buildRibbonDecorations();
    this.decoNotes = this.buildHangingNotes();
    this.decoFireworks = this.buildFireworkArcs();
    this.decoOrnaments = this.buildOrnamentFinials();
    this.root.add(
      this.decoStars,
      this.decoRibbons,
      this.decoNotes,
      this.decoFireworks,
      this.decoOrnaments,
    );

    // Pedestal plinth with champagne trim rings for unmistakable contrast against #0B0C10
    this.platformGroup = new THREE.Group();
    const plinthGeo = new THREE.CylinderGeometry(1.38, 1.54, 0.24, 56);
    this.platformMesh = new THREE.Mesh(plinthGeo, this.materials.platforms.obsidian_plinth);
    this.platformMesh.position.y = -1.22;

    const plinthTopTrim = new THREE.Mesh(
      new THREE.TorusGeometry(1.39, 0.018, 12, 64),
      this.materials.trimGold,
    );
    plinthTopTrim.rotation.x = Math.PI / 2;
    plinthTopTrim.position.y = -1.1;

    const plinthBaseTrim = new THREE.Mesh(
      new THREE.TorusGeometry(1.54, 0.016, 12, 64),
      this.materials.trimSilver,
    );
    plinthBaseTrim.rotation.x = Math.PI / 2;
    plinthBaseTrim.position.y = -1.34;

    this.platformGroup.add(this.platformMesh, plinthTopTrim, plinthBaseTrim);
    this.root.add(this.platformGroup);

    // Engraved front plaque
    const plaqueGeo = new THREE.PlaneGeometry(1.22, 0.44);
    this.plaqueMaterial = new THREE.MeshStandardMaterial({
      roughness: 0.34,
      metalness: 0.42,
    });
    this.plaqueMesh = new THREE.Mesh(plaqueGeo, this.plaqueMaterial);
    this.plaqueMesh.position.set(0, -1.04, 1.48);
    this.plaqueMesh.rotation.x = -0.34;
    this.root.add(this.plaqueMesh);

    // Poster banner above capsule crown
    const posterGeo = new THREE.PlaneGeometry(1.36, 0.48);
    this.posterMaterial = new THREE.MeshStandardMaterial({
      roughness: 0.36,
      metalness: 0.28,
      transparent: true,
      opacity: 0.96,
    });
    this.posterBannerMesh = new THREE.Mesh(posterGeo, this.posterMaterial);
    this.posterBannerMesh.position.set(0, 1.56, -0.34);
    this.root.add(this.posterBannerMesh);

    // Restrained soft circular bokeh particle points (36 max)
    const positions = new Float32Array(this.particleCount * 3);
    this.particleSeeds = new Float32Array(this.particleCount * 3);
    for (let i = 0; i < this.particleCount; i += 1) {
      const angle = (i / this.particleCount) * Math.PI * 2 * 2.4;
      const radius = 0.95 + ((i * 19) % 100) / 85;
      const y = (((i * 29) % 100) / 100 - 0.5) * 2.4;
      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = Math.sin(angle) * radius;

      this.particleSeeds[i * 3] = angle;
      this.particleSeeds[i * 3 + 1] = radius;
      this.particleSeeds[i * 3 + 2] = ((i * 13) % 100) / 100;
    }
    this.particleTexture = createSoftSparkTexture();
    this.particleGeometry = new THREE.BufferGeometry();
    this.particleGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    this.particleMaterial = new THREE.PointsMaterial({
      color: "#F3D99B",
      map: this.particleTexture,
      size: 0.11,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.particlePoints = new THREE.Points(this.particleGeometry, this.particleMaterial);
    this.root.add(this.particlePoints);
  }

  private buildTimeCapsuleGeometry(): void {
    const coreMat = this.materials.primary.gold;

    // Lower vault shell with sculpted tapered lathe profile (lighter & smoother geometry)
    const lowerProfile = [
      new THREE.Vector2(0.0, -0.92),
      new THREE.Vector2(0.46, -0.9),
      new THREE.Vector2(0.56, -0.8),
      new THREE.Vector2(0.61, -0.45),
      new THREE.Vector2(0.64, 0.12),
    ];
    const lowerShell = new THREE.Mesh(new THREE.LatheGeometry(lowerProfile, 36), coreMat);
    this.bodyMaterialTargets.push(lowerShell);

    const baseCollar = new THREE.Mesh(
      new THREE.TorusGeometry(0.57, 0.028, 12, 44),
      this.materials.trimSilver,
    );
    baseCollar.rotation.x = Math.PI / 2;
    baseCollar.position.y = -0.8;

    const bottomCap = new THREE.Mesh(
      new THREE.TorusGeometry(0.61, 0.018, 10, 44),
      this.materials.trimGold,
    );
    bottomCap.rotation.x = Math.PI / 2;
    bottomCap.position.y = -0.45;

    // Recessed single-pass clearcoat viewing chamber around the capsule equator
    const glassChamber = new THREE.Mesh(
      new THREE.CylinderGeometry(0.6, 0.6, 0.34, 36),
      this.materials.primary.glass,
    );
    glassChamber.position.y = 0.28;

    const lowerWaistRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.66, 0.032, 14, 48),
      this.materials.trimGold,
    );
    lowerWaistRing.rotation.x = Math.PI / 2;
    lowerWaistRing.position.y = 0.12;

    const upperWaistRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.66, 0.032, 14, 48),
      this.materials.trimGold,
    );
    upperWaistRing.rotation.x = Math.PI / 2;
    upperWaistRing.position.y = 0.45;

    // Faceted 2027 inner starlight crystal visible inside the glass chamber
    const memoryCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.24, 1),
      this.materials.innerGlow,
    );
    memoryCore.position.y = 0.28;

    // Dual astrolabe orbital rings for depth & sculptural motion
    const outerMeridian = new THREE.Mesh(
      new THREE.TorusGeometry(0.98, 0.018, 12, 48),
      this.materials.trimSilver,
    );
    outerMeridian.rotation.y = Math.PI / 5;
    outerMeridian.position.y = 0.16;
    this.orreryRings.push(outerMeridian);

    const innerMeridian = new THREE.Mesh(
      new THREE.TorusGeometry(0.86, 0.014, 10, 44),
      this.materials.trimGold,
    );
    innerMeridian.rotation.set(0.45, -Math.PI / 4, 0.25);
    innerMeridian.position.y = 0.16;
    this.orreryRings.push(innerMeridian);

    // Removable/opening sculpted dome lid via LatheGeometry
    const lidProfile = [
      new THREE.Vector2(0.64, 0.45),
      new THREE.Vector2(0.58, 0.78),
      new THREE.Vector2(0.52, 1.04),
      new THREE.Vector2(0.36, 1.28),
      new THREE.Vector2(0.14, 1.38),
      new THREE.Vector2(0.0, 1.4),
    ];
    const domeCrown = new THREE.Mesh(new THREE.LatheGeometry(lidProfile, 36), coreMat);
    this.bodyMaterialTargets.push(domeCrown);

    const crownCollar = new THREE.Mesh(
      new THREE.TorusGeometry(0.35, 0.018, 10, 36),
      this.materials.trimGold,
    );
    crownCollar.rotation.x = Math.PI / 2;
    crownCollar.position.y = 1.28;

    const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), this.materials.trimGold);
    finial.position.y = 1.49;

    this.timeCapsuleLid.add(domeCrown, crownCollar, finial);
    this.timeCapsuleGroup.add(
      lowerShell,
      baseCollar,
      bottomCap,
      glassChamber,
      lowerWaistRing,
      upperWaistRing,
      memoryCore,
      outerMeridian,
      innerMeridian,
      this.timeCapsuleLid,
    );
  }

  private buildSculpture2027Geometry(): void {
    const coreMat = this.materials.primary.gold;

    const archLeft = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.055, 20, 64, Math.PI * 1.18),
      coreMat,
    );
    archLeft.rotation.z = -Math.PI * 0.09;
    archLeft.position.y = 0.05;
    this.bodyMaterialTargets.push(archLeft);

    const innerMonolith = new THREE.Mesh(new THREE.BoxGeometry(0.94, 1.34, 0.24), coreMat);
    innerMonolith.position.y = 0.05;
    this.bodyMaterialTargets.push(innerMonolith);

    const corePrism = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 1), this.materials.innerGlow);
    corePrism.position.set(0, 0.25, 0.17);

    const crestRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.58, 0.025, 16, 64),
      this.materials.trimGold,
    );
    crestRing.position.set(0, 0.25, 0.13);

    this.sculpture2027Group.add(archLeft, innerMonolith, corePrism, crestRing);
  }

  private buildOrreryGeometry(): void {
    const coreMat = this.materials.primary.gold;
    const sunCore = new THREE.Mesh(new THREE.SphereGeometry(0.34, 32, 24), this.materials.innerGlow);
    sunCore.position.y = 0.15;

    const ringSpecs = [
      { r: 0.72, tiltX: 0.5, tiltY: 0.1 },
      { r: 0.96, tiltX: -0.65, tiltY: 0.8 },
      { r: 1.18, tiltX: 0.15, tiltY: -0.55 },
    ];
    for (const spec of ringSpecs) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(spec.r, 0.028, 16, 72), coreMat);
      ring.position.y = 0.15;
      ring.rotation.set(spec.tiltX, spec.tiltY, 0);
      this.bodyMaterialTargets.push(ring);
      this.orreryRings.push(ring);
      this.orreryGroup.add(ring);
    }

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.16, 0.9, 24), this.materials.trimGold);
    stem.position.y = -0.68;

    this.orreryGroup.add(sunCore, stem);
  }

  private buildWishJarGeometry(): void {
    const glassBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.72, 0.76, 1.56, 40, 1, false),
      this.materials.primary.glass,
    );
    glassBody.position.y = -0.1;

    const neckRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.05, 16, 48),
      this.materials.trimGold,
    );
    neckRim.rotation.x = Math.PI / 2;
    neckRim.position.y = 0.74;

    const stopper = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.52, 0.22, 32),
      this.materials.trimGold,
    );
    stopper.position.y = 0.86;

    const starGeo = new THREE.OctahedronGeometry(0.085, 0);
    for (let i = 0; i < 12; i += 1) {
      const star = new THREE.Mesh(starGeo, this.materials.innerGlow);
      const angle = (i / 12) * Math.PI * 2;
      const radius = 0.18 + (i % 3) * 0.14;
      star.position.set(
        Math.cos(angle) * radius,
        -0.55 + (i / 12) * 1.0,
        Math.sin(angle) * radius,
      );
      star.userData = { baseAngle: angle, radius, phase: i * 0.52 };
      this.wishJarStars.push(star);
      this.wishJarGroup.add(star);
    }

    this.wishJarGroup.add(glassBody, neckRim, stopper);
  }

  private buildStarDecorations(): THREE.Group {
    const group = new THREE.Group();
    const starGeo = new THREE.OctahedronGeometry(0.068, 0);
    for (let i = 0; i < 8; i += 1) {
      const star = new THREE.Mesh(starGeo, this.materials.trimGold);
      const a = (i / 8) * Math.PI * 2;
      star.position.set(Math.cos(a) * 1.24, Math.sin(a * 2) * 0.48 + 0.18, Math.sin(a) * 1.24);
      group.add(star);
    }
    return group;
  }

  private buildRibbonDecorations(): THREE.Group {
    const group = new THREE.Group();
    const ribbonGeo = new THREE.TorusGeometry(0.86, 0.013, 12, 64);
    const ribbonA = new THREE.Mesh(ribbonGeo, this.materials.trimGold);
    ribbonA.rotation.set(0.95, 0.4, 0.2);
    ribbonA.position.y = 0.15;
    const ribbonB = new THREE.Mesh(ribbonGeo, this.materials.trimSilver);
    ribbonB.rotation.set(-0.95, -0.35, 0.25);
    ribbonB.position.y = 0.15;
    group.add(ribbonA, ribbonB);
    return group;
  }

  private buildHangingNotes(): THREE.Group {
    const group = new THREE.Group();
    const noteGeo = new THREE.BoxGeometry(0.18, 0.24, 0.015);
    const noteMat = this.materials.platforms.ivory_marble;
    for (let i = 0; i < 4; i += 1) {
      const note = new THREE.Mesh(noteGeo, noteMat);
      const a = (i / 4) * Math.PI * 2 + 0.4;
      note.position.set(Math.cos(a) * 1.12, -0.22 + (i % 2) * 0.34, Math.sin(a) * 1.12);
      note.rotation.y = -a;
      group.add(note);
    }
    return group;
  }

  private buildFireworkArcs(): THREE.Group {
    const group = new THREE.Group();
    const arcGeo = new THREE.TorusGeometry(1.4, 0.012, 10, 48, Math.PI * 0.52);
    for (let i = 0; i < 3; i += 1) {
      const arc = new THREE.Mesh(arcGeo, this.materials.innerGlow);
      arc.rotation.z = (i / 3) * Math.PI * 2;
      arc.rotation.y = i * 0.6;
      arc.position.y = 0.35;
      group.add(arc);
    }
    return group;
  }

  private buildOrnamentFinials(): THREE.Group {
    const group = new THREE.Group();
    const sphereGeo = new THREE.SphereGeometry(0.075, 16, 16);
    for (let i = 0; i < 6; i += 1) {
      const orb = new THREE.Mesh(sphereGeo, i % 2 === 0 ? this.materials.trimGold : this.materials.trimSilver);
      const a = (i / 6) * Math.PI * 2;
      orb.position.set(Math.cos(a) * 1.35, -0.94, Math.sin(a) * 1.35);
      group.add(orb);
    }
    return group;
  }

  applyOptions(opts: CapsuleViewportOptions): void {
    this.currentMode = opts.mode;
    this.currentConfig = opts.customization;
    this.revealTarget = opts.revealProgress;
    this.isHovered = opts.interactiveHover;

    const cfg = opts.customization;

    const isJar = opts.mode === "wish_jar";
    this.wishJarGroup.visible = isJar;
    this.timeCapsuleGroup.visible = !isJar && cfg.base === "time_capsule";
    this.sculpture2027Group.visible = !isJar && cfg.base === "sculpture_2027";
    this.orreryGroup.visible = !isJar && cfg.base === "celestial_orrery";

    const chosenMat = this.materials.primary[cfg.material];
    for (const mesh of this.bodyMaterialTargets) {
      mesh.material = chosenMat;
    }

    const decoSet = new Set(cfg.decorations);
    this.decoStars.visible = !isJar && decoSet.has("stars");
    this.decoRibbons.visible = !isJar && decoSet.has("ribbons");
    this.decoNotes.visible = !isJar && decoSet.has("hanging_notes");
    this.decoFireworks.visible = !isJar && decoSet.has("fireworks");
    this.decoOrnaments.visible = !isJar && decoSet.has("ornaments");

    if (cfg.environment.platform === "none") {
      this.platformGroup.visible = false;
    } else {
      this.platformGroup.visible = true;
      this.platformMesh.material = this.materials.platforms[cfg.environment.platform];
    }

    const showPlaque = !isJar && (cfg.plaques.showRecipientName || Boolean(cfg.plaques.quote));
    this.plaqueMesh.visible = showPlaque;
    if (showPlaque) {
      const headline = cfg.plaques.showRecipientName ? opts.recipientName || "For You" : "New Year 2027";
      const subline = cfg.plaques.quote || cfg.plaques.personalMessage;
      const yearText = cfg.plaques.yearInscription || "2026 -> 2027";
      const plaqueKey = `${headline}|${subline}|${yearText}`;
      if (plaqueKey !== this.lastPlaqueKey) {
        this.plaqueTexture?.dispose();
        this.plaqueTexture = createPlaqueTexture(headline, subline, yearText);
        this.plaqueMaterial.map = this.plaqueTexture;
        this.plaqueMaterial.needsUpdate = true;
        this.lastPlaqueKey = plaqueKey;
      }
    }

    const hasPosters = !isJar && cfg.posters.length > 0;
    this.posterBannerMesh.visible = hasPosters;
    if (hasPosters) {
      const title = cfg.posters.includes("custom_greeting")
        ? cfg.customPosterText || "Happy New Year 2027"
        : cfg.posters.includes("happy_new_year")
          ? "Happy New Year"
          : "2027";
      const sub = cfg.posters.includes("year_2027") ? "CHAPTER 2027 · SEALED ARCHIVE" : "TIME CAPSULE";
      const posterKey = `${title}|${sub}`;
      if (posterKey !== this.lastPosterKey) {
        this.posterTexture?.dispose();
        this.posterTexture = createPlaqueTexture(title, sub, "NEW YEAR 2027");
        this.posterMaterial.map = this.posterTexture;
        this.posterMaterial.needsUpdate = true;
        this.lastPosterKey = posterKey;
      }
    }

    const intensity = cfg.environment.lightIntensity;
    if (cfg.lighting === "none") {
      this.ambientLight.intensity = 0.35;
      this.keyLight.intensity = 0.45;
      this.warmRimLight.intensity = 0;
      this.coreGlowLight.intensity = 0.3;
      this.festivalLightA.intensity = 0;
      this.festivalLightB.intensity = 0;
    } else if (cfg.lighting === "warm") {
      this.ambientLight.intensity = 0.65 * intensity;
      this.keyLight.intensity = 2.0 * intensity;
      this.warmRimLight.intensity = 3.1 * intensity;
      this.coreGlowLight.intensity = 1.7 * intensity;
      this.festivalLightA.intensity = 0.6 * intensity;
      this.festivalLightB.intensity = 0;
    } else if (cfg.lighting === "colorful") {
      this.ambientLight.intensity = 0.72 * intensity;
      this.keyLight.intensity = 1.7 * intensity;
      this.warmRimLight.intensity = 1.6 * intensity;
      this.coreGlowLight.intensity = 1.8 * intensity;
      this.festivalLightA.intensity = 2.5 * intensity;
      this.festivalLightB.intensity = 2.2 * intensity;
    } else {
      this.ambientLight.intensity = 1.05 * intensity;
      this.keyLight.intensity = 1.15 * intensity;
      this.warmRimLight.intensity = 1.4 * intensity;
      this.coreGlowLight.intensity = 1.3 * intensity;
      this.festivalLightA.intensity = 0;
      this.festivalLightB.intensity = 0;
    }

    this.materials.innerGlow.emissiveIntensity = cfg.effects.subtleIllumination ? 1.55 : 0.7;

    const showParticles =
      cfg.environment.particleDensity !== "off" && (cfg.effects.sparkles || cfg.effects.confetti || isJar);
    this.particlePoints.visible = showParticles;
    this.particleMaterial.opacity = cfg.environment.particleDensity === "low" ? 0.38 : 0.68;
    this.particleMaterial.color.set(cfg.effects.confetti ? "#DFBF7D" : "#F3D99B");
  }

  nudgeDrag(deltaX: number, deltaY = 0): void {
    this.velYaw += deltaX * 0.011;
    this.velPitch += deltaY * 0.007;
  }

  update(dt: number, reducedMotion: boolean, qualityScale: number): void {
    this.elapsed += dt;

    // Integrate 2-axis drag inertia smoothly
    this.dragYaw += this.velYaw;
    this.dragPitch = THREE.MathUtils.clamp(this.dragPitch + this.velPitch, -0.28, 0.28);
    this.velYaw *= Math.exp(-9 * dt);
    this.velPitch *= Math.exp(-9 * dt);

    const lerpFactor = 1 - Math.exp(-5.5 * dt);
    this.revealCurrent += (this.revealTarget - this.revealCurrent) * lerpFactor;
    this.hoverMix += ((this.isHovered ? 1 : 0) - this.hoverMix) * lerpFactor;

    this.timeCapsuleLid.position.y = this.revealCurrent * 0.72;
    this.timeCapsuleLid.rotation.z = this.revealCurrent * 0.14;
    this.materials.innerGlow.emissiveIntensity =
      (this.currentConfig.effects.subtleIllumination ? 1.45 : 0.7) +
      this.revealCurrent * 0.95 +
      this.hoverMix * 0.35;

    if (!reducedMotion && (this.currentConfig.effects.celebrationLoop || this.currentMode === "wish_jar")) {
      const slowSpin = this.elapsed * 0.22;
      this.root.rotation.y = slowSpin + this.dragYaw;
      this.root.rotation.x = this.dragPitch;
      this.root.position.y = Math.sin(this.elapsed * 1.15) * 0.04 + this.hoverMix * 0.05;

      for (let i = 0; i < this.orreryRings.length; i += 1) {
        this.orreryRings[i].rotation.z += dt * (0.24 + i * 0.1);
      }

      if (this.currentMode === "wish_jar") {
        for (const star of this.wishJarStars) {
          const seed = star.userData as { baseAngle: number; radius: number; phase: number };
          const t = this.elapsed * 0.72 + seed.phase;
          star.position.x = Math.cos(seed.baseAngle + t * 0.32) * seed.radius;
          star.position.z = Math.sin(seed.baseAngle + t * 0.32) * seed.radius;
          star.position.y = -0.5 + ((t * 0.22) % 1.05);
          star.rotation.y += dt * 1.05;
        }
      }

      if (this.particlePoints.visible) {
        const posAttr = this.particleGeometry.getAttribute("position") as THREE.BufferAttribute;
        const activeCount = Math.max(12, Math.floor(this.particleCount * qualityScale));
        this.particleGeometry.setDrawRange(0, activeCount);
        for (let i = 0; i < activeCount; i += 1) {
          const angle = this.particleSeeds[i * 3] + this.elapsed * 0.15;
          const radius = this.particleSeeds[i * 3 + 1];
          const phase = this.particleSeeds[i * 3 + 2];
          posAttr.setXYZ(
            i,
            Math.cos(angle) * radius,
            ((phase + this.elapsed * 0.065) % 1) * 2.5 - 1.2,
            Math.sin(angle) * radius,
          );
        }
        posAttr.needsUpdate = true;
      }
    } else {
      this.root.rotation.y = this.dragYaw;
      this.root.rotation.x = this.dragPitch;
    }

    // Gentle pitch relaxation back toward level resting pose
    this.dragPitch *= Math.exp(-1.5 * dt);
    this.dragYaw *= Math.exp(-0.22 * dt);
  }

  dispose(): void {
    this.plaqueTexture?.dispose();
    this.posterTexture?.dispose();
    this.particleTexture.dispose();
    this.plaqueMaterial.dispose();
    this.posterMaterial.dispose();
    this.particleGeometry.dispose();
    this.particleMaterial.dispose();
    this.materials.dispose();
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry?.dispose();
      }
    });
  }
}
