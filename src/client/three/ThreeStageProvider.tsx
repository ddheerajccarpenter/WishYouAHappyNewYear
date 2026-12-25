import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { DEFAULT_CUSTOMIZATION, type CapsuleCustomization } from "../../shared/customization";
import {
  PrecisionCapsuleRig,
  type ChamberIndex,
  type LiveCapsuleBindings,
} from "./capsuleScene";
import { createStudioSoftboxPMREM } from "./studioEnvironment";

export interface PerformanceMetrics {
  fps: number;
  avgFrameMs: number;
  droppedFrames: number;
  qualityTier: "high" | "balanced" | "low";
  webglSupported: boolean;
}

interface ThreeStageContextValue {
  metrics: PerformanceMetrics;
  reducedMotion: boolean;
  motionEnabled: boolean;
  setMotionEnabled: (enabled: boolean) => void;
  exploded: boolean;
  setExploded: (exploded: boolean) => void;
  activeChamber: ChamberIndex | null;
  setActiveChamber: (chamber: ChamberIndex | null) => void;
  setCapsuleCustomization: (customization: CapsuleCustomization, isUnlocked?: boolean) => void;
  setLiveBindings: (bindings: LiveCapsuleBindings) => void;
  triggerSealSequence: () => void;
  setDrawerOpen: (open: boolean) => void;
}

const ThreeStageContext = createContext<ThreeStageContextValue | null>(null);

const STORAGE_MOTION_KEY = "ny27_motion_enabled";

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

function readStoredMotion(): boolean {
  try {
    const raw = window.localStorage.getItem(STORAGE_MOTION_KEY);
    if (raw === null) return true;
    return raw === "on";
  } catch {
    return true;
  }
}

