import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import {
  disposeObject3D,
  disposeSharedModelLoaders,
  loadChainSpearModel,
  loadFireInTheSkyModel,
  type LoadedChainSpear,
  type ModelAssetState,
} from "./assets";
import { CapsuleStageRig, type CapsuleViewportOptions } from "./capsuleScene";
import { ChainSpearCursorController } from "./chainSpearCursor";
import { createSoftSparkTexture } from "./materials";

interface RegisteredViewport {
  id: string;
  element: HTMLElement;
  rig: CapsuleStageRig | null;
  options: CapsuleViewportOptions;
}

export interface PerformanceMetrics {
  fps: number;
  avgFrameMs: number;
  droppedFrames: number;
  qualityTier: "high" | "balanced" | "low";
  webglSupported: boolean;
}

interface ThreeStageContextValue {
  fireAsset: ModelAssetState;
  spearAsset: ModelAssetState;
  metrics: PerformanceMetrics;
  reducedMotion: boolean;
  isFinePointer: boolean;
  stageEnabled: boolean;
  setStageEnabled: (enabled: boolean) => void;
  customCursorEnabled: boolean;
  setCustomCursorEnabled: (enabled: boolean) => void;
  backgroundIntensity: number;
  setBackgroundIntensity: (intensity: number) => void;
  registerViewport: (id: string, element: HTMLElement, options: CapsuleViewportOptions) => void;
  updateViewport: (id: string, options: CapsuleViewportOptions) => void;
  nudgeViewportDrag: (id: string, deltaX: number, deltaY?: number) => void;
  unregisterViewport: (id: string) => void;
}

const ThreeStageContext = createContext<ThreeStageContextValue | null>(null);

const STORAGE_CURSOR_KEY = "ny27_cursor_mode";
const STORAGE_STAGE_KEY = "ny27_stage_enabled";

function detectWebGLSupport(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext("webgl2") || canvas.getContext("webgl")),
    );
  } catch {
    return false;
  }
}

function readStoredBoolean(key: string, defaultVal: boolean, expectedTrue: string): boolean {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return defaultVal;
    return raw === expectedTrue;
  } catch {
    return defaultVal;
  }
}

