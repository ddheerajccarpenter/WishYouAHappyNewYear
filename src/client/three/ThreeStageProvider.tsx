import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { DEFAULT_CUSTOMIZATION, type CapsuleCustomization } from "../../shared/customization";
import {
  getPreviewChamberContent,
  resolveOpenAttempt,
  type ChamberStageContent,
} from "../lib/chamberContent";
import {
  detectDeviceProfile,
  stepAdaptiveDpr,
  triggerMicroHaptic,
  type DeviceTier,
} from "../lib/deviceProfile";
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
  qualityTier: DeviceTier;
  webglSupported: boolean;
  idlePaused?: boolean;
  idleThrottled?: boolean;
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
  const lastExplodeDetentRef = useRef<boolean>(false);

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

  const [metrics, setMetrics] = useState<PerformanceMetrics>(() => {
    const initialProfile =
      typeof window !== "undefined" ? detectDeviceProfile() : null;
    return {
      fps: 60,
      avgFrameMs: 16.6,
      droppedFrames: 0,
      qualityTier: initialProfile?.tier ?? "balanced",
      webglSupported,
      idlePaused: false,
      idleThrottled: false,
    };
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
    triggerMicroHaptic(12);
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
      const crossedDetent = clamped >= 0.15;
      if (crossedDetent !== lastExplodeDetentRef.current) {
        lastExplodeDetentRef.current = crossedDetent;
        triggerMicroHaptic(8);
      }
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
      lastExplodeDetentRef.current = next;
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
      if (activeChamberRef.current !== chamber) {
        triggerMicroHaptic(8);
      }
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
    if (activeChamberRef.current !== null) {
      triggerMicroHaptic(6);
    }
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
    triggerMicroHaptic(8);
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
    triggerMicroHaptic(6);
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
    lastExplodeDetentRef.current = false;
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
    lastExplodeDetentRef.current = false;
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
    const profile = detectDeviceProfile({
      gpuRenderer: gpuName,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
    });

    let currentDpr = profile.maxDpr;
    renderer.setPixelRatio(currentDpr);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = false;
    renderer.setClearColor(0x000000, 0);
    renderer.setClearAlpha(0);

    setMetrics((prev) => ({
      ...prev,
      qualityTier: profile.tier,
      webglSupported: true,
    }));

    const envTarget = createStudioSoftboxPMREM(renderer);

    const rig = new PrecisionCapsuleRig(canvas, profile);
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
    let lastHoverRaycastMs = 0;
    let lastTouchTap = { time: 0, x: 0, y: 0 };

    let cancelled = false;
    let contextLost = false;
    let rafId = 0;
    let resizeRaf = 0;
    let lastTime = performance.now();
    let lastRenderMs = lastTime;
    let lastActivityMs = lastTime;
    let openedSettledSince = lastTime;
    let frameSamples = 0;
    let frameTimeAccum = 0;
    let workTimeAccum = 0;
    let droppedFrames = 0;
    let statsTimer = lastTime;
    let lastRingDeg = 0;
    let wasIdleThrottled = false;

    const wakeRenderer = () => {
      const now = performance.now();
      lastActivityMs = now;
      openedSettledSince = now;
      statsTimer = now;
      frameSamples = 0;
      frameTimeAccum = 0;
      workTimeAccum = 0;
      if (!cancelled && !contextLost && !document.hidden && rafId === 0) {
        lastTime = now;
        lastRenderMs = now;
        setMetrics((prev) =>
          prev.idlePaused || prev.idleThrottled
            ? { ...prev, idlePaused: false, idleThrottled: false }
            : prev,
        );
        rafId = requestAnimationFrame(tick);
      }
    };
    wakeRendererRef.current = wakeRenderer;

    const onWindowPointerMove = (e: PointerEvent) => {
      lastActivityMs = performance.now();
      if (stageRef.current === "opened") return;
      const nx = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
      const ny = (e.clientY / Math.max(window.innerHeight, 1)) * 2 - 1;
      rig.setPointerParallax(nx, ny);
      wakeRenderer();
    };

    const onPointerDown = (e: PointerEvent) => {
      lastActivityMs = performance.now();
      if (stageRef.current === "opened") return;
      isPointerDown = true;
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
      canvas.style.cursor = "grabbing";
      wakeRenderer();
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      lastActivityMs = now;
      if (isPointerDown || stageRef.current === "opened") return;
      if (now - lastHoverRaycastMs < 32) return;
      lastHoverRaycastMs = now;
      const hitResult = rig.raycastCapsule(e.clientX, e.clientY);
      rig.setHoveredChamber(hitResult.chamber);
      canvas.style.cursor = hitResult.hit ? "pointer" : "grab";
    };

    const onPointerUp = (e: PointerEvent) => {
      const now = performance.now();
      lastActivityMs = now;
      const dist = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
      isPointerDown = false;
      if (stageRef.current === "opened") {
        canvas.style.cursor = "default";
        return;
      }
      if (dist < 8) {
        const hitResult = rig.raycastCapsule(e.clientX, e.clientY, true);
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
        } else if (e.pointerType === "touch" && stageRef.current === "overview") {
          const dtTap = now - lastTouchTap.time;
          const distTap = Math.hypot(e.clientX - lastTouchTap.x, e.clientY - lastTouchTap.y);
          if (dtTap > 40 && dtTap < 310 && distTap < 28) {
            resetView();
            lastTouchTap = { time: 0, x: 0, y: 0 };
          } else {
            lastTouchTap = { time: now, x: e.clientX, y: e.clientY };
          }
        }
      }
      const { hit, chamber } = rig.raycastCapsule(e.clientX, e.clientY, true);
      rig.setHoveredChamber(chamber);
      canvas.style.cursor = hit ? "pointer" : "grab";
      wakeRenderer();
    };

    const onPointerLeave = () => {
      isPointerDown = false;
      rig.setHoveredChamber(null);
      canvas.style.cursor = stageRef.current === "opened" ? "default" : "grab";
    };

    const onCanvasWheel = () => {
      lastActivityMs = performance.now();
      wakeRenderer();
    };

    const applyResize = () => {
      resizeRaf = 0;
      const w = window.innerWidth;
      const h = window.innerHeight;
      renderer.setSize(w, h, false);
      rig.updateViewportSize(w, h, drawerOpenRef.current);
      wakeRenderer();
    };

    const scheduleResize = () => {
      lastActivityMs = performance.now();
      if (resizeRaf !== 0) return;
      resizeRaf = requestAnimationFrame(applyResize);
    };

    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => scheduleResize())
        : null;
    resizeObserver?.observe(document.documentElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      if (rafId !== 0) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      setMetrics((prev) => ({ ...prev, idlePaused: true }));
    };

    const onContextRestored = () => {
      contextLost = false;
      wakeRenderer();
    };

    window.addEventListener("pointermove", onWindowPointerMove, { passive: true });
    canvas.addEventListener("pointerdown", onPointerDown, { passive: true });
    canvas.addEventListener("pointermove", onPointerMove, { passive: true });
    canvas.addEventListener("pointerup", onPointerUp, { passive: true });
    canvas.addEventListener("pointerleave", onPointerLeave, { passive: true });
    canvas.addEventListener("wheel", onCanvasWheel, { passive: true });
    canvas.addEventListener("webglcontextlost", onContextLost);
    canvas.addEventListener("webglcontextrestored", onContextRestored);
    window.addEventListener("resize", scheduleResize, { passive: true });
    window.addEventListener("orientationchange", scheduleResize, { passive: true });

    const onVisibilityChange = () => {
      if (document.hidden && rafId !== 0) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (!document.hidden && rafId === 0 && !cancelled && !contextLost) {
        wakeRenderer();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    const tick = (now: number) => {
      if (cancelled || contextLost || document.hidden) {
        rafId = 0;
        return;
      }

      // Hard pause completely once an opened archival overlay has settled
      if (stageRef.current === "opened") {
        if (!rig.isSettled()) {
          openedSettledSince = now;
        } else if (now - openedSettledSince > 1200) {
          rafId = 0;
          setMetrics((prev) => (prev.idlePaused ? prev : { ...prev, idlePaused: true }));
          return;
        }
      } else {
        openedSettledSince = now;
      }

      // Smart GPU Idle Governor: after 2.5s inactivity while settled, throttle WebGL cadence to 30fps
      const isIdle =
        now - lastActivityMs > 2500 &&
        !isPointerDown &&
        rig.isSettled() &&
        stageRef.current !== "opened";

      if (isIdle && now - lastRenderMs < 32.5) {
        lastTime = now;
        rafId = requestAnimationFrame(tick);
        return;
      }

      const rawDt = (now - lastRenderMs) / 1000;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
      lastRenderMs = now;
      lastTime = now;

      const frameStart = performance.now();
      rig.update(dt, effectiveMotionRef.current);
      renderer.render(rig.scene, rig.camera);
      const workMs = performance.now() - frameStart;

      // Sync subtle outer horological ring parallax (only when delta > 0.03deg to avoid repaints)
      const ringDeg = rig.getStudioRingAngleDeg();
      if (Math.abs(ringDeg - lastRingDeg) > 0.03) {
        lastRingDeg = ringDeg;
        document.documentElement.style.setProperty("--studio-ring-deg", `${ringDeg.toFixed(2)}deg`);
      }

      if (isIdle !== wasIdleThrottled) {
        wasIdleThrottled = isIdle;
        setMetrics((prev) => ({ ...prev, idleThrottled: isIdle }));
      }

      if (!isIdle) {
        frameSamples += 1;
        frameTimeAccum += rawDt * 1000;
        workTimeAccum += workMs;
        if (rawDt * 1000 > 24) {
          droppedFrames += 1;
        }

        if (now - statsTimer >= 1500 && frameSamples > 0) {
          const avgFrameMs = frameTimeAccum / frameSamples;
          const avgWorkMs = workTimeAccum / frameSamples;
          const fps = Math.min(120, Math.round(1000 / Math.max(avgFrameMs, 1)));

          const { nextDpr, steppedDown } = stepAdaptiveDpr(
            currentDpr,
            profile.maxDpr,
            fps,
            avgWorkMs,
          );
          if (steppedDown) {
            currentDpr = nextDpr;
            renderer.setPixelRatio(currentDpr);
          }

          setMetrics({
            fps,
            avgFrameMs: Number(avgFrameMs.toFixed(1)),
            droppedFrames,
            qualityTier: currentDpr < 1.2 ? "efficient" : profile.tier,
            webglSupported: true,
            idlePaused: false,
            idleThrottled: false,
          });

          frameSamples = 0;
          frameTimeAccum = 0;
          workTimeAccum = 0;
          statsTimer = now;
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      wakeRendererRef.current = null;
      if (rafId !== 0) cancelAnimationFrame(rafId);
      if (resizeRaf !== 0) cancelAnimationFrame(resizeRaf);
      resizeObserver?.disconnect();
      window.removeEventListener("pointermove", onWindowPointerMove);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointerleave", onPointerLeave);
      canvas.removeEventListener("wheel", onCanvasWheel);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);
      window.removeEventListener("resize", scheduleResize);
      window.removeEventListener("orientationchange", scheduleResize);
      document.removeEventListener("visibilitychange", onVisibilityChange);

      rig.dispose();
      rigRef.current = null;
      envTarget.dispose();
      renderer.dispose();
    };
  }, [webglSupported, syncRigConfig, enterChamber, openActiveChamber, setActivePhotoIndex, resetView]);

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
            touchAction: "none",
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
