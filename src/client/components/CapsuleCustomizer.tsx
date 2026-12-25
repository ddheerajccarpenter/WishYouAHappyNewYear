import { useState } from "react";
import {
  CUSTOMIZATION_LABELS,
  LIGHTING_OPTIONS,
  MATERIAL_OPTIONS,
  MEMORY_PRESENTATION_OPTIONS,
  type CapsuleCustomization,
} from "../../shared/customization";

type EditorTab = "material" | "lighting" | "memory";

const TABS: Array<{ id: EditorTab; label: string }> = [
  { id: "material", label: "Alloy" },
  { id: "lighting", label: "Lighting" },
  { id: "memory", label: "Prints" },
];

export function CapsuleCustomizer({
  value,
  onChange,
}: {
  value: CapsuleCustomization;
  onChange: (next: CapsuleCustomization) => void;
}) {
  const [activeTab, setActiveTab] = useState<EditorTab>("material");

  return (
    <div className="customizer-panel">
      <div className="customizer-tabs" role="tablist" aria-label="Hardware customization">
        {TABS.map((tab) => {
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
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <div className="customizer-body" role="tabpanel">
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
          <div className="archival-stack">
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
            <label className="archival-field">
              <span>Studio Exposure ({value.environment.lightIntensity.toFixed(2)})</span>
              <input
                type="range"
                min={0.5}
                max={1.6}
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
                <span>Unlocked gallery layout</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
