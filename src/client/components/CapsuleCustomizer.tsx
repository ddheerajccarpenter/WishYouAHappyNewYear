import { useState } from "react";
import {
  BACKDROP_OPTIONS,
  BASE_OPTIONS,
  CUSTOMIZATION_LABELS,
  DECORATION_OPTIONS,
  LIGHTING_OPTIONS,
  MATERIAL_OPTIONS,
  MEMORY_PRESENTATION_OPTIONS,
  PARTICLE_DENSITY_OPTIONS,
  PLATFORM_OPTIONS,
  POSTER_OPTIONS,
  type CapsuleCustomization,
} from "../../shared/customization";
import { Box, Layers, Sun, Sparkles, Frame, Type, Compass, Wand2, Image } from "lucide-react";

type EditorTab =
  | "base"
  | "material"
  | "lighting"
  | "decorations"
  | "posters"
  | "plaques"
  | "memory"
  | "environment"
  | "effects";

const TABS: Array<{ id: EditorTab; label: string; icon: typeof Box }> = [
  { id: "base", label: "Base", icon: Box },
  { id: "material", label: "Material", icon: Layers },
  { id: "lighting", label: "Lighting", icon: Sun },
  { id: "decorations", label: "Decorations", icon: Sparkles },
  { id: "posters", label: "Posters", icon: Image },
  { id: "plaques", label: "Plaques", icon: Type },
  { id: "memory", label: "Gallery", icon: Frame },
  { id: "environment", label: "Stage", icon: Compass },
  { id: "effects", label: "Effects", icon: Wand2 },
];

