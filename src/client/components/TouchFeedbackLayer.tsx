import { useEffect, useRef } from "react";
import { useThreeStage } from "../three/ThreeStageProvider";

export function TouchFeedbackLayer() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { reducedMotion } = useThreeStage();

  useEffect(() => {
    if (reducedMotion) return;

    const handlePointerDown = (e: PointerEvent) => {
      // Touch & pen feedback; desktop mouse gets the Chain Spear 3D cursor response
      if (e.pointerType !== "touch") return;
      const container = containerRef.current;
      if (!container) return;

      const burst = document.createElement("div");
      burst.className = "touch-gold-ripple";
      burst.style.left = `${e.clientX}px`;
      burst.style.top = `${e.clientY}px`;

      for (let i = 0; i < 6; i += 1) {
        const spark = document.createElement("span");
        spark.className = "touch-gold-spark";
        spark.style.setProperty("--angle", `${i * 60}deg`);
        burst.appendChild(spark);
      }

      container.appendChild(burst);
      window.setTimeout(() => {
        burst.remove();
      }, 480);
    };

    window.addEventListener("pointerdown", handlePointerDown, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [reducedMotion]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="touch-feedback-layer"
    />
  );
}
