import { z } from "zod";

export const BASE_OPTIONS = ["time_capsule", "sculpture_2027", "celestial_orrery"] as const;
export const MATERIAL_OPTIONS = ["gold", "silver", "charcoal", "glass", "ceramic"] as const;
export const LIGHTING_OPTIONS = ["warm", "colorful", "ambient", "none"] as const;
export const DECORATION_OPTIONS = [
  "stars",
  "ribbons",
  "hanging_notes",
  "fireworks",
  "ornaments",
] as const;
export const POSTER_OPTIONS = ["happy_new_year", "year_2027", "custom_greeting"] as const;
export const MEMORY_PRESENTATION_OPTIONS = [
  "polaroid",
  "editorial",
  "floating_cards",
  "memory_wall",
] as const;
export const BACKDROP_OPTIONS = [
  "fire_in_the_sky",
  "midnight_observatory",
  "warm_atelier",
] as const;
export const PLATFORM_OPTIONS = [
  "obsidian_plinth",
  "brushed_brass",
  "ivory_marble",
  "none",
] as const;
export const PARTICLE_DENSITY_OPTIONS = ["off", "low", "balanced"] as const;

export const CustomizationSchema = z.object({
  base: z.enum(BASE_OPTIONS),
  material: z.enum(MATERIAL_OPTIONS),
  lighting: z.enum(LIGHTING_OPTIONS),
  decorations: z.array(z.enum(DECORATION_OPTIONS)).max(5),
  posters: z.array(z.enum(POSTER_OPTIONS)).max(3),
  customPosterText: z.string().trim().max(90),
  plaques: z.object({
    showRecipientName: z.boolean(),
    quote: z.string().trim().max(120),
    personalMessage: z.string().trim().max(180),
    yearInscription: z.string().trim().max(24),
  }),
  memoryPresentation: z.enum(MEMORY_PRESENTATION_OPTIONS),
  environment: z.object({
    backdrop: z.enum(BACKDROP_OPTIONS),
    lightIntensity: z.number().min(0).max(2),
    platform: z.enum(PLATFORM_OPTIONS),
    particleDensity: z.enum(PARTICLE_DENSITY_OPTIONS),
  }),
  effects: z.object({
    sparkles: z.boolean(),
    confetti: z.boolean(),
    celebrationLoop: z.boolean(),
    subtleIllumination: z.boolean(),
  }),
});

export type CapsuleCustomization = z.infer<typeof CustomizationSchema>;

export const DEFAULT_CUSTOMIZATION: CapsuleCustomization = {
  base: "time_capsule",
  material: "gold",
  lighting: "warm",
  decorations: ["stars", "ribbons"],
  posters: ["happy_new_year", "year_2027"],
  customPosterText: "Together into 2027",
  plaques: {
    showRecipientName: true,
    quote: "Keep the light of 2026 close.",
    personalMessage: "For every memory that carried us here.",
    yearInscription: "2026 -> 2027",
  },
  memoryPresentation: "editorial",
  environment: {
    backdrop: "fire_in_the_sky",
    lightIntensity: 1.15,
    platform: "obsidian_plinth",
    particleDensity: "balanced",
  },
  effects: {
    sparkles: true,
    confetti: false,
    celebrationLoop: true,
    subtleIllumination: true,
  },
};

export const CUSTOMIZATION_LABELS = {
  base: {
    time_capsule: "Time Capsule",
    sculpture_2027: "2027 Sculpture",
    celestial_orrery: "Celestial Orrery",
  },
  material: {
    gold: "Champagne Gold",
    silver: "Brushed Silver",
    charcoal: "Midnight Charcoal",
    glass: "Smoked Glass",
    ceramic: "Warm Ivory Ceramic",
  },
  lighting: {
    warm: "Warm Lantern",
    colorful: "Festival Prism",
    ambient: "Soft Ambient",
    none: "Unlit Studio",
  },
  decorations: {
    stars: "Brass Stars",
    ribbons: "Silk Ribbons",
    hanging_notes: "Hanging Notes",
    fireworks: "Firework Arcs",
    ornaments: "Celebration Finials",
  },
  posters: {
    happy_new_year: "Happy New Year",
    year_2027: "2027 Monolith",
    custom_greeting: "Custom Greeting",
  },
  memoryPresentation: {
    polaroid: "Polaroid Frames",
    editorial: "Editorial Gallery",
    floating_cards: "Floating Photo Cards",
    memory_wall: "Memory Wall",
  },
  environment: {
    backdrop: {
      fire_in_the_sky: "Fire in the Sky",
      midnight_observatory: "Midnight Observatory",
      warm_atelier: "Warm Ivory Atelier",
    },
    platform: {
      obsidian_plinth: "Obsidian Plinth",
      brushed_brass: "Brushed Brass Pedestal",
      ivory_marble: "Ivory Marble Slab",
      none: "Floating Stage",
    },
    particleDensity: {
      off: "Off",
      low: "Restrained",
      balanced: "Balanced",
    },
  },
} as const;
