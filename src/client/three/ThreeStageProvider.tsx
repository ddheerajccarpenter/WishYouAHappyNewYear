import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { DEFAULT_CUSTOMIZATION, type CapsuleCustomization } from "../../shared/customization";
import {
  getPreviewChamberContent,
  resolveOpenAttempt,
  type ChamberStageContent,
} from "../lib/chamberContent";
import {
  PrecisionCapsuleRig,
  type ChamberIndex,
  type LiveCapsuleBindings,
  type StagePhase,
} from "./capsuleScene";
import {
  createStudioSoftboxPMREM,
  type StudioLightingRigKey,
} from "./studioEnvironment";
import { StudioAtmosphere } from "../components/StudioAtmosphere";

export interface PerformanceMetrics {
  fps: number;
  avgFrameMs: number;
  droppedFrames: number;
  qualityTier: "high" | "balanced" | "low";
  webglSupported: boolean;
  idlePaused?: boolean;
}

export interface LockNoticeState {
  message: string;
  tick: number;
}

const RIG_ORDER: StudioLightingRigKey[] = ["obsidian", "titanium", "tungsten"];

interface ThreeStageContextValue {
  metrics: PerformanceMetrics;
  reducedMotion: boolean;
  motionEnabled: boolean;
  setMotionEnabled: (enabled: boolean) => void;
  explodeProgress: number;
  setExplodeProgress: (progress: number) => void;
  exploded: boolean;
  setExploded: (exploded: boolean) => void;
  stage: StagePhase;
  activeChamber: ChamberIndex | null;
  setActiveChamber: (chamber: ChamberIndex | null) => void;
  enterChamber: (chamber: ChamberIndex) => void;
  openActiveChamber: () => boolean;
  closeOpenedOverlay: () => void;
  exitToOverview: () => void;
  activePhotoIndex: number;
  setActivePhotoIndex: React.Dispatch<React.SetStateAction<number>>;
  isTimeLocked: boolean;
  lockNotice: LockNoticeState | null;
  dismissLockNotice: () => void;
  stageContent: ChamberStageContent;
  setStageContent: (content: ChamberStageContent) => void;
  lightingRig: StudioLightingRigKey;
  setLightingRig: (rig: StudioLightingRigKey) => void;
  cycleLightingRig: () => void;
  autoOrbit: boolean;
  setAutoOrbit: (autoOrbit: boolean) => void;
  resetView: () => void;
  setCapsuleCustomization: (
    customization: CapsuleCustomization,
    isUnlocked?: boolean,
    isTimeLocked?: boolean,
  ) => void;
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
  const wakeRendererRef = useRef<(() => void) | null>(null);
  const lockTimerRef = useRef<number | null>(null);

  const customizationRef = useRef<CapsuleCustomization>(DEFAULT_CUSTOMIZATION);
  const unlockedRef = useRef(false);
  const timeLockedRef = useRef(false);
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
  const [explodeProgress, setExplodeProgressState] = useState<number>(0);
  const [stage, setStageState] = useState<StagePhase>("overview");
  const [activeChamber, setActiveChamberState] = useState<ChamberIndex | null>(null);
  const [activePhotoIndex, setActivePhotoIndexState] = useState<number>(0);
  const [isTimeLocked, setIsTimeLocked] = useState<boolean>(false);
  const [lockNotice, setLockNotice] = useState<LockNoticeState | null>(null);
  const [stageContent, setStageContentState] = useState<ChamberStageContent>(() =>
    getPreviewChamberContent(),
  );
  const [lightingRig, setLightingRigState] = useState<StudioLightingRigKey>("obsidian");
  const [autoOrbit, setAutoOrbitState] = useState<boolean>(true);

  const [metrics, setMetrics] = useState<PerformanceMetrics>({
    fps: 60,
    avgFrameMs: 16.6,
    droppedFrames: 0,
    qualityTier: "high",
    webglSupported,
    idlePaused: false,
  });