export function CapsuleCustomizer({
  value,
  onChange,
}: {
  value: CapsuleCustomization;
  onChange: (next: CapsuleCustomization) => void;
}) {
  const [activeTab, setActiveTab] = useState<EditorTab>("base");

  const toggleDecoration = (deco: (typeof DECORATION_OPTIONS)[number]) => {
    const exists = value.decorations.includes(deco);
    onChange({
      ...value,
      decorations: exists
        ? value.decorations.filter((d) => d !== deco)
        : [...value.decorations, deco],
    });
  };

  const togglePoster = (poster: (typeof POSTER_OPTIONS)[number]) => {
    const exists = value.posters.includes(poster);
    onChange({
      ...value,
      posters: exists
        ? value.posters.filter((p) => p !== poster)
        : [...value.posters, poster],
    });
  };

  return (
    <div className="customizer-panel">
      <div className="customizer-tabs" role="tablist" aria-label="Capsule customization categories">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              className={`customizer-tab ${active ? "is-active" : ""}`}
              onClick={() => setActiveTab(tab.id)}
            >
              <Icon size={14} strokeWidth={1.75} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <div className="customizer-body" role="tabpanel">
        {activeTab === "base" && (
          <div className="option-grid">
            {BASE_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                className={`option-card ${value.base === option ? "is-selected" : ""}`}
                onClick={() => onChange({ ...value, base: option })}
              >
                <strong>{CUSTOMIZATION_LABELS.base[option]}</strong>
                <span>
                  {option === "time_capsule"
                    ? "Sealed brass & glass vault with hinged crown"
                    : option === "sculpture_2027"
                      ? "Architectural New Year 2027 monolith"
                      : "Astronomical armillary centerpiece"}
                </span>
              </button>
            ))}
          </div>
        )}

        {activeTab === "material" && (
          <div className="option-grid">
            {MATERIAL_OPTIONS.map((mat) => (
              <button
                key={mat}
                type="button"
                className={`option-card ${value.material === mat ? "is-selected" : ""}`}
                onClick={() => onChange({ ...value, material: mat })}
              >
                <span className={`swatch swatch--${mat}`} aria-hidden="true" />
                <strong>{CUSTOMIZATION_LABELS.material[mat]}</strong>
              </button>
            ))}
          </div>
        )}

        {activeTab === "lighting" && (
          <div className="option-grid">
            {LIGHTING_OPTIONS.map((light) => (
              <button
                key={light}
                type="button"
                className={`option-card ${value.lighting === light ? "is-selected" : ""}`}
                onClick={() => onChange({ ...value, lighting: light })}
              >
                <strong>{CUSTOMIZATION_LABELS.lighting[light]}</strong>
              </button>
            ))}
          </div>
        )}

        {activeTab === "decorations" && (
          <div className="option-grid">
            {DECORATION_OPTIONS.map((deco) => {
              const selected = value.decorations.includes(deco);
              return (
                <button
                  key={deco}
                  type="button"
                  aria-pressed={selected}
                  className={`option-card ${selected ? "is-selected" : ""}`}
                  onClick={() => toggleDecoration(deco)}
                >
                  <strong>{CUSTOMIZATION_LABELS.decorations[deco]}</strong>
                  <span>{selected ? "Mounted on stage" : "Optional accent"}</span>
                </button>
              );
            })}
          </div>
        )}

        {activeTab === "posters" && (
          <div className="field-stack">
            <div className="option-grid">
              {POSTER_OPTIONS.map((poster) => {
                const selected = value.posters.includes(poster);
                return (
                  <button
                    key={poster}
                    type="button"
                    aria-pressed={selected}
                    className={`option-card ${selected ? "is-selected" : ""}`}
                    onClick={() => togglePoster(poster)}
                  >
                    <strong>{CUSTOMIZATION_LABELS.posters[poster]}</strong>
                  </button>
                );
              })}
            </div>
            {value.posters.includes("custom_greeting") && (
              <label className="field-label">
                <span>Custom Poster Line</span>
                <input
                  type="text"
                  maxLength={90}
                  value={value.customPosterText}
                  onChange={(e) => onChange({ ...value, customPosterText: e.target.value })}
                  placeholder="Together into 2027"
                />
              </label>
            )}
          </div>
        )}

        {activeTab === "plaques" && (
          <div className="field-stack">
            <label className="toggle-row">
              <input
                type="checkbox"
                checked={value.plaques.showRecipientName}
                onChange={(e) =>
                  onChange({
                    ...value,
                    plaques: { ...value.plaques, showRecipientName: e.target.checked },
                  })
                }
              />
              <span>Engrave recipient display name on front plaque</span>
            </label>
            <label className="field-label">
              <span>Year Inscription</span>
              <input
                type="text"
                maxLength={24}
                value={value.plaques.yearInscription}
                onChange={(e) =>
                  onChange({
                    ...value,
                    plaques: { ...value.plaques, yearInscription: e.target.value },
                  })
                }
                placeholder="2026 -> 2027"
              />
            </label>
            <label className="field-label">
              <span>Short Plaque Quote</span>
              <input
                type="text"
                maxLength={120}
                value={value.plaques.quote}
                onChange={(e) =>
                  onChange({
                    ...value,
                    plaques: { ...value.plaques, quote: e.target.value },
                  })
                }
                placeholder="Keep the light of 2026 close."
              />
            </label>
            <label className="field-label">
              <span>Personal Plaque Note</span>
              <input
                type="text"
                maxLength={180}
                value={value.plaques.personalMessage}
                onChange={(e) =>
                  onChange({
                    ...value,
                    plaques: { ...value.plaques, personalMessage: e.target.value },
                  })
                }
                placeholder="For every memory that carried us here."
              />
            </label>
          </div>
        )}

        {activeTab === "memory" && (
          <div className="option-grid">
            {MEMORY_PRESENTATION_OPTIONS.map((mode) => (
              <button
                key={mode}
                type="button"
                className={`option-card ${value.memoryPresentation === mode ? "is-selected" : ""}`}
                onClick={() => onChange({ ...value, memoryPresentation: mode })}
              >
                <strong>{CUSTOMIZATION_LABELS.memoryPresentation[mode]}</strong>
                <span>Unlocked scrapbook display layout</span>
              </button>
            ))}
          </div>
        )}

        {activeTab === "environment" && (
          <div className="field-stack">
            <div>
              <span className="group-caption">Backdrop Atmosphere</span>
              <div className="option-grid">
                {BACKDROP_OPTIONS.map((bg) => (
                  <button
                    key={bg}
                    type="button"
                    className={`option-card ${value.environment.backdrop === bg ? "is-selected" : ""}`}
                    onClick={() =>
                      onChange({
                        ...value,
                        environment: { ...value.environment, backdrop: bg },
                      })
                    }
                  >
                    <strong>{CUSTOMIZATION_LABELS.environment.backdrop[bg]}</strong>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="group-caption">Display Platform</span>
              <div className="option-grid">
                {PLATFORM_OPTIONS.map((platform) => (
                  <button
                    key={platform}
                    type="button"
                    className={`option-card ${value.environment.platform === platform ? "is-selected" : ""}`}
                    onClick={() =>
                      onChange({
                        ...value,
                        environment: { ...value.environment, platform },
                      })
                    }
                  >
                    <strong>{CUSTOMIZATION_LABELS.environment.platform[platform]}</strong>
                  </button>
                ))}
              </div>
            </div>

            <label className="field-label">
              <span>Lighting Intensity ({value.environment.lightIntensity.toFixed(2)})</span>
              <input
                type="range"
                min={0.2}
                max={2}
                step={0.05}
                value={value.environment.lightIntensity}
                onChange={(e) =>
                  onChange({
                    ...value,
                    environment: {
                      ...value.environment,
                      lightIntensity: Number(e.target.value),
                    },
                  })
                }
              />
            </label>

            <div>
              <span className="group-caption">Particle Density</span>
              <div className="segmented-row">
                {PARTICLE_DENSITY_OPTIONS.map((density) => (
                  <button
                    key={density}
                    type="button"
                    className={`segmented-btn ${
                      value.environment.particleDensity === density ? "is-selected" : ""
                    }`}
                    onClick={() =>
                      onChange({
                        ...value,
                        environment: { ...value.environment, particleDensity: density },
                      })
                    }
                  >
                    {CUSTOMIZATION_LABELS.environment.particleDensity[density]}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === "effects" && (
          <div className="field-stack">
            {(
              [
                ["sparkles", "Gold starlight sparkles"],
                ["confetti", "Subtle New Year foil confetti"],
                ["celebrationLoop", "Continuous gentle orbital rotation"],
                ["subtleIllumination", "Inner core warm illumination"],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="toggle-row">
                <input
                  type="checkbox"
                  checked={value.effects[key]}
                  onChange={(e) =>
                    onChange({
                      ...value,
                      effects: { ...value.effects, [key]: e.target.checked },
                    })
                  }
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
