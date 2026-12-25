import React, { useMemo, useState } from "react";
import { readRecentCapsules } from "../lib/recentCapsules";
import { AccessibleModal } from "./MotionPrimitives";

export function RecoverCodeModal({
  isOpen,
  onClose,
  onSubmitOwnerCode,
  onOpenInviteToken,
}: {
  isOpen: boolean;
  onClose: () => void;
  onSubmitOwnerCode: (code: string) => void;
  onOpenInviteToken: (token: string) => void;
}) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  const recentCapsules = useMemo(() => (isOpen ? readRecentCapsules() : []), [isOpen]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const normalized = code.trim().toUpperCase();
    if (!/^NY27-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(normalized)) {
      setError("Enter a complete recovery key formatted as NY27-XXXX-XXXX-XXXX.");
      return;
    }
    setCode("");
    onClose();
    onSubmitOwnerCode(normalized);
  };

  return (
    <AccessibleModal isOpen={isOpen} title="Recover Capsule Access" onClose={onClose} maxWidth="490px">
      <div className="archival-stack">
        <p className="stone-copy">
          Zero emails or accounts are stored. Enter the{" "}
          <span className="mono-inline">NY27-XXXX-XXXX-XXXX</span> credential from your Recovery
          Card PNG to unlock owner controls.
        </p>

        <form onSubmit={handleSubmit} className="archival-stack">
          <label className="archival-field">
            <span>Owner Recovery Key</span>
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="NY27-XXXX-XXXX-XXXX"
              autoComplete="off"
              spellCheck={false}
            />
          </label>

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}

          <div className="modal-actions">
            <button type="button" className="btn-hairline" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-bone">
              Unlock Owner Console →
            </button>
          </div>
        </form>

        {recentCapsules.length > 0 && (
          <div className="recent-capsules-box">
            <span className="archival-kicker">RECENTLY CREATED IN THIS BROWSER</span>
            <ul className="recent-capsules-list">
              {recentCapsules.map((item) => (
                <li key={item.id} className="recent-capsule-row">
                  <div>
                    <strong>{item.recipientName}</strong>
                    <span className="recent-capsule-meta">
                      KEY ••••-{item.ownerSecretHint}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn-hairline btn-sm"
                    onClick={() => {
                      onClose();
                      onOpenInviteToken(item.shareToken);
                    }}
                  >
                    Open Invite →
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </AccessibleModal>
  );
}