  const explodeRef = useRef(explodeProgress);
  explodeRef.current = explodeProgress;
  const stageRef = useRef(stage);
  stageRef.current = stage;
  const activeChamberRef = useRef(activeChamber);
  activeChamberRef.current = activeChamber;
  const activePhotoIndexRef = useRef(activePhotoIndex);
  activePhotoIndexRef.current = activePhotoIndex;
  const lightingRigRef = useRef(lightingRig);
  lightingRigRef.current = lightingRig;
  const autoOrbitRef = useRef(autoOrbit);
  autoOrbitRef.current = autoOrbit;
  const effectiveMotionRef = useRef(motionEnabled && !reducedMotion);
  effectiveMotionRef.current = motionEnabled && !reducedMotion;

  const syncRigConfig = useCallback(() => {
    rigRef.current?.applyConfig({
      customization: customizationRef.current,
      explodeProgress: explodeRef.current,
      activeChamber: activeChamberRef.current,
      stage: stageRef.current,
      activePhotoIndex: activePhotoIndexRef.current,
      lightingRig: lightingRigRef.current,
      autoOrbit: autoOrbitRef.current,
      isUnlocked: unlockedRef.current,
    });
    wakeRendererRef.current?.();
  }, []);

  const dismissLockNotice = useCallback(() => {
    if (lockTimerRef.current !== null) {
      window.clearTimeout(lockTimerRef.current);
      lockTimerRef.current = null;
    }
    setLockNotice(null);
  }, []);

  const triggerLockFeedback = useCallback((chamber: ChamberIndex, message: string) => {
    rigRef.current?.triggerLockShake(chamber);
    wakeRendererRef.current?.();
    if (lockTimerRef.current !== null) {
      window.clearTimeout(lockTimerRef.current);
    }
    setLockNotice({
      message,
      tick: Date.now(),
    });
    lockTimerRef.current = window.setTimeout(() => {
      setLockNotice(null);
      lockTimerRef.current = null;
    }, 3200);
  }, []);

  const setMotionEnabled = useCallback((enabled: boolean) => {
    setMotionEnabledState(enabled);
    try {
      window.localStorage.setItem(STORAGE_MOTION_KEY, enabled ? "on" : "off");
    } catch {
      // Ignore storage errors
    }
    wakeRendererRef.current?.();
  }, []);

  const setExplodeProgress = useCallback(
    (progress: number) => {
      const clamped = Math.min(1, Math.max(0, progress));
      explodeRef.current = clamped;
      setExplodeProgressState(clamped);
      if (clamped < 0.05 && activeChamberRef.current !== null) {
        activeChamberRef.current = null;
        setActiveChamberState(null);
        stageRef.current = "overview";
        setStageState("overview");
      }
      syncRigConfig();
    },
    [syncRigConfig],
  );

  const setExploded = useCallback(
    (next: boolean) => {
      const val = next ? 1 : 0;
      explodeRef.current = val;
      setExplodeProgressState(val);
      if (!next && activeChamberRef.current !== null) {
        activeChamberRef.current = null;
        setActiveChamberState(null);
        stageRef.current = "overview";
        setStageState("overview");
      }
      syncRigConfig();
    },
    [syncRigConfig],
  );

  const enterChamber = useCallback(
    (chamber: ChamberIndex) => {
      dismissLockNotice();
      activeChamberRef.current = chamber;
      setActiveChamberState(chamber);
      stageRef.current = "inside";
      setStageState("inside");
      syncRigConfig();
    },
    [dismissLockNotice, syncRigConfig],
  );

  const exitToOverview = useCallback(() => {
    dismissLockNotice();
    activeChamberRef.current = null;
    setActiveChamberState(null);
    stageRef.current = "overview";
    setStageState("overview");
    syncRigConfig();
  }, [dismissLockNotice, syncRigConfig]);

