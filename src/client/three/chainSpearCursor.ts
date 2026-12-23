import * as THREE from "three";
import { disposeObject3D, type LoadedChainSpear } from "./assets";

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
}

const TEXT_INPUT_SELECTOR =
  "input, textarea, select, [contenteditable='true'], [contenteditable=''], [data-native-cursor='true']";
const INTERACTIVE_SELECTOR =
  "a, button, [role='button'], [data-interactive='true'], [data-capsule-hover='true'], summary, label[for]";

export class ChainSpearCursorController {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly asset: LoadedChainSpear;

  private readonly sparkGeometry: THREE.BufferGeometry;
  private readonly sparkMaterial: THREE.PointsMaterial;
  private readonly sparkPoints: THREE.Points;
  private readonly sparkCount = 12;
  private readonly sparks: SparkParticle[] = [];

  private targetX = -999;
  private targetY = -999;
  private currentX = -999;
  private currentY = -999;
  private prevTargetX = -999;
  private prevTargetY = -999;
  private velX = 0;
  private velY = 0;

  private targetAngle = 0;
  private currentAngle = 0;
  private clickImpulse = 0;
  private hoverBoost = 0;
  private isHoveringInteractive = false;
  private isNativeTextHovered = false;
  private isVisible = false;
  private isDisposed = false;

  private readonly hotspotOffset = 140; // Half of 280x280 canvas so spear tip aligns to exact pointer coordinates
  private readonly canvasSize = 280;

