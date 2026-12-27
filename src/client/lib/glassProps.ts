import type { CSSProperties } from "react";

export const PRIMARY_VERMILION_GLASS = {
  material: "clear" as const,
  surface: "liquid" as const,
  tint: 0.44,
  style: { "--glass-tint": "#D95D39" } as CSSProperties,
  className:
    "no-underline border border-[#D95D39]/55 bg-[#D95D39]/45 text-[#F1EFEA]",
};

export const SECONDARY_SMOKED_GLASS = {
  material: "tinted" as const,
  surface: "hybrid" as const,
  className:
    "no-underline border border-white/[0.14] bg-[#161922]/85 text-[#F1EFEA]",
};

export const DANGER_SMOKED_GLASS = {
  material: "tinted" as const,
  surface: "hybrid" as const,
  className:
    "no-underline border border-[#C66868]/45 bg-[#2A161A]/85 text-[#F2B8B5]",
};

export const ICON_CIRCLE_SMOKED_GLASS = {
  material: "tinted" as const,
  surface: "hybrid" as const,
  className:
    "aspect-square !px-0 no-underline border border-white/[0.16] bg-[#161922]/85 text-[#F1EFEA]",
};