  const setActiveChamber = useCallback(
    (chamber: ChamberIndex | null) => {
      if (chamber === null) {
        exitToOverview();
      } else {
        enterChamber(chamber);
      }
    },
    [enterChamber, exitToOverview],
  );

  const openActiveChamber = useCallback((): boolean => {
    const ch = activeChamberRef.current;
    const outcome = resolveOpenAttempt(ch, timeLockedRef.current);
    if (!outcome.allowed) {
      if (ch !== null && outcome.lockMessage) {
        triggerLockFeedback(ch, outcome.lockMessage);
      }
      return false;
    }
    dismissLockNotice();
    stageRef.current = outcome.nextStage;
    setStageState(outcome.nextStage);
    syncRigConfig();
    return true;
  }, [dismissLockNotice, syncRigConfig, triggerLockFeedback]);

  const closeOpenedOverlay = useCallback(() => {
    if (stageRef.current !== "opened") return;
    stageRef.current = activeChamberRef.current !== null ? "inside" : "overview";
    setStageState(stageRef.current);
    syncRigConfig();
  }, [syncRigConfig]);

  const setActivePhotoIndex = useCallback<React.Dispatch<React.SetStateAction<number>>>(
    (action) => {
      setActivePhotoIndexState((prev) => {
        const next = typeof action === "function" ? action(prev) : action;
        activePhotoIndexRef.current = next;
        rigRef.current?.applyConfig({
          customization: customizationRef.current,
          explodeProgress: explodeRef.current,
          activeChamber: activeChamberRef.current,
          stage: stageRef.current,
          activePhotoIndex: next,
          lightingRig: lightingRigRef.current,
          autoOrbit: autoOrbitRef.current,
          isUnlocked: unlockedRef.current,
        });
        wakeRendererRef.current?.();
        return next;
      });
    },
    [],
  );

  const setLightingRig = useCallback(
    (rig: StudioLightingRigKey) => {
      lightingRigRef.current = rig;
      setLightingRigState(rig);
      syncRigConfig();
    },
    [syncRigConfig],
  );

  const cycleLightingRig = useCallback(() => {
    const idx = RIG_ORDER.indexOf(lightingRigRef.current);
    const next = RIG_ORDER[(idx + 1) % RIG_ORDER.length];
    lightingRigRef.current = next;
    setLightingRigState(next);
    syncRigConfig();
  }, [syncRigConfig]);

  const setAutoOrbit = useCallback(
    (next: boolean) => {
      autoOrbitRef.current = next;
      setAutoOrbitState(next);
      syncRigConfig();
    },
    [syncRigConfig],
  );

  const resetView = useCallback(() => {
    dismissLockNotice();
    activeChamberRef.current = null;
    setActiveChamberState(null);
    stageRef.current = "overview";
    setStageState("overview");
    explodeRef.current = 0;
    setExplodeProgressState(0);
    autoOrbitRef.current = true;
    setAutoOrbitState(true);
    syncRigConfig();
    rigRef.current?.resetView();
  }, [dismissLockNotice, syncRigConfig]);

  const setCapsuleCustomization = useCallback(
    (customization: CapsuleCustomization, isUnlocked = false, lockedGuard = false) => {
      customizationRef.current = customization;
      unlockedRef.current = isUnlocked;
      timeLockedRef.current = lockedGuard;
      setIsTimeLocked(lockedGuard);
      syncRigConfig();
    },
    [syncRigConfig],
  );

  const setLiveBindings = useCallback((bindings: LiveCapsuleBindings) => {
    bindingsRef.current = bindings;
    rigRef.current?.setLiveBindings(bindings);
    wakeRendererRef.current?.();
  }, []);

  const setStageContent = useCallback((content: ChamberStageContent) => {
    setStageContentState(content);
  }, []);