  constructor(asset: LoadedChainSpear) {
    this.asset = asset;

    this.canvas = document.createElement("canvas");
    this.canvas.width = this.canvasSize;
    this.canvas.height = this.canvasSize;
    this.canvas.setAttribute("aria-hidden", "true");
    this.canvas.className = "chain-spear-canvas";
    Object.assign(this.canvas.style, {
      position: "fixed",
      left: "0px",
      top: "0px",
      width: `${this.canvasSize}px`,
      height: `${this.canvasSize}px`,
      pointerEvents: "none",
      zIndex: "90",
      opacity: "0",
      transform: "translate3d(-9999px, -9999px, 0)",
      willChange: "transform, opacity",
    });

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      alpha: true,
      antialias: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(this.canvasSize, this.canvasSize, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, 1, 0.1, 20);
    this.camera.position.set(0, 0, 4.1);
    this.camera.lookAt(0, 0, 0);

    const ambient = new THREE.AmbientLight("#F4EDE0", 0.95);
    const key = new THREE.DirectionalLight("#FFE7BA", 1.9);
    key.position.set(2.2, 3.4, 3.2);
    const rim = new THREE.PointLight("#C8A25A", 2.2, 10);
    rim.position.set(-2.0, -1.6, 2.0);
    this.scene.add(ambient, key, rim);

    this.scene.add(this.asset.root);

    // Pooled click spark system (zero runtime allocations)
    const positions = new Float32Array(this.sparkCount * 3);
    for (let i = 0; i < this.sparkCount; i += 1) {
      this.sparks.push({ x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 0.38 });
    }
    this.sparkGeometry = new THREE.BufferGeometry();
    this.sparkGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    this.sparkMaterial = new THREE.PointsMaterial({
      color: "#E8C678",
      size: 0.065,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.sparkPoints = new THREE.Points(this.sparkGeometry, this.sparkMaterial);
    this.scene.add(this.sparkPoints);

    document.body.appendChild(this.canvas);
    this.attachListeners();
  }

  private attachListeners(): void {
    window.addEventListener("pointermove", this.handlePointerMove, { passive: true });
    window.addEventListener("pointerdown", this.handlePointerDown, { passive: true });
    window.addEventListener("pointerover", this.handlePointerOver, { passive: true });
    document.addEventListener("mouseleave", this.handleMouseLeave, { passive: true });
  }

  private detachListeners(): void {
    window.removeEventListener("pointermove", this.handlePointerMove);
    window.removeEventListener("pointerdown", this.handlePointerDown);
    window.removeEventListener("pointerover", this.handlePointerOver);
    document.removeEventListener("mouseleave", this.handleMouseLeave);
  }

  private handlePointerMove = (e: PointerEvent): void => {
    if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;

    this.targetX = e.clientX;
    this.targetY = e.clientY;
    if (!this.isVisible) {
      this.currentX = e.clientX;
      this.currentY = e.clientY;
      this.prevTargetX = e.clientX;
      this.prevTargetY = e.clientY;
      this.isVisible = true;
    }

    const dx = e.clientX - this.prevTargetX;
    const dy = e.clientY - this.prevTargetY;
    this.prevTargetX = e.clientX;
    this.prevTargetY = e.clientY;

    const speedSq = dx * dx + dy * dy;
    if (speedSq > 2.2) {
      this.velX = dx;
      this.velY = dy;
      // Subtle directional lean aligned to travel vector, clamped so hotspot stays intuitive
      const rawTilt = Math.atan2(dy, dx) * 0.14;
      this.targetAngle = THREE.MathUtils.clamp(rawTilt, -0.34, 0.34);
    }
  };

  private handlePointerOver = (e: PointerEvent): void => {
    if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;
    const target = e.target instanceof Element ? e.target : null;
    this.isNativeTextHovered = Boolean(target?.closest(TEXT_INPUT_SELECTOR));
    this.isHoveringInteractive = Boolean(target?.closest(INTERACTIVE_SELECTOR));
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;
    if (this.isNativeTextHovered) return;

    this.clickImpulse = 1;
    for (let i = 0; i < this.sparkCount; i += 1) {
      const a = (i / this.sparkCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const spd = 1.2 + Math.random() * 1.4;
      this.sparks[i].x = 0;
      this.sparks[i].y = 0;
      this.sparks[i].vx = Math.cos(a) * spd;
      this.sparks[i].vy = Math.sin(a) * spd;
      this.sparks[i].life = 0.36;
      this.sparks[i].maxLife = 0.36;
    }
  };

  private handleMouseLeave = (): void => {
    this.isVisible = false;
  };

  setEnabled(enabled: boolean): void {
    const show = enabled && this.isVisible && !this.isNativeTextHovered;
    this.canvas.style.opacity = show ? "1" : "0";
    if (enabled && !this.isNativeTextHovered && this.isVisible) {
      document.documentElement.classList.add("has-3d-spear-cursor");
    } else {
      document.documentElement.classList.remove("has-3d-spear-cursor");
    }
  }

  updateAndRender(dt: number, enabled: boolean): boolean {
    if (this.isDisposed) return false;
    this.setEnabled(enabled);

    if (!enabled || !this.isVisible || this.isNativeTextHovered) {
      return false;
    }

    // Fast, responsive pointer tracking without floaty lag
    const followFactor = 1 - Math.exp(-36 * dt);
    this.currentX += (this.targetX - this.currentX) * followFactor;
    this.currentY += (this.targetY - this.currentY) * followFactor;

    const posX = Math.round((this.currentX - this.hotspotOffset) * 10) / 10;
    const posY = Math.round((this.currentY - this.hotspotOffset) * 10) / 10;
    this.canvas.style.transform = `translate3d(${posX}px, ${posY}px, 0)`;

    // Decay directional velocity & return naturally to rest pose
    this.velX *= Math.exp(-10 * dt);
    this.velY *= Math.exp(-10 * dt);
    this.targetAngle *= Math.exp(-6.5 * dt);
    this.currentAngle += (this.targetAngle - this.currentAngle) * (1 - Math.exp(-16 * dt));

    // Restrained click thrust & recoil
    this.clickImpulse *= Math.exp(-14 * dt);
    const hoverTarget = this.isHoveringInteractive ? 1 : 0;
    this.hoverBoost += (hoverTarget - this.hoverBoost) * (1 - Math.exp(-14 * dt));

    this.asset.root.rotation.z = this.currentAngle - this.hoverBoost * 0.08;
    this.asset.root.rotation.y = this.velX * 0.015 + this.hoverBoost * 0.14;
    this.asset.root.rotation.x = -this.velY * 0.012;
    this.asset.root.position.set(
      this.clickImpulse * -0.09,
      this.clickImpulse * 0.09,
      this.clickImpulse * -0.22,
    );
    const scaleBoost = 1 + this.hoverBoost * 0.08 - this.clickImpulse * 0.05;
    this.asset.root.scale.setScalar(scaleBoost);

    // Subtle secondary trailing chain animation
    for (let i = 0; i < this.asset.chainNodes.length; i += 1) {
      const node = this.asset.chainNodes[i];
      const lag = (i + 1) * 0.08;
      node.rotation.z = Math.sin(performance.now() * 0.005 + i) * 0.04 + this.velX * lag * 0.025;
      node.rotation.x = this.velY * lag * 0.025;
    }

    // Hover highlight on metallic surfaces
    for (const mat of this.asset.tipMaterialTargets) {
      mat.emissive.setHex(0xc8a25a);
      mat.emissiveIntensity = 0.06 + this.hoverBoost * 0.28 + this.clickImpulse * 0.45;
    }

    // Update click burst sparks
    let anySparkAlive = false;
    const posAttr = this.sparkGeometry.getAttribute("position") as THREE.BufferAttribute;
    let maxLifeRatio = 0;
    for (let i = 0; i < this.sparkCount; i += 1) {
      const s = this.sparks[i];
      if (s.life > 0) {
        anySparkAlive = true;
        s.life = Math.max(0, s.life - dt);
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vx *= Math.exp(-4.5 * dt);
        s.vy *= Math.exp(-4.5 * dt);
        maxLifeRatio = Math.max(maxLifeRatio, s.life / s.maxLife);
      }
      posAttr.setXYZ(i, s.x, s.y, 0);
    }
    posAttr.needsUpdate = true;
    this.sparkMaterial.opacity = anySparkAlive ? maxLifeRatio * 0.9 : 0;

    this.renderer.render(this.scene, this.camera);
    return true;
  }

  dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;
    document.documentElement.classList.remove("has-3d-spear-cursor");
    this.detachListeners();
    disposeObject3D(this.asset.root);
    this.sparkGeometry.dispose();
    this.sparkMaterial.dispose();
    this.renderer.dispose();
    this.canvas.remove();
  }
}
