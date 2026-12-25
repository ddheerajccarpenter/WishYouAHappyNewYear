import type { StudioLightingRigKey } from "../three/studioEnvironment";

export function StudioAtmosphere({ lightingRig }: { lightingRig: StudioLightingRigKey }) {
  const glowTint =
    lightingRig === "titanium"
      ? "rgba(214, 228, 250, 0.11)"
      : lightingRig === "tungsten"
        ? "rgba(235, 160, 102, 0.095)"
        : "rgba(155, 178, 214, 0.075)";

  const topSheen =
    lightingRig === "titanium"
      ? "rgba(238, 244, 255, 0.09)"
      : lightingRig === "tungsten"
        ? "rgba(255, 220, 185, 0.065)"
        : "rgba(215, 224, 240, 0.055)";

  const rimBand =
    lightingRig === "tungsten"
      ? "rgba(217, 93, 57, 0.06)"
      : lightingRig === "titanium"
        ? "rgba(241, 239, 234, 0.055)"
        : "rgba(195, 208, 232, 0.045)";

  return (
    <div className="studio-atmosphere" aria-hidden="true">
      {/* Subtle architectural radial studio spotlight & top softbox sheen */}
      <div
        className="studio-atmosphere-glow"
        style={{
          background: [
            `radial-gradient(62% 54% at 50% 44%, ${glowTint} 0%, rgba(7, 8, 11, 0) 74%)`,
            `radial-gradient(75% 24% at 50% 0%, ${topSheen} 0%, rgba(7, 8, 11, 0) 100%)`,
            `radial-gradient(48% 20% at 50% 96%, ${rimBand} 0%, rgba(7, 8, 11, 0) 100%)`,
          ].join(", "),
        }}
      />

      {/* Ultra-thin inline SVG concentric horological rings & ticks for Liquid Glass refraction */}
      <svg
        className="studio-atmosphere-svg"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
      >
        <g stroke="#F1EFEA" fill="none" strokeWidth="1">
          <circle cx="720" cy="445" r="240" opacity="0.05" />
          <circle cx="720" cy="445" r="360" opacity="0.045" />
          <circle cx="720" cy="445" r="510" opacity="0.04" />
          <circle cx="720" cy="445" r="690" strokeDasharray="3 11" opacity="0.045" />

          {/* Crosshair datum lines feeding refraction across center & bottom dock */}
          <line x1="720" y1="0" x2="720" y2="900" opacity="0.04" />
          <line x1="0" y1="445" x2="1440" y2="445" opacity="0.035" />
          <line x1="360" y1="818" x2="1080" y2="818" opacity="0.055" />

          {/* Fine calibration ticks around outer observatory ring & top-right utility corner */}
          {Array.from({ length: 36 }, (_, idx) => {
            const rad = (idx * 10 * Math.PI) / 180;
            const r1 = idx % 3 === 0 ? 350 : 355;
            const r2 = 365;
            return (
              <line
                key={idx}
                x1={(720 + Math.cos(rad) * r1).toFixed(1)}
                y1={(445 + Math.sin(rad) * r1).toFixed(1)}
                x2={(720 + Math.cos(rad) * r2).toFixed(1)}
                y2={(445 + Math.sin(rad) * r2).toFixed(1)}
                opacity={idx % 3 === 0 ? "0.06" : "0.035"}
              />
            );
          })}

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
    </div>
  );
}