  const triggerSealSequence = useCallback(() => {
    dismissLockNotice();
    explodeRef.current = 0;
    activeChamberRef.current = null;
    stageRef.current = "overview";
    setExplodeProgressState(0);
    setActiveChamberState(null);
    setStageState("overview");
    rigRef.current?.triggerSealSequence();
    wakeRendererRef.current?.();
  }, [dismissLockNotice]);

  const setDrawerOpen = useCallback((open: boolean) => {
    drawerOpenRef.current = open;
    rigRef.current?.updateViewportSize(window.innerWidth, window.innerHeight, open);
    wakeRendererRef.current?.();
  }, []);

  useEffect(() => {
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMotionChange = () => setReducedMotion(motionQuery.matches);
    motionQuery.addEventListener("change", onMotionChange);
    return () => {
      motionQuery.removeEventListener("change", onMotionChange);
      if (lockTimerRef.current !== null) {
        window.clearTimeout(lockTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!webglSupported) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const dprCap = Math.min(window.devicePixelRatio || 1, 1.75);
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        powerPreference: "high-performance",
        preserveDrawingBuffer: true,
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
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = false;
    renderer.setClearColor(0x000000, 0);
    renderer.setClearAlpha(0);

    const envTarget = createStudioSoftboxPMREM(renderer);

    const rig = new PrecisionCapsuleRig(canvas);
    rig.scene.environment = envTarget.texture;
    rig.scene.environmentIntensity = 1.08;
    rig.applyConfig({
      customization: customizationRef.current,
      explodeProgress: explodeRef.current,
      activeChamber: activeChamberRef.current,
      stage: stageRef.current,
      activePhotoIndex: activePhotoIndexRef.current,
      lightingRig: lightingRigRef.current,
      autoOrbit: autoOrbitRef.current,
      isUnlocked: unlockedRef.current,
    });
    rig.setLiveBindings(bindingsRef.current);
    rig.updateViewportSize(window.innerWidth, window.innerHeight, drawerOpenRef.current);
    rigRef.current = rig;

    let pointerDownX = 0;
    let pointerDownY = 0;
    let isPointerDown = false;

    const onWindowPointerMove = (e: PointerEvent) => {
      if (stageRef.current === "opened") return;
      const nx = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
      const ny = (e.clientY / Math.max(window.innerHeight, 1)) * 2 - 1;
      rig.setPointerParallax(nx, ny);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (stageRef.current === "opened") return;
      isPointerDown = true;
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
      canvas.style.cursor = "grabbing";
    };

    const onPointerMove = (e: PointerEvent) => {
      if (isPointerDown || stageRef.current === "opened") return;
      const { hit } = rig.raycastCapsule(e.clientX, e.clientY);
      canvas.style.cursor = hit ? "pointer" : "grab";
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
      isPointerDown = false;
      if (stageRef.current === "opened") {
        canvas.style.cursor = "default";
        return;
      }
      if (dist < 6) {
        const hitResult = rig.raycastCapsule(e.clientX, e.clientY);
        if (hitResult.hit) {
          if (stageRef.current === "overview" && hitResult.chamber) {
            enterChamber(hitResult.chamber);
          } else if (stageRef.current === "inside" && hitResult.isChamberObject) {
            if (
              hitResult.chamber === 1 &&
              typeof hitResult.photoIndex === "number"
            ) {
              setActivePhotoIndex(hitResult.photoIndex);
            }
            openActiveChamber();
          }
        }
      }
      const { hit } = rig.raycastCapsule(e.clientX, e.clientY);
      canvas.style.cursor = hit ? "pointer" : "grab";
    };

    const onPointerLeave = () => {
      isPointerDown = false;
      canvas.style.cursor = stageRef.current === "opened" ? "default" : "grab";
    };

    let cancelled = false;
    let rafId = 0;
    let lastTime = performance.now();
    let openedSettledSince = performance.now();
    let qualityTier: "high" | "balanced" | "low" = "high";
    let frameSamples = 0;
    let frameTimeAccum = 0;
    let droppedFrames = 0;
    let statsTimer = lastTime;

    const wakeRenderer = () => {
      openedSettledSince = performance.now();
      statsTimer = performance.now();
      frameSamples = 0;
      frameTimeAccum = 0;
      if (!cancelled && !document.hidden && rafId === 0) {
        lastTime = performance.now();
        setMetrics((prev) => (prev.idlePaused ? { ...prev, idlePaused: false } : prev));
        rafId = requestAnimationFrame(tick);
      }
    };
    wakeRendererRef.current = wakeRenderer;

    const onResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      renderer.setSize(w, h, false);
      rig.updateViewportSize(w, h, drawerOpenRef.current);
      wakeRenderer();
    };

    window.addEventListener("pointermove", onWindowPointerMove, { passive: true });
    canvas.addEventListener("pointerdown", onPointerDown, { passive: true });
    canvas.addEventListener("pointermove", onPointerMove, { passive: true });
    canvas.addEventListener("pointerup", onPointerUp, { passive: true });
    canvas.addEventListener("pointerleave", onPointerLeave, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });

    const onVisibilityChange = () => {
      if (document.hidden && rafId !== 0) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (!document.hidden && rafId === 0 && !cancelled) {
        wakeRenderer();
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

      // Throttle GPU completely once an opened archival overlay has settled idle
      if (stageRef.current === "opened") {
        if (!rig.isSettled()) {
          openedSettledSince = now;
        } else if (now - openedSettledSince > 1500) {
          rafId = 0;
          setMetrics((prev) => (prev.idlePaused ? prev : { ...prev, idlePaused: true }));
          return;
        }
      } else {
        openedSettledSince = now;
      }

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
          idlePaused: false,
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
      wakeRendererRef.current = null;
      if (rafId !== 0) cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onWindowPointerMove);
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
  }, [webglSupported, syncRigConfig, enterChamber, openActiveChamber, setActivePhotoIndex]);

  const value = useMemo<ThreeStageContextValue>(
    () => ({
      metrics,
      reducedMotion,
      motionEnabled,
      setMotionEnabled,
      explodeProgress,
      setExplodeProgress,
      exploded: explodeProgress > 0.35,
      setExploded,
      stage,
      activeChamber,
      setActiveChamber,
      enterChamber,
      openActiveChamber,
      closeOpenedOverlay,
      exitToOverview,
      activePhotoIndex,
      setActivePhotoIndex,
      isTimeLocked,
      lockNotice,
      dismissLockNotice,
      stageContent,
      setStageContent,
      lightingRig,
      setLightingRig,
      cycleLightingRig,
      autoOrbit,
      setAutoOrbit,
      resetView,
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
      explodeProgress,
      setExplodeProgress,
      setExploded,
      stage,
      activeChamber,
      setActiveChamber,
      enterChamber,
      openActiveChamber,
      closeOpenedOverlay,
      exitToOverview,
      activePhotoIndex,
      setActivePhotoIndex,
      isTimeLocked,
      lockNotice,
      dismissLockNotice,
      stageContent,
      setStageContent,
      lightingRig,
      setLightingRig,
      cycleLightingRig,
      autoOrbit,
      setAutoOrbit,
      resetView,
      setCapsuleCustomization,
      setLiveBindings,
      triggerSealSequence,
      setDrawerOpen,
    ],
  );

  return (
    <ThreeStageContext.Provider value={value}>
      <StudioAtmosphere lightingRig={lightingRig} />
      {webglSupported && (
        <canvas
          ref={canvasRef}
          aria-label="Interactive 3D 2027 Capsule"
          className="stage-webgl-canvas"
          onDoubleClick={() => {
            if (stageRef.current === "overview") resetView();
          }}
          style={{
            position: "fixed",
            inset: 0,
            width: "100vw",
            height: "100dvh",
            display: "block",
            pointerEvents: stage === "opened" ? "none" : "auto",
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
