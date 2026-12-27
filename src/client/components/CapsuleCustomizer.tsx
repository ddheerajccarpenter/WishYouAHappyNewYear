import { useState } from "react";
import { RangeSlider } from "@/components/liquid-glass/controls/RangeSlider";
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
  const activeIdx = TABS.findIndex((t) => t.id === activeTab);

  return (
    <div className="customizer-panel">
      <div
        className="customizer-stepper"
        role="tablist"
        aria-label="Hardware customization"
        style={{ ["--active-subtab" as string]: activeIdx }}
      >
        <span className="customizer-stepper-pill" aria-hidden="true" />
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
              {active && <span className="drawer-stepper-dot" aria-hidden="true" />}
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
                <span className="active-card-dot" aria-hidden="true" />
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
                  <span className="active-card-dot" aria-hidden="true" />
                  <strong>{CUSTOMIZATION_LABELS.lighting[light]}</strong>
                </button>
              ))}
            </div>
            <div className="archival-field">
              <div className="label-split">
                <span>Studio exposure</span>
                <bdi dir="ltr" className="mono-num">
                  {value.environment.lightIntensity.toFixed(2)}
                </bdi>
              </div>
              <div className="px-1 pt-1">
                <RangeSlider
                  size="sm"
                  min={0.5}
                  max={1.6}
                  step={0.05}
                  label=""
                  showValue={false}
                  restFrost={0}
                  theme="dark"
                  color="#D95D39"
                  value={value.environment.lightIntensity}
                  onChange={(nextVal) =>
                    onChange({
                      ...value,
                      environment: {
                        ...value.environment,
                        lightIntensity: nextVal,
                      },
                    })
                  }
                />
              </div>
            </div>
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
                <span className="active-card-dot" aria-hidden="true" />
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
