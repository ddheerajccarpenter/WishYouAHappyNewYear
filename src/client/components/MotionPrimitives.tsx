import React, { useEffect, useId, useRef } from "react";
import { AlertTriangle, RefreshCw, X } from "lucide-react";
import { GlassButton } from "@/components/liquid-glass/glass-button";
import { GlassSurfaceProvider } from "@/components/liquid-glass/glass-surface";

export function AccessibleModal({
  isOpen,
  title,
  onClose,
  children,
  maxWidth = "520px",
}: {
  isOpen: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  const titleId = useId();
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const t = window.setTimeout(() => closeBtnRef.current?.focus(), 20);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKeyDown);
      previousFocusRef.current?.focus?.();
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <GlassSurfaceProvider surface="hybrid">
      <div
        className="modal-backdrop"
        role="presentation"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div
          className="modal-surface glass-sheet"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          style={{ maxWidth }}
        >
          <div className="modal-header">
            <h2 id={titleId} className="modal-title">
              {title}
            </h2>
            <GlassButton
              ref={closeBtnRef}
              size="sm"
              material="tinted"
              surface="hybrid"
              className="aspect-square !px-0 border border-white/[0.14] bg-[#161922]/85 text-[#F1EFEA]"
              aria-label={`Close ${title}`}
              onClick={onClose}
            >
              <X size={14} strokeWidth={1.75} />
            </GlassButton>
          </div>
          <div className="modal-body glass-scroll">{children}</div>
        </div>
      </div>
    </GlassSurfaceProvider>
  );
}

export function StudioDrawer({
  isOpen,
  title,
  subtitle,
  onClose,
  children,
}: {
  isOpen: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const titleId = useId();
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const t = window.setTimeout(() => closeBtnRef.current?.focus(), 20);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKeyDown);
      previousFocusRef.current?.focus?.();
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <GlassSurfaceProvider surface="hybrid">
      <div
        className="drawer-backdrop"
        role="presentation"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <aside
          className="archival-drawer glass-sheet"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
        >
          <div className="drawer-header">
            <div className="drawer-header-copy">
              <h2 id={titleId} className="drawer-title">
                {title}
              </h2>
              {subtitle && <p className="drawer-subtitle">{subtitle}</p>}
            </div>
            <GlassButton
              ref={closeBtnRef}
              size="sm"
              material="tinted"
              surface="hybrid"
              className="aspect-square !px-0 border border-white/[0.14] bg-[#161922]/85 text-[#F1EFEA]"
              aria-label={`Close ${title}`}
              onClick={onClose}
            >
              <X size={14} strokeWidth={1.75} />
            </GlassButton>
          </div>
          <div className="drawer-body glass-scroll">{children}</div>
        </aside>
      </div>
    </GlassSurfaceProvider>
  );
}

export function StatusNotice({
  tone = "error",
  title,
  message,
  onRetry,
}: {
  tone?: "error" | "warning" | "info";
  title: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className={`status-notice status-notice--${tone}`} role="status">
      <div className="status-notice-icon">
        <AlertTriangle size={16} strokeWidth={1.5} />
      </div>
      <div className="status-notice-copy">
        <strong>{title}</strong>
        <p>{message}</p>
      </div>
      {onRetry && (
        <GlassButton
          size="sm"
          material="tinted"
          surface="hybrid"
          className="border border-white/[0.14] bg-[#161922]/85 text-[#F1EFEA]"
          onClick={onRetry}
        >
          <RefreshCw size={13} strokeWidth={1.5} />
          <span>Retry</span>
        </GlassButton>
      )}
    </div>
  );
}
