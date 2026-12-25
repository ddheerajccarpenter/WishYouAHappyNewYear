import React, { useState } from "react";
import { AccessibleModal } from "./MotionPrimitives";

export function OpenCapsuleModal({
  isOpen,
  intentChamber,
  onClose,
  onOpenInvitation,
  onOpenOwnerKey,
  onSwitchToRecover,
}: {
  isOpen: boolean;
  intentChamber?: 1 | 2 | 3 | null;
  onClose: () => void;
  onOpenInvitation: (token: string, openTab?: "memory" | "mystery" | "wish") => void;
  onOpenOwnerKey: (code: string) => void;
  onSwitchToRecover: () => void;
}) {
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);

  const intentTab =
    intentChamber === 1
      ? "memory"
      : intentChamber === 2
        ? "mystery"
        : intentChamber === 3
          ? "wish"
          : undefined;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = input.trim();
    if (!trimmed) {
      setError("Enter an invitation link, invite token, or NY27 owner key.");
      return;
    }

    if (/^NY27-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/i.test(trimmed)) {
      const normalized = trimmed.toUpperCase();
      setInput("");
      onClose();
      onOpenOwnerKey(normalized);
      return;
    }

    const urlMatch = trimmed.match(/\/c\/([^/?#]+)/i);
    const token = urlMatch ? urlMatch[1] : trimmed.replace(/[^a-zA-Z0-9_-]/g, "");
    if (!token || token.length < 6) {
      setError("Enter a valid invitation token (/c/...) or NY27-XXXX-XXXX-XXXX key.");
      return;
    }

    setInput("");
    onClose();
    onOpenInvitation(token, intentTab);
  };

  return (
    <AccessibleModal isOpen={isOpen} title="Open with Code" onClose={onClose} maxWidth="460px">
      <form onSubmit={handleSubmit} className="archival-stack">
        <p className="stone-copy">
          Paste a friend invitation link, share token, or your private{" "}
          <span className="mono-inline">NY27</span> owner key.
        </p>

        <label className="archival-field">
          <span>Invitation Link or Recovery Key</span>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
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

        <div className="modal-actions modal-actions--split">
          <button
            type="button"
            className="hud-link"
            onClick={() => {
              onClose();
              onSwitchToRecover();
            }}
          >
            Need to recover a key?
          </button>

          <button type="submit" className="btn-bone">
            Open Capsule →
          </button>
        </div>
      </form>
    </AccessibleModal>
  );
}
