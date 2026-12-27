import type { StudioLightingRigKey } from "../three/studioEnvironment";

export function StudioAtmosphere({ lightingRig }: { lightingRig: StudioLightingRigKey }) {
  const centerHalo =
    lightingRig === "titanium"
      ? "rgba(218, 232, 255, 0.12)"
      : lightingRig === "tungsten"
        ? "rgba(235, 165, 110, 0.105)"
        : "rgba(164, 186, 220, 0.085)";

  const overheadSoftbox =
    lightingRig === "titanium"
      ? "rgba(240, 246, 255, 0.095)"
      : lightingRig === "tungsten"
        ? "rgba(255, 220, 185, 0.07)"
        : "rgba(212, 222, 238, 0.06)";

  const horizonBounce =
    lightingRig === "tungsten"
      ? "rgba(217, 93, 57, 0.065)"
      : lightingRig === "titanium"
        ? "rgba(214, 226, 245, 0.065)"
        : "rgba(195, 208, 228, 0.06)";

  return (
    <div className="studio-atmosphere" aria-hidden="true">
      {/* 1. Deep Midnight Slate-Obsidian Studio Cyclorama Sweep (#0B0E14 -> #050609) */}
      <div
        className="studio-atmosphere-cyclorama"
        style={{
          background:
            "radial-gradient(88% 72% at 50% 38%, #0B0E14 0%, #080A0F 56%, #050609 100%)",
        }}
      />

      {/* 2. Architectural Overhead Softbox Halo & Luminous Horizon Bounce for Liquid Glass Refraction */}
      <div
        className="studio-atmosphere-glow"
        style={{
          background: [
            `radial-gradient(56% 48% at 50% 42%, ${centerHalo} 0%, rgba(11, 14, 20, 0) 72%)`,
            `radial-gradient(68% 24% at 50% 0%, ${overheadSoftbox} 0%, rgba(11, 14, 20, 0) 100%)`,
            `radial-gradient(62% 24% at 50% 88%, ${horizonBounce} 0%, rgba(5, 6, 9, 0) 100%)`,
          ].join(", "),
        }}
      />

      {/* 3. Ultra-thin Horological Rings & Parallax Degree-Tick Ring */}
      <svg
        className="studio-atmosphere-svg"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
      >
        <g stroke="#F1EFEA" fill="none" strokeWidth="1">
          <circle cx="720" cy="445" r="240" opacity="0.055" />
          <circle cx="720" cy="445" r="360" opacity="0.048" />
          <circle cx="720" cy="445" r="510" opacity="0.042" />

          {/* Crosshair datum lines feeding subtle refraction behind capsule & bottom dock */}
          <line x1="720" y1="0" x2="720" y2="900" opacity="0.038" />
          <line x1="0" y1="445" x2="1440" y2="445" opacity="0.034" />
          <line x1="360" y1="818" x2="1080" y2="818" opacity="0.052" />

          {/* Outer degree-tick ring synced smoothly (+-2 deg) with pointer & capsule orbit */}
          <g className="studio-outer-ring-rot">
            <circle cx="720" cy="445" r="690" strokeDasharray="3 11" opacity="0.048" />
            {Array.from({ length: 36 }, (_, idx) => {
              const rad = (idx * 10 * Math.PI) / 180;
              const r1 = idx % 3 === 0 ? 350 : 355;
              const r2 = 366;
              return (
                <line
                  key={idx}
                  x1={(720 + Math.cos(rad) * r1).toFixed(1)}
                  y1={(445 + Math.sin(rad) * r1).toFixed(1)}
                  x2={(720 + Math.cos(rad) * r2).toFixed(1)}
                  y2={(445 + Math.sin(rad) * r2).toFixed(1)}
                  opacity={idx % 3 === 0 ? "0.065" : "0.038"}
                />
              );
            })}
          </g>

          {Array.from({ length: 14 }, (_, idx) => {
            const x = 440 + idx * 44;
            return (
              <line
                key={`dock-${idx}`}
                x1={x}
                y1="790"
                x2={x}
                y2="878"
                opacity={idx % 2 === 0 ? "0.045" : "0.025"}
              />
            );
          })}

          {Array.from({ length: 9 }, (_, idx) => {
            const x = 1040 + idx * 44;
            return (
              <line
                key={`top-${idx}`}
                x1={x}
                y1="20"
                x2={x}
                y2="92"
                opacity="0.045"
              />
            );
          })}
        </g>
      </svg>

      {/* 4. Ultra-subtle fine photographic film grain (1.8% opacity) eliminating 8-bit color banding */}
      <div className="studio-film-grain" />
    </div>
  );
}
