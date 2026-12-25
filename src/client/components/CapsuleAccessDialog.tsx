import React, { useEffect, useMemo, useState } from "react";
import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
} from "@/components/liquid-glass/glass-dialog";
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
    <GlassDialog open={isOpen} onOpenChange={onOpenChange}>
      <GlassDialogContent
        blur={14}
        tint={0.78}
        className="text-[#F1EFEA]"
      >
        <GlassDialogTitle>Capsule Access</GlassDialogTitle>
        <GlassDialogDescription>
          Open an invitation link or unlock owner controls with your recovery key.
        </GlassDialogDescription>

        {/* Minimal flat architectural tab switch inside dialog */}
        <div className="segmented-row" role="tablist" aria-label="Access mode">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "open"}
            className={`segmented-btn ${activeTab === "open" ? "is-selected" : ""}`}
            onClick={() => {
              setActiveTab("open");
              setError(null);
            }}
          >
            Open Code
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "recover"}
            className={`segmented-btn ${activeTab === "recover" ? "is-selected" : ""}`}
            onClick={() => {
              setActiveTab("recover");
              setError(null);
            }}
          >
            Recover
          </button>
        </div>

        {activeTab === "open" ? (
          <form onSubmit={handleOpenSubmit} className="archival-stack">
            <label className="archival-field">
              <span>Invite link, token, or NY27 key</span>
              <input
                type="text"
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
              <GlassDialogClose>Cancel</GlassDialogClose>
              <GlassDialogClose
                type="submit"
                variant="solid"
                className="!bg-[#D95D39] !text-[#F1EFEA] hover:brightness-110"
              >
                Open Capsule
              </GlassDialogClose>
            </GlassDialogFooter>
          </form>
        ) : (
          <form onSubmit={handleRecoverSubmit} className="archival-stack">
            <label className="archival-field">
              <span>Owner Recovery Key</span>
              <input
                type="text"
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
                      <button
                        type="button"
                        className="btn-hairline btn-sm"
                        onClick={() => {
                          onOpenChange(false);
                          onOpenInvitation(item.shareToken);
                        }}
                      >
                        Open
                      </button>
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
              <GlassDialogClose>Cancel</GlassDialogClose>
              <GlassDialogClose
                type="submit"
                variant="solid"
                className="!bg-[#D95D39] !text-[#F1EFEA] hover:brightness-110"
              >
                Unlock Console
              </GlassDialogClose>
            </GlassDialogFooter>
          </form>
        )}
      </GlassDialogContent>
    </GlassDialog>
  );
}
