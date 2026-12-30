import React, { useEffect, useMemo, useRef, useState } from "react";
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
  const errorRef = useRef<HTMLParagraphElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setError(null);
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (error) {
      errorRef.current?.focus();
    }
  }, [error]);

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
      setError("Enter a valid invitation token (/c/…) or NY27-XXXX-XXXX-XXXX key.");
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
          className="access-dialog-surface"
        >
          <GlassDialogTitle className="glass-dialog-serif-title">
            Capsule Access
          </GlassDialogTitle>
          <GlassDialogDescription className="access-dialog-description">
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
            surface="liquid"
            className="glass-tabs-surface"
            highlightClassName="glass-tabs-highlight"
            options={[
              {
                value: "open",
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    {activeTab === "open" && <span className="drawer-stepper-dot" aria-hidden="true" />}
                    <span>Open Code</span>
                  </span>
                ),
                icon: <Link2 size={14} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />,
              },
              {
                value: "recover",
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    {activeTab === "recover" && <span className="drawer-stepper-dot" aria-hidden="true" />}
                    <span>Recover</span>
                  </span>
                ),
                icon: <KeyRound size={14} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />,
              },
            ]}
          />

          {activeTab === "open" ? (
            <form onSubmit={handleOpenSubmit} className="archival-stack access-dialog-form">
              <div className="access-dialog-scroll glass-scroll archival-stack">
                <label className="archival-field">
                  <span>Invite link, token, or NY27 key</span>
                  <input
                    type="text"
                    className="glass-input"
                    maxLength={512}
                    value={openInput}
                    onChange={(e) => {
                      setOpenInput(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="https://…/c/… or NY27-XXXX-XXXX-XXXX"
                    autoFocus
                    spellCheck={false}
                  />
                </label>

                {error && (
                  <p ref={errorRef} tabIndex={-1} className="form-error focus:outline-none" role="alert">
                    {error}
                  </p>
                )}
              </div>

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
            <form onSubmit={handleRecoverSubmit} className="archival-stack access-dialog-form">
              <div className="access-dialog-scroll glass-scroll archival-stack">
                <label className="archival-field">
                  <span>Owner recovery key</span>
                  <input
                    type="text"
                    className="glass-input"
                    maxLength={32}
                    value={recoverCode}
                    onChange={(e) => {
                      setRecoverCode(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="NY27-XXXX-XXXX-XXXX"
                    autoFocus
                    autoComplete="off"
                    spellCheck={false}
                  />
                </label>

                {recentCapsules.length > 0 && (
                  <div className="recent-capsules-box">
                    <span className="archival-kicker">Recent in this browser</span>
                    <ul className="recent-capsules-list">
                      {recentCapsules.map((item) => (
                        <li key={item.id} className="recent-capsule-row">
                          <div className="min-w-0 flex-1 recent-capsule-info">
                            <strong className="recent-capsule-name">
                              <bdi dir="auto">{item.recipientName}</bdi>
                            </strong>
                            <bdi dir="ltr" className="recent-capsule-meta">
                              ••••-{item.ownerSecretHint}
                            </bdi>
                          </div>
                          <GlassButton
                            size="sm"
                            {...SECONDARY_SMOKED_GLASS}
                            className="shrink-0"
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
                  <p ref={errorRef} tabIndex={-1} className="form-error focus:outline-none" role="alert">
                    {error}
                  </p>
                )}
              </div>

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
