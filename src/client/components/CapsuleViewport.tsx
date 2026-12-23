import { useEffect, useId, useRef, useState } from "react";
import type { CapsuleCustomization } from "../../shared/customization";
import { useThreeStage } from "../three/ThreeStageProvider";

interface CapsuleViewportProps {
  customization: CapsuleCustomization;
  recipientName: string;
  mode?: "capsule" | "wish_jar";
  revealProgress?: number;
  className?: string;
  ariaLabel?: string;
}

export function CapsuleViewport({
  customization,
  recipientName,
  mode = "capsule",
  revealProgress = 0,
  className = "",
  ariaLabel = "Interactive 3D New Year Time Capsule",
}: CapsuleViewportProps) {
  const viewportId = useId();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [hovered, setHovered] = useState(false);

  const {
    metrics,
    stageEnabled,
    registerViewport,
    updateViewport,
    nudgeViewportDrag,
    unregisterViewport,
  } = useThreeStage();

  const render3D = metrics.webglSupported && stageEnabled;

  useEffect(() => {
    const el = hostRef.current;
    if (!el || !render3D) return;
    registerViewport(viewportId, el, {
      mode,
      customization,
      recipientName,
      revealProgress,
      interactiveHover: hovered,
    });
    return () => {
      unregisterViewport(viewportId);
    };
  }, [viewportId, render3D, registerViewport, unregisterViewport]);

  useEffect(() => {
    if (!render3D) return;
    updateViewport(viewportId, {
      mode,
      customization,
      recipientName,
      revealProgress,
      interactiveHover: hovered,
    });
  }, [viewportId, render3D, mode, customization, recipientName, revealProgress, hovered, updateViewport]);

  return (
    <div
      ref={hostRef}
      role="img"
      aria-label={ariaLabel}
      data-capsule-hover="true"
      className={`capsule-viewport ${className}`}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => {
        setHovered(false);
        draggingRef.current = false;
      }}
      onPointerDown={(e) => {
        if (!render3D) return;
        draggingRef.current = true;
        lastPointRef.current = { x: e.clientX, y: e.clientY };
        e.currentTarget.setPointerCapture?.(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!draggingRef.current || !render3D) return;
        const dx = e.clientX - lastPointRef.current.x;
        const dy = e.clientY - lastPointRef.current.y;
        lastPointRef.current = { x: e.clientX, y: e.clientY };
        nudgeViewportDrag(viewportId, dx, dy);
      }}
      onPointerUp={(e) => {
        draggingRef.current = false;
        e.currentTarget.releasePointerCapture?.(e.pointerId);
      }}
      onPointerCancel={() => {
        draggingRef.current = false;
      }}
    >
      {!render3D && (
        <div className="capsule-static-fallback">
          <div className="capsule-static-crest">
            <svg width="64" height="64" viewBox="0 0 64 64" fill="none" aria-hidden="true">
              <circle cx="32" cy="32" r="26" stroke="#C8A25A" strokeOpacity="0.45" strokeWidth="1.2" />
              <rect x="22" y="16" width="20" height="32" rx="10" stroke="#DFBF7D" strokeWidth="1.6" />
              <line x1="20" y1="32" x2="44" y2="32" stroke="#B8BDC7" strokeWidth="1.2" />
              <circle cx="32" cy="32" r="4" fill="#DFBF7D" />
            </svg>
            <span className="capsule-static-year">
              {customization.plaques.yearInscription || "2026 -> 2027"}
            </span>
            <strong>{recipientName || "Time Capsule"}</strong>
            <span>{customization.plaques.quote}</span>
          </div>
        </div>
      )}
    </div>
  );
}