export function ThreeStageProvider({ children }: { children: React.ReactNode }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const envTextureRef = useRef<THREE.Texture | null>(null);
  const bgFireGroupRef = useRef<THREE.Group | null>(null);
  const viewportsRef = useRef<Map<string, RegisteredViewport>>(new Map());
  const spearControllerRef = useRef<ChainSpearCursorController | null>(null);
  const spearAssetRef = useRef<LoadedChainSpear | null>(null);

  const [webglSupported] = useState<boolean>(() => detectWebGLSupport());
  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false,
  );
  const [isFinePointer, setIsFinePointer] = useState<boolean>(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(hover: hover) and (pointer: fine)").matches
      : false,
  );
  const [stageEnabled, setStageEnabledState] = useState<boolean>(() =>
    typeof window !== "undefined" ? readStoredBoolean(STORAGE_STAGE_KEY, true, "on") : true,
  );
  const [customCursorEnabled, setCustomCursorEnabledState] = useState<boolean>(() =>
    typeof window !== "undefined" ? readStoredBoolean(STORAGE_CURSOR_KEY, true, "3d") : true,
  );
  const [backgroundIntensity, setBackgroundIntensity] = useState<number>(1);

  const [fireAsset, setFireAsset] = useState<ModelAssetState>({
    status: "idle",
    progress: 0,
    vertexCount: 0,
    triangleCount: 0,
  });
  const [spearAsset, setSpearAsset] = useState<ModelAssetState>({
    status: "idle",
    progress: 0,
    vertexCount: 0,
    triangleCount: 0,
  });
  const [metrics, setMetrics] = useState<PerformanceMetrics>({
    fps: 60,
    avgFrameMs: 16.6,
    droppedFrames: 0,
    qualityTier: "high",
    webglSupported,
  });

  const setStageEnabled = useCallback((enabled: boolean) => {
    setStageEnabledState(enabled);
    try {
      window.localStorage.setItem(STORAGE_STAGE_KEY, enabled ? "on" : "off");
    } catch {
      // Ignore storage failures in private browsing
    }
  }, []);

  const setCustomCursorEnabled = useCallback((enabled: boolean) => {
    setCustomCursorEnabledState(enabled);
    try {
      window.localStorage.setItem(STORAGE_CURSOR_KEY, enabled ? "3d" : "native");
    } catch {
      // Ignore storage failures
    }
  }, []);

  const reducedMotionRef = useRef(reducedMotion);
  reducedMotionRef.current = reducedMotion;
  const cursorPrefRef = useRef(stageEnabled && customCursorEnabled && isFinePointer && !reducedMotion);
  cursorPrefRef.current = stageEnabled && customCursorEnabled && isFinePointer && !reducedMotion;
  const bgIntensityRef = useRef(backgroundIntensity);
  bgIntensityRef.current = backgroundIntensity;

  const markActivityRef = useRef<() => void>(() => {});

  useEffect(() => {
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const pointerQuery = window.matchMedia("(hover: hover) and (pointer: fine)");
    const onMotionChange = () => setReducedMotion(motionQuery.matches);
    const onPointerChange = () => setIsFinePointer(pointerQuery.matches);

    motionQuery.addEventListener("change", onMotionChange);
    pointerQuery.addEventListener("change", onPointerChange);
    return () => {
      motionQuery.removeEventListener("change", onMotionChange);
      pointerQuery.removeEventListener("change", onPointerChange);
    };
  }, []);

  // Create or cleanly dispose ChainSpearCursorController whenever cursor mode toggles
  useEffect(() => {
    const shouldMountCursor =
      webglSupported && stageEnabled && customCursorEnabled && isFinePointer && !reducedMotion;

    if (!shouldMountCursor) {
      if (spearControllerRef.current) {
        spearControllerRef.current.dispose();
        spearControllerRef.current = null;
      }
      return;
    }

    if (spearAssetRef.current && !spearControllerRef.current) {
      spearControllerRef.current = new ChainSpearCursorController(spearAssetRef.current);
      markActivityRef.current();
    }
  }, [webglSupported, stageEnabled, customCursorEnabled, isFinePointer, reducedMotion, spearAsset.status]);

  // Main WebGL stage lifecycle: initializes when `stageEnabled && webglSupported`, disposes completely when turned off
  useEffect(() => {
    if (!webglSupported || !stageEnabled) {
      // Ensure registered viewports release any previous rigs cleanly when 3D Stage is disabled
      for (const vp of viewportsRef.current.values()) {
        vp.rig?.dispose();
        vp.rig = null;
      }
      if (spearControllerRef.current) {
        spearControllerRef.current.dispose();
        spearControllerRef.current = null;
      }
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;

    let renderer: THREE.WebGLRenderer;
    const initialDpr = Math.min(window.devicePixelRatio || 1, isFinePointer ? 1.5 : 1.25);
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: initialDpr < 1.25,
        powerPreference: "high-performance",
      });
    } catch {
      setMetrics((prev) => ({ ...prev, webglSupported: false }));
      return;
    }

    rendererRef.current = renderer;
    const glCtx = renderer.getContext();
    const dbg = glCtx.getExtension("WEBGL_debug_renderer_info");
    const gpuName = dbg ? String(glCtx.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : "";
    const isSoftwareGpu = /swiftshader|llvmpipe|softpipe|microsoft basic/i.test(gpuName);
    let currentDpr = isSoftwareGpu ? 1 : initialDpr;
    renderer.setPixelRatio(currentDpr);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.autoClear = false;

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    envTextureRef.current = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // Hydrate any already-mounted DOM viewports with fresh rigs
    for (const vp of viewportsRef.current.values()) {
      if (!vp.rig) {
        const rig = new CapsuleStageRig();
        rig.scene.environment = envTarget.texture;
        rig.scene.environmentIntensity = 0.9;
        rig.applyOptions(vp.options);
        vp.rig = rig;
      }
    }

    const bgScene = new THREE.Scene();
    bgScene.environment = envTarget.texture;
    bgScene.environmentIntensity = 0.55;
    const bgCamera = new THREE.PerspectiveCamera(
      46,
      window.innerWidth / Math.max(window.innerHeight, 1),
      0.1,
      80,
    );
    bgCamera.position.set(0, 0.4, 10.5);
    bgCamera.lookAt(0, 0, 0);

    const bgAmbient = new THREE.AmbientLight("#E8D9BF", 0.72);
    const bgKey = new THREE.DirectionalLight("#FFE7B8", 1.35);
    bgKey.position.set(4, 6, 5);
    const bgWarm = new THREE.PointLight("#C89B45", 2.2, 24);
    bgWarm.position.set(-4, -1.5, 4);
    bgScene.add(bgAmbient, bgKey, bgWarm);

    // Warm New Year midnight horizon backdrop (gives Liquid Glass panels real light to refract at <0.2ms/frame)
    const horizonGeo = new THREE.PlaneGeometry(36, 22);
    const horizonMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 1 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform float uTime;
        uniform float uIntensity;
        void main() {
          vec3 nightTop = vec3(0.035, 0.039, 0.055);
          vec3 charcoalMid = vec3(0.075, 0.078, 0.098);
          vec3 goldCore = vec3(0.78, 0.60, 0.31);
          vec3 ivoryFlare = vec3(0.96, 0.89, 0.75);

          float y = vUv.y;
          vec3 col = mix(nightTop, charcoalMid, smoothstep(0.0, 0.65, y));

          // Subtle rightward champagne horizon glow behind hero showcase and glass cards
          vec2 rightArc = vec2(0.72 + sin(uTime * 0.18) * 0.03, 0.44);
          float dMain = length((vUv - rightArc) * vec2(1.0, 1.45));
          float auraMain = exp(-dMain * 3.1) * 0.42 * uIntensity;

          // Secondary left warm candlelight bounce behind countdown & glass controls
          vec2 leftArc = vec2(0.24, 0.32 + cos(uTime * 0.14) * 0.02);
          float dLeft = length((vUv - leftArc) * vec2(0.9, 1.6));
          float auraLeft = exp(-dLeft * 3.6) * 0.24 * uIntensity;

          // Fine horizon band
          float band = exp(-pow((y - 0.36) * 6.5, 2.0)) * 0.18 * uIntensity;

          col += goldCore * (auraMain + auraLeft + band);
          col += ivoryFlare * exp(-dMain * 6.4) * 0.16 * uIntensity;

          gl_FragColor = vec4(col, 1.0);
        }
      `,
      depthWrite: false,
      depthTest: false,
    });
    const bgHorizon = new THREE.Mesh(horizonGeo, horizonMat);
    bgHorizon.position.set(0, 0, -14);
    bgScene.add(bgHorizon);

    // Subtle soft atmospheric ember starlight field
    const starCount = 56;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i += 1) {
      starPos[i * 3] = (((i * 73) % 100) / 100 - 0.5) * 18;
      starPos[i * 3 + 1] = (((i * 41) % 100) / 100 - 0.5) * 11;
      starPos[i * 3 + 2] = -3 - ((i * 19) % 100) / 14;
    }
    const starTex = createSoftSparkTexture();
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({
      color: "#EAC884",
      map: starTex,
      size: 0.14,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const bgStars = new THREE.Points(starGeo, starMat);
    bgScene.add(bgStars);

    let cancelled = false;
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    setFireAsset({ status: "loading", progress: 0.05, vertexCount: 0, triangleCount: 0 });
    loadFireInTheSkyModel((p) => {
      if (!cancelled) {
        setFireAsset((prev) => ({ ...prev, status: "loading", progress: p }));
      }
    }, maxAniso).then((result) => {
      if (cancelled) return;
      if (result.status === "ready") {
        bgFireGroupRef.current = result.asset.group;
        bgScene.add(result.asset.group);
        setFireAsset({
          status: "ready",
          progress: 1,
          vertexCount: result.asset.vertexCount,
          triangleCount: result.asset.triangleCount,
        });
        markActivityRef.current();
      } else if (result.status === "missing") {
        setFireAsset({ status: "missing", progress: 0, vertexCount: 0, triangleCount: 0 });
      } else {
        setFireAsset({
          status: "error",
          progress: 0,
          vertexCount: 0,
          triangleCount: 0,
          error: result.error,
        });
      }
    });

    if (isFinePointer) {
      setSpearAsset({ status: "loading", progress: 0.05, vertexCount: 0, triangleCount: 0 });
      loadChainSpearModel((p) => {
        if (!cancelled) {
          setSpearAsset((prev) => ({ ...prev, status: "loading", progress: p }));
        }
      }, maxAniso).then((result) => {
        if (cancelled) return;
        if (result.status === "ready") {
          spearAssetRef.current = result.asset;
          if (cursorPrefRef.current && !spearControllerRef.current) {
            spearControllerRef.current = new ChainSpearCursorController(result.asset);
          }
          setSpearAsset({
            status: "ready",
            progress: 1,
            vertexCount: result.asset.vertexCount,
            triangleCount: result.asset.triangleCount,
          });
          markActivityRef.current();
        } else if (result.status === "missing") {
          spearAssetRef.current = null;
          setSpearAsset({ status: "missing", progress: 0, vertexCount: 0, triangleCount: 0 });
        } else {
          spearAssetRef.current = null;
          setSpearAsset({
            status: "error",
            progress: 0,
            vertexCount: 0,
            triangleCount: 0,
            error: result.error,
          });
        }
      });
    } else {
      spearAssetRef.current = null;
      setSpearAsset({ status: "idle", progress: 0, vertexCount: 0, triangleCount: 0 });
    }

    let rafId = 0;
    let lastTime = performance.now();
    let lastActivityTime = lastTime;
    let pointerOffsetX = 0;
    let pointerOffsetY = 0;
    let qualityTier: "high" | "balanced" | "low" = "high";
    let qualityScale = 1;
    let frameSamples = 0;
    let frameTimeAccum = 0;
    let droppedFrames = 0;
    let statsTimer = lastTime;
    let lastIdleRender = 0;

    const markActive = () => {
      lastActivityTime = performance.now();
      if (rafId === 0 && !document.hidden) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };
    markActivityRef.current = markActive;

    const onPointerMove = (e: PointerEvent) => {
      pointerOffsetX = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2;
      pointerOffsetY = (e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2;
      markActive();
    };
    const onScrollOrResize = () => {
      renderer.setSize(window.innerWidth, window.innerHeight, false);
      bgCamera.aspect = window.innerWidth / Math.max(window.innerHeight, 1);
      bgCamera.updateProjectionMatrix();
      markActive();
    };
    const onVisibilityChange = () => {
      if (document.hidden && rafId !== 0) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (!document.hidden) {
        markActive();
      }
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", markActive, { passive: true });
    window.addEventListener("scroll", markActive, { passive: true });
    window.addEventListener("resize", onScrollOrResize, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityChange);

    const tick = (now: number) => {
      if (cancelled || document.hidden) {
        rafId = 0;
        return;
      }

      const rawDt = (now - lastTime) / 1000;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
      lastTime = now;

      const frameStart = performance.now();

      const hasLoopingViewports = Array.from(viewportsRef.current.values()).some(
        (v) => v.options.customization.effects.celebrationLoop || v.options.mode === "wish_jar",
      );
      const isRecentlyActive = now - lastActivityTime < 4000;
      const shouldRender =
        !reducedMotionRef.current || isRecentlyActive || hasLoopingViewports;

      if (!shouldRender) {
        rafId = 0;
        return;
      }

      // Reduce ambient-only rendering frequency when no 3D viewport is active and user is idle
      if (viewportsRef.current.size === 0 && !isRecentlyActive && now - lastIdleRender < 66) {
        rafId = requestAnimationFrame(tick);
        return;
      }
      lastIdleRender = now;

      const width = window.innerWidth;
      const height = window.innerHeight;

      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, width, height);
      renderer.clear(true, true, true);

      const intensity = bgIntensityRef.current;
      bgAmbient.intensity = 0.72 * intensity;
      bgKey.intensity = 1.35 * intensity;
      bgWarm.intensity = 2.2 * intensity;
      horizonMat.uniforms.uIntensity.value = intensity;

      if (!reducedMotionRef.current) {
        horizonMat.uniforms.uTime.value = now * 0.001;
        bgCamera.position.x += (pointerOffsetX * 0.42 - bgCamera.position.x) * (1 - Math.exp(-3 * dt));
        bgCamera.position.y += (0.4 - pointerOffsetY * 0.25 - bgCamera.position.y) * (1 - Math.exp(-3 * dt));
        bgCamera.lookAt(0, 0, 0);
        if (bgFireGroupRef.current) {
          bgFireGroupRef.current.rotation.y += dt * 0.025;
        }
        bgStars.rotation.y = now * 0.00003;
      }
      renderer.render(bgScene, bgCamera);

      if (viewportsRef.current.size > 0) {
        renderer.setScissorTest(true);
        for (const vp of viewportsRef.current.values()) {
          if (!vp.rig) continue;
          const rect = vp.element.getBoundingClientRect();
          if (
            rect.width < 12 ||
            rect.height < 12 ||
            rect.bottom < 0 ||
            rect.top > height ||
            rect.right < 0 ||
            rect.left > width
          ) {
            continue;
          }

          const bottom = height - rect.bottom;
          renderer.setViewport(rect.left, bottom, rect.width, rect.height);
          renderer.setScissor(rect.left, bottom, rect.width, rect.height);
          renderer.clearDepth();

          const aspect = rect.width / Math.max(rect.height, 1);
          if (Math.abs(vp.rig.camera.aspect - aspect) > 0.01) {
            vp.rig.camera.aspect = aspect;
            vp.rig.camera.position.z =
              aspect < 1.18 ? 6.75 * Math.min(1.45, 1.18 / Math.max(aspect, 0.55)) : 6.75;
            vp.rig.camera.updateProjectionMatrix();
          }

          vp.rig.update(dt, reducedMotionRef.current, qualityScale);
          renderer.render(vp.rig.scene, vp.rig.camera);
        }
        renderer.setScissorTest(false);
      }

      if (spearControllerRef.current) {
        spearControllerRef.current.updateAndRender(dt, cursorPrefRef.current);
      }

      const workMs = performance.now() - frameStart;
      frameSamples += 1;
      frameTimeAccum += rawDt * 1000;
      if (rawDt * 1000 > 24) {
        droppedFrames += 1;
      }

      if (now - statsTimer >= 1200 && frameSamples > 0) {
        const avgFrameMs = frameTimeAccum / frameSamples;
        const fps = Math.min(120, Math.round(1000 / Math.max(avgFrameMs, 1)));

        if (workMs > 14 || fps < 45) {
          qualityTier = "low";
          qualityScale = 0.5;
          if (currentDpr > 1) {
            currentDpr = 1;
            renderer.setPixelRatio(currentDpr);
          }
        } else if (fps < 55) {
          qualityTier = "balanced";
          qualityScale = 0.75;
        } else {
          qualityTier = "high";
          qualityScale = 1;
        }

        setMetrics({
          fps,
          avgFrameMs: Number(avgFrameMs.toFixed(1)),
          droppedFrames,
          qualityTier,
          webglSupported: true,
        });

        frameSamples = 0;
        frameTimeAccum = 0;
        statsTimer = now;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      if (rafId !== 0) cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", markActive);
      window.removeEventListener("scroll", markActive);
      window.removeEventListener("resize", onScrollOrResize);
      document.removeEventListener("visibilitychange", onVisibilityChange);

      for (const vp of viewportsRef.current.values()) {
        vp.rig?.dispose();
        vp.rig = null;
      }

      if (spearControllerRef.current) {
        spearControllerRef.current.dispose();
        spearControllerRef.current = null;
      }
      if (bgFireGroupRef.current) {
        disposeObject3D(bgFireGroupRef.current);
        bgFireGroupRef.current = null;
      }
      starGeo.dispose();
      starMat.dispose();
      starTex.dispose();
      horizonGeo.dispose();
      horizonMat.dispose();
      envTarget.dispose();
      envTextureRef.current = null;
      renderer.dispose();
      disposeSharedModelLoaders();
      rendererRef.current = null;
    };
  }, [webglSupported, stageEnabled, isFinePointer]);

  const registerViewport = useCallback(
    (id: string, element: HTMLElement, options: CapsuleViewportOptions) => {
      const existing = viewportsRef.current.get(id);
      if (existing) {
        existing.element = element;
        existing.options = options;
        existing.rig?.applyOptions(options);
      } else {
        let rig: CapsuleStageRig | null = null;
        if (webglSupported && stageEnabled) {
          rig = new CapsuleStageRig();
          if (envTextureRef.current) {
            rig.scene.environment = envTextureRef.current;
            rig.scene.environmentIntensity = 0.9;
          }
          rig.applyOptions(options);
        }
        viewportsRef.current.set(id, { id, element, rig, options });
      }
      markActivityRef.current();
    },
    [webglSupported, stageEnabled],
  );

  const updateViewport = useCallback((id: string, options: CapsuleViewportOptions) => {
    const existing = viewportsRef.current.get(id);
    if (!existing) return;
    existing.options = options;
    existing.rig?.applyOptions(options);
    markActivityRef.current();
  }, []);

  const nudgeViewportDrag = useCallback((id: string, deltaX: number, deltaY = 0) => {
    const existing = viewportsRef.current.get(id);
    if (!existing?.rig) return;
    existing.rig.nudgeDrag(deltaX, deltaY);
    markActivityRef.current();
  }, []);

  const unregisterViewport = useCallback((id: string) => {
    const existing = viewportsRef.current.get(id);
    if (!existing) return;
    existing.rig?.dispose();
    viewportsRef.current.delete(id);
  }, []);

  const value = useMemo<ThreeStageContextValue>(
    () => ({
      fireAsset,
      spearAsset,
      metrics,
      reducedMotion,
      isFinePointer,
      stageEnabled,
      setStageEnabled,
      customCursorEnabled,
      setCustomCursorEnabled,
      backgroundIntensity,
      setBackgroundIntensity,
      registerViewport,
      updateViewport,
      nudgeViewportDrag,
      unregisterViewport,
    }),
    [
      fireAsset,
      spearAsset,
      metrics,
      reducedMotion,
      isFinePointer,
      stageEnabled,
      setStageEnabled,
      customCursorEnabled,
      setCustomCursorEnabled,
      backgroundIntensity,
      registerViewport,
      updateViewport,
      nudgeViewportDrag,
      unregisterViewport,
    ],
  );

  return (
    <ThreeStageContext.Provider value={value}>
      {webglSupported && stageEnabled && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="stage-webgl-canvas"
          style={{
            position: "fixed",
            inset: 0,
            width: "100vw",
            height: "100vh",
            pointerEvents: "none",
            zIndex: 1,
          }}
        />
      )}
      {children}
    </ThreeStageContext.Provider>
  );
}

export function useThreeStage(): ThreeStageContextValue {
  const ctx = useContext(ThreeStageContext);
  if (!ctx) {
    throw new Error("useThreeStage must be used inside ThreeStageProvider");
  }
  return ctx;
}
