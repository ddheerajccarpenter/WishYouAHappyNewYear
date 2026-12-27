import React, { useEffect, useMemo, useState } from "react";
import { KeyRound, Link2 } from "lucide-react";
import { GlassButton } from "@/components/liquid-glass/glass-button";
import {
  GlassDialog,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
} from "@/components/liquid-glass/glass-dialog";
import { GlassSurfaceProvider } from "@/components/liquid-glass/glass-surface";
import { GlassTabs } from "@/components/liquid-glass/glass-tabs";
import { PRIMARY_VERMILION_GLASS, SECONDARY_SMOKED_GLASS } from "../lib/glassProps";
import { readRecentCapsules } from "../lib/recentCapsules";

export function CapsuleAccessDialog({
  isOpen,
  initialTab = "open",
  intentChamber,
  onOpenChange,
  onOpenInvitation,
  onOpenOwnerKey,
}: {
  isOpen: boolean;
  initialTab?: "open" | "recover";
  intentChamber?: 1 | 2 | 3 | null;
  onOpenChange: (open: boolean) => void;
  onOpenInvitation: (token: string, openTab?: "memory" | "mystery" | "wish") => void;
  onOpenOwnerKey: (code: string) => void;
}) {
  const [activeTab, setActiveTab] = useState<"open" | "recover">(initialTab);
  const [openInput, setOpenInput] = useState("");
  const [recoverCode, setRecoverCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setError(null);
    }
  }, [isOpen, initialTab]);

  const recentCapsules = useMemo(() => (isOpen ? readRecentCapsules() : []), [isOpen]);

  const intentTab =
    intentChamber === 1
      ? "memory"
      : intentChamber === 2
        ? "mystery"
        : intentChamber === 3
          ? "wish"
          : undefined;

  const handleOpenSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = openInput.trim();
    if (!trimmed) {
      setError("Enter an invitation link, token, or NY27 owner key.");
      return;
    }

    if (/^NY27-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/i.test(trimmed)) {
      const normalized = trimmed.toUpperCase();
      setOpenInput("");
      onOpenChange(false);
      onOpenOwnerKey(normalized);
      return;
    }

    const urlMatch = trimmed.match(/\/c\/([^/?#]+)/i);
    const token = urlMatch ? urlMatch[1] : trimmed.replace(/[^a-zA-Z0-9_-]/g, "");
    if (!token || token.length < 6) {
      setError("Enter a valid invitation token (/c/...) or NY27-XXXX-XXXX-XXXX key.");
      return;
    }

    setOpenInput("");
    onOpenChange(false);
    onOpenInvitation(token, intentTab);
  };

  const handleRecoverSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const normalized = recoverCode.trim().toUpperCase();
    if (!/^NY27-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(normalized)) {
      setError("Enter a complete key formatted as NY27-XXXX-XXXX-XXXX.");
      return;
    }
    setRecoverCode("");
    onOpenChange(false);
    onOpenOwnerKey(normalized);
  };

  return (
    <GlassSurfaceProvider surface="hybrid">
      <GlassDialog open={isOpen} onOpenChange={onOpenChange}>
        <GlassDialogContent
          dim={0.45}
          blur={16}
          tint={0.82}
          className="z-50 border border-[#F1EFEA]/15 !bg-[#0B0D12]/80 text-[#F1EFEA] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_24px_80px_rgba(0,0,0,0.68)]"
        >
          <GlassDialogTitle className="glass-dialog-serif-title">
            Capsule Access
          </GlassDialogTitle>
          <GlassDialogDescription className="text-[13.5px] leading-[1.45] !text-[#8A8983] !opacity-100">
            Open an invitation link or unlock owner controls with your recovery key.
          </GlassDialogDescription>

          <GlassTabs
            aria-label="Access mode"
            value={activeTab}
            onValueChange={(next) => {
              setActiveTab(next);
              setError(null);
            }}
            size="lg"
            surface="hybrid"
            className="w-full border border-white/[0.09] !bg-white/[0.04] [&>button]:flex-1"
            highlightClassName="border border-[#F1EFEA]/25 bg-white/[0.11] text-[#F1EFEA] shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]"
            options={[
              {
                value: "open",
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    {activeTab === "open" && <span className="drawer-stepper-dot" aria-hidden="true" />}
                    <span>Open Code</span>
                  </span>
                ),
                icon: <Link2 size={14} strokeWidth={1.6} />,
              },
              {
                value: "recover",
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    {activeTab === "recover" && <span className="drawer-stepper-dot" aria-hidden="true" />}
                    <span>Recover</span>
                  </span>
                ),
                icon: <KeyRound size={14} strokeWidth={1.6} />,
              },
            ]}
          />

          {activeTab === "open" ? (
            <form onSubmit={handleOpenSubmit} className="archival-stack">
              <label className="archival-field">
                <span>Invite link, token, or NY27 key</span>
                <input
                  type="text"
                  className="glass-input"
                  value={openInput}
                  onChange={(e) => setOpenInput(e.target.value)}
                  placeholder="https://.../c/... or NY27-XXXX-XXXX-XXXX"
                  autoFocus
                  spellCheck={false}
                />
              </label>

              {error && (
                <p className="form-error" role="alert">
                  {error}
                </p>
              )}

              <GlassDialogFooter>
                <GlassButton
                  size="lg"
                  {...SECONDARY_SMOKED_GLASS}
                  onClick={() => onOpenChange(false)}
                >
                  Cancel
                </GlassButton>
                <GlassButton
                  type="submit"
                  size="lg"
                  {...PRIMARY_VERMILION_GLASS}
                >
                  Open Capsule
                </GlassButton>
              </GlassDialogFooter>
            </form>
          ) : (
            <form onSubmit={handleRecoverSubmit} className="archival-stack">
              <label className="archival-field">
                <span>Owner Recovery Key</span>
                <input
                  type="text"
                  className="glass-input"
                  value={recoverCode}
                  onChange={(e) => setRecoverCode(e.target.value)}
                  placeholder="NY27-XXXX-XXXX-XXXX"
                  autoFocus
                  autoComplete="off"
                  spellCheck={false}
                />
              </label>

              {recentCapsules.length > 0 && (
                <div className="recent-capsules-box">
                  <span className="archival-kicker">RECENT IN THIS BROWSER</span>
                  <ul className="recent-capsules-list">
                    {recentCapsules.map((item) => (
                      <li key={item.id} className="recent-capsule-row">
                        <div>
                          <strong>{item.recipientName}</strong>
                          <span className="recent-capsule-meta">••••-{item.ownerSecretHint}</span>
                        </div>
                        <GlassButton
                          size="sm"
                          {...SECONDARY_SMOKED_GLASS}
                          onClick={() => {
                            onOpenChange(false);
                            onOpenInvitation(item.shareToken);
                          }}
                        >
                          Open
                        </GlassButton>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {error && (
                <p className="form-error" role="alert">
                  {error}
                </p>
              )}

              <GlassDialogFooter>
                <GlassButton
                  size="lg"
                  {...SECONDARY_SMOKED_GLASS}
                  onClick={() => onOpenChange(false)}
                >
                  Cancel
                </GlassButton>
                <GlassButton
                  type="submit"
                  size="lg"
                  {...PRIMARY_VERMILION_GLASS}
                >
                  Unlock Console
                </GlassButton>
              </GlassDialogFooter>
            </form>
          )}
        </GlassDialogContent>
      </GlassDialog>
    </GlassSurfaceProvider>
  );
}