export function ThreeStageProvider({ children }: { children: React.ReactNode }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rigRef = useRef<PrecisionCapsuleRig | null>(null);

  const customizationRef = useRef<CapsuleCustomization>(DEFAULT_CUSTOMIZATION);
  const unlockedRef = useRef(false);
  const drawerOpenRef = useRef(false);
  const bindingsRef = useRef<LiveCapsuleBindings>({
    photoUrls: [],
    noteHasText: false,
    wishHasText: false,
  });

  const [webglSupported] = useState<boolean>(() => detectWebGLSupport());
  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false,
  );
  const [motionEnabled, setMotionEnabledState] = useState<boolean>(() =>
    typeof window !== "undefined" ? readStoredMotion() : true,
  );
  const [exploded, setExplodedState] = useState<boolean>(false);
  const [activeChamber, setActiveChamberState] = useState<ChamberIndex | null>(null);

  const [metrics, setMetrics] = useState<PerformanceMetrics>({
    fps: 60,
    avgFrameMs: 16.6,
    droppedFrames: 0,
    qualityTier: "high",
    webglSupported,
  });

  const explodedRef = useRef(exploded);
  explodedRef.current = exploded;
  const activeChamberRef = useRef(activeChamber);
  activeChamberRef.current = activeChamber;
  const effectiveMotionRef = useRef(motionEnabled && !reducedMotion);
  effectiveMotionRef.current = motionEnabled && !reducedMotion;

  const syncRigConfig = useCallback(() => {
    rigRef.current?.applyConfig({
      customization: customizationRef.current,
      exploded: explodedRef.current,
      activeChamber: activeChamberRef.current,
      isUnlocked: unlockedRef.current,
    });
  }, []);

  const setMotionEnabled = useCallback((enabled: boolean) => {
    setMotionEnabledState(enabled);
    try {
      window.localStorage.setItem(STORAGE_MOTION_KEY, enabled ? "on" : "off");
    } catch {
      // Ignore storage errors
    }
  }, []);

  const setExploded = useCallback(
    (next: boolean) => {
      explodedRef.current = next;
      setExplodedState(next);
      if (!next) {
        activeChamberRef.current = null;
        setActiveChamberState(null);
      }
      syncRigConfig();
    },
    [syncRigConfig],
  );

  const setActiveChamber = useCallback(
    (chamber: ChamberIndex | null) => {
      activeChamberRef.current = chamber;
      setActiveChamberState(chamber);
      if (chamber !== null && !explodedRef.current) {
        explodedRef.current = true;
        setExplodedState(true);
      }
      syncRigConfig();
    },
    [syncRigConfig],
  );

  const setCapsuleCustomization = useCallback(
    (customization: CapsuleCustomization, isUnlocked = false) => {
      customizationRef.current = customization;
      unlockedRef.current = isUnlocked;
      syncRigConfig();
    },
    [syncRigConfig],
  );

  const setLiveBindings = useCallback((bindings: LiveCapsuleBindings) => {
    bindingsRef.current = bindings;
    rigRef.current?.setLiveBindings(bindings);
  }, []);

  const triggerSealSequence = useCallback(() => {
    explodedRef.current = false;
    activeChamberRef.current = null;
    setExplodedState(false);
    setActiveChamberState(null);
    rigRef.current?.triggerSealSequence();
  }, []);

  const setDrawerOpen = useCallback((open: boolean) => {
    drawerOpenRef.current = open;
    rigRef.current?.updateViewportSize(window.innerWidth, window.innerHeight, open);
  }, []);

  useEffect(() => {
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMotionChange = () => setReducedMotion(motionQuery.matches);
    motionQuery.addEventListener("change", onMotionChange);
    return () => {
      motionQuery.removeEventListener("change", onMotionChange);
    };
  }, []);

  useEffect(() => {
    if (!webglSupported) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const dprCap = Math.min(window.devicePixelRatio || 1, 2);
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        powerPreference: "high-performance",
      });
    } catch {
      setMetrics((prev) => ({ ...prev, webglSupported: false }));
      return;
    }

    const glCtx = renderer.getContext();
    const dbg = glCtx.getExtension("WEBGL_debug_renderer_info");
    const gpuName = dbg ? String(glCtx.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : "";
    const isSoftwareGpu = /swiftshader|llvmpipe|softpipe|microsoft basic/i.test(gpuName);

    let currentDpr = isSoftwareGpu ? 1 : dprCap;
    renderer.setPixelRatio(currentDpr);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.setClearColor(0x000000, 0);

    const envTarget = createStudioSoftboxPMREM(renderer);

    const rig = new PrecisionCapsuleRig(canvas, isSoftwareGpu);
    rig.scene.environment = envTarget.texture;
    rig.scene.environmentIntensity = 1.05;
    rig.applyConfig({
      customization: customizationRef.current,
      exploded: explodedRef.current,
      activeChamber: activeChamberRef.current,
      isUnlocked: unlockedRef.current,
    });
    rig.setLiveBindings(bindingsRef.current);
    rig.updateViewportSize(window.innerWidth, window.innerHeight, drawerOpenRef.current);
    rigRef.current = rig;

    let pointerDownX = 0;
    let pointerDownY = 0;
    let isPointerDown = false;

    const onPointerDown = (e: PointerEvent) => {
      isPointerDown = true;
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
      canvas.style.cursor = "grabbing";
    };

    const onPointerMove = (e: PointerEvent) => {
      if (isPointerDown) return;
      const { hit } = rig.raycastCapsule(e.clientX, e.clientY);
      canvas.style.cursor = hit ? "pointer" : "grab";
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
      isPointerDown = false;
      if (dist < 6) {
        const { hit, chamber } = rig.raycastCapsule(e.clientX, e.clientY);
        if (hit) {
          if (!explodedRef.current) {
            setExploded(true);
            if (chamber) setActiveChamber(chamber);
          } else if (chamber && activeChamberRef.current !== chamber) {
            setActiveChamber(chamber);
          } else {
            setExploded(false);
          }
        }
      }
      const { hit } = rig.raycastCapsule(e.clientX, e.clientY);
      canvas.style.cursor = hit ? "pointer" : "grab";
    };

    const onPointerLeave = () => {
      isPointerDown = false;
      canvas.style.cursor = "grab";
    };

    const onResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      renderer.setSize(w, h, false);
      rig.updateViewportSize(w, h, drawerOpenRef.current);
    };

    canvas.addEventListener("pointerdown", onPointerDown, { passive: true });
    canvas.addEventListener("pointermove", onPointerMove, { passive: true });
    canvas.addEventListener("pointerup", onPointerUp, { passive: true });
    canvas.addEventListener("pointerleave", onPointerLeave, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });

    let cancelled = false;
    let rafId = 0;
    let lastTime = performance.now();
    let qualityTier: "high" | "balanced" | "low" = "high";
    let frameSamples = 0;
    let frameTimeAccum = 0;
    let droppedFrames = 0;
    let statsTimer = lastTime;

    const onVisibilityChange = () => {
      if (document.hidden && rafId !== 0) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (!document.hidden && rafId === 0 && !cancelled) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };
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
      rig.update(dt, effectiveMotionRef.current);
      renderer.render(rig.scene, rig.camera);

      const workMs = performance.now() - frameStart;
      frameSamples += 1;
      frameTimeAccum += rawDt * 1000;
      if (rawDt * 1000 > 24) {
        droppedFrames += 1;
      }

      if (now - statsTimer >= 1400 && frameSamples > 0) {
        const avgFrameMs = frameTimeAccum / frameSamples;
        const fps = Math.min(120, Math.round(1000 / Math.max(avgFrameMs, 1)));

        if (workMs > 14 || fps < 45) {
          qualityTier = "low";
          if (currentDpr > 1) {
            currentDpr = 1;
            renderer.setPixelRatio(currentDpr);
          }
        } else if (fps < 55) {
          qualityTier = "balanced";
        } else {
          qualityTier = "high";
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
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibilityChange);

      rig.dispose();
      rigRef.current = null;
      envTarget.dispose();
      renderer.dispose();
    };
  }, [webglSupported, setExploded, setActiveChamber]);

  const value = useMemo<ThreeStageContextValue>(
    () => ({
      metrics,
      reducedMotion,
      motionEnabled,
      setMotionEnabled,
      exploded,
      setExploded,
      activeChamber,
      setActiveChamber,
      setCapsuleCustomization,
      setLiveBindings,
      triggerSealSequence,
      setDrawerOpen,
    }),
    [
      metrics,
      reducedMotion,
      motionEnabled,
      setMotionEnabled,
      exploded,
      setExploded,
      activeChamber,
      setActiveChamber,
      setCapsuleCustomization,
      setLiveBindings,
      triggerSealSequence,
      setDrawerOpen,
    ],
  );

  return (
    <ThreeStageContext.Provider value={value}>
      {webglSupported && (
        <canvas
          ref={canvasRef}
          aria-label="Interactive 3D 2027 Precision Time Capsule"
          className="stage-webgl-canvas"
          style={{
            position: "fixed",
            inset: 0,
            width: "100vw",
            height: "100dvh",
            display: "block",
            pointerEvents: "auto",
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
