import React, { useEffect, useId, useRef, useState } from "react";
import { AlertTriangle, RefreshCw, X } from "lucide-react";
import { GlassButton } from "@/components/liquid-glass/glass-button";
import { GlassSurfaceProvider } from "@/components/liquid-glass/glass-surface";
import { ICON_CIRCLE_SMOKED_GLASS, SECONDARY_SMOKED_GLASS } from "../lib/glassProps";

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(", ");

export function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => !el.hasAttribute("disabled") && el.getAttribute("aria-hidden") !== "true",
  );
}

export function useDialogFocusTrap(
  panelRef: React.RefObject<HTMLElement | null>,
  active: boolean,
  onEscape: () => void,
) {
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onEscapeRef = useRef(onEscape);
  onEscapeRef.current = onEscape;

  useEffect(() => {
    if (!active) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;

    const focusTimer = window.setTimeout(() => {
      const panel = panelRef.current;
      if (!panel) return;
      const autoFocusTarget = panel.querySelector<HTMLElement>("[autofocus], [data-autofocus]");
      if (autoFocusTarget) {
        autoFocusTarget.focus({ preventScroll: true });
      } else {
        panel.focus({ preventScroll: true });
      }
    }, 16);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onEscapeRef.current();
        return;
      }
      if (e.key !== "Tab") return;

      const panel = panelRef.current;
      if (!panel) return;
      const focusables = getFocusableElements(panel);
      if (focusables.length === 0) {
        e.preventDefault();
        panel.focus({ preventScroll: true });
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const current = document.activeElement as HTMLElement | null;

      if (e.shiftKey) {
        if (!current || current === first || !panel.contains(current)) {
          e.preventDefault();
          last.focus();
        }
      } else if (!current || current === last || !panel.contains(current)) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener("keydown", onKeyDown);
      previousFocusRef.current?.focus?.();
    };
  }, [active, panelRef]);
}

function useAnimatedPresence(isOpen: boolean, exitMs = 150) {
  const [mounted, setMounted] = useState(isOpen);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setMounted(true);
      setClosing(false);
      return;
    }
    if (!mounted) return;
    setClosing(true);
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    const timer = window.setTimeout(
      () => {
        setMounted(false);
        setClosing(false);
      },
      reduced ? 100 : exitMs,
    );
    return () => window.clearTimeout(timer);
  }, [isOpen, mounted, exitMs]);

  return { mounted, closing };
}

export function AccessibleModal({
  isOpen,
  title,
  accessibleTitle,
  onClose,
  children,
  footer,
  maxWidth = "520px",
}: {
  isOpen: boolean;
  title: React.ReactNode;
  accessibleTitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidth?: string;
}) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const { mounted, closing } = useAnimatedPresence(isOpen, 150);
  const resolvedLabel = accessibleTitle ?? (typeof title === "string" ? title : "modal dialog");

  useDialogFocusTrap(panelRef, isOpen, onClose);

  if (!mounted) return null;

  return (
    <GlassSurfaceProvider surface="hybrid">
      <div
        className={`modal-backdrop ${closing ? "is-exiting" : ""}`}
        role="presentation"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div
          ref={panelRef}
          tabIndex={-1}
          className={`modal-surface glass-sheet focus:outline-none ${closing ? "is-exiting" : ""}`}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          style={{ maxWidth }}
        >
          <div className="modal-header">
            <h2
              id={titleId}
              className="modal-title"
              dir="auto"
              title={typeof title === "string" ? title : resolvedLabel}
            >
              {title}
            </h2>
            <GlassButton
              size="sm"
              {...ICON_CIRCLE_SMOKED_GLASS}
              aria-label={`Close ${resolvedLabel}`}
              onClick={onClose}
            >
              <X size={14} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />
            </GlassButton>
          </div>
          <div className="modal-body glass-scroll">{children}</div>
          {footer && <div className="modal-footer">{footer}</div>}
        </div>
      </div>
    </GlassSurfaceProvider>
  );
}

export function StudioDrawer({
  isOpen,
  title,
  accessibleTitle,
  subtitle,
  onClose,
  children,
}: {
  isOpen: boolean;
  title: React.ReactNode;
  accessibleTitle?: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const titleId = useId();
  const panelRef = useRef<HTMLElement | null>(null);
  const { mounted, closing } = useAnimatedPresence(isOpen, 160);
  const resolvedLabel = accessibleTitle ?? (typeof title === "string" ? title : "drawer");

  useDialogFocusTrap(panelRef, isOpen, onClose);

  if (!mounted) return null;

  return (
    <GlassSurfaceProvider surface="hybrid">
      <div
        className={`drawer-backdrop ${closing ? "is-exiting" : ""}`}
        role="presentation"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <aside
          ref={panelRef}
          tabIndex={-1}
          className={`archival-drawer glass-sheet focus:outline-none ${closing ? "is-exiting" : ""}`}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
        >
          <div className="drawer-header">
            <div className="drawer-header-copy">
              <h2
                id={titleId}
                className="drawer-title"
                dir="auto"
                title={typeof title === "string" ? title : resolvedLabel}
              >
                {title}
              </h2>
              {subtitle && (
                <p className="drawer-subtitle" dir="auto">
                  {subtitle}
                </p>
              )}
            </div>
            <GlassButton
              size="sm"
              {...ICON_CIRCLE_SMOKED_GLASS}
              aria-label={`Close ${resolvedLabel}`}
              onClick={onClose}
            >
              <X size={14} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />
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
      <div className="status-notice-icon" aria-hidden="true">
        <AlertTriangle size={16} strokeWidth={1.75} absoluteStrokeWidth />
      </div>
      <div className="status-notice-copy">
        <strong>{title}</strong>
        <p>{message}</p>
      </div>
      {onRetry && (
        <GlassButton
          size="sm"
          {...SECONDARY_SMOKED_GLASS}
          className="status-notice-retry shrink-0"
          icon={<RefreshCw size={13} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />}
          iconPosition="start"
          onClick={onRetry}
        >
          Retry
        </GlassButton>
      )}
    </div>
  );
}
