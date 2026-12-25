import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Camera, Mail, Sparkles } from "lucide-react";
import { COMMON_NEW_YEAR_GREETING, RELEASE_AT_ISO } from "../../shared/constants";
import { DEFAULT_CUSTOMIZATION } from "../../shared/customization";
import { fetchGreeting } from "../lib/api";
import { CapsuleViewport } from "../components/CapsuleViewport";
import { CountdownDisplay } from "../components/CountdownDisplay";
import { AccessibleModal, EditorialReveal } from "../components/MotionPrimitives";

type ContributionIntent = "memory" | "mystery" | "wish";

const EXPERIENCE_META: Record<ContributionIntent, { title: string; summary: string }> = {
  memory: {
    title: "Memory Page",
    summary: "Enter an invitation link to add up to two 2026 photos.",
  },
  mystery: {
    title: "Mystery Box",
    summary: "Enter an invitation link to seal one note with emoji.",
  },
  wish: {
    title: "Wish Jar 2027",
    summary: "Enter an invitation link to drop a 2027 wish.",
  },
};

export function LandingPage() {
  const navigate = useNavigate();

  const [serverTimeMs, setServerTimeMs] = useState<number | undefined>(undefined);
  const [releaseAt, setReleaseAt] = useState<string>(RELEASE_AT_ISO);
  const [greeting, setGreeting] = useState<{ headline: string; supportingLine: string }>({
    headline: COMMON_NEW_YEAR_GREETING.headline,
    supportingLine: COMMON_NEW_YEAR_GREETING.supportingLine,
  });

  const [openModalVisible, setOpenModalVisible] = useState(false);
  const [targetIntent, setTargetIntent] = useState<ContributionIntent | null>(null);
  const [openInput, setOpenInput] = useState("");
  const [openError, setOpenError] = useState<string | null>(null);

  useEffect(() => {
    document.title = "Wish You a Happy New Year 2027 · Digital Time Capsule";
    let active = true;
    fetchGreeting()
      .then((res) => {
        if (!active) return;
        setServerTimeMs(res.serverTimeMs);
        setReleaseAt(res.releaseAt);
        setGreeting({
          headline: res.greeting.headline,
          supportingLine: res.greeting.supportingLine,
        });
      })
      .catch(() => {
        // Fallback to local constants
      });
    return () => {
      active = false;
    };
  }, []);

  const openExperienceDialog = (intent: ContributionIntent | null) => {
    setTargetIntent(intent);
    setOpenError(null);
    setOpenModalVisible(true);
  };

  const handleOpenExisting = (e: React.FormEvent) => {
    e.preventDefault();
    setOpenError(null);
    const trimmed = openInput.trim();
    if (!trimmed) {
      setOpenError("Enter an invitation link or NY27 recovery key.");
      return;
    }

    if (/^NY27-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/i.test(trimmed)) {
      setOpenModalVisible(false);
      navigate(`/manage?code=${encodeURIComponent(trimmed.toUpperCase())}`);
      return;
    }

    const urlMatch = trimmed.match(/\/c\/([^/?#]+)/i);
    const token = urlMatch ? urlMatch[1] : trimmed.replace(/[^a-zA-Z0-9_-]/g, "");
    if (!token || token.length < 6) {
      setOpenError("Invalid link or recovery key.");
      return;
    }

    setOpenModalVisible(false);
    const query = targetIntent ? `?open=${targetIntent}` : "";
    navigate(`/c/${encodeURIComponent(token)}${query}`);
  };

  const modalTitle = targetIntent
    ? `Open ${EXPERIENCE_META[targetIntent].title}`
    : "Open Existing Capsule";

  return (
    <div className="landing-page">
      <section className="hero-stage">
        <div className="hero-grid">
          <div className="hero-copy-col">
            <EditorialReveal delayMs={30}>
              <h1 className="hero-headline">{greeting.headline}</h1>
            </EditorialReveal>

            <EditorialReveal delayMs={80}>
              <p className="hero-supporting">{greeting.supportingLine}</p>
            </EditorialReveal>

            <EditorialReveal delayMs={130}>
              <CountdownDisplay unlockAt={releaseAt} serverTimeMs={serverTimeMs} />
            </EditorialReveal>

            <EditorialReveal delayMs={170}>
              <div className="hero-actions">
                <Link to="/create" className="btn btn-primary">
                  <span>Create Capsule</span>
                  <ArrowRight size={16} strokeWidth={1.6} />
                </Link>
                <button
                  type="button"
                  className="btn btn-glass"
                  onClick={() => openExperienceDialog(null)}
                >
                  <span>Open Capsule</span>
                </button>
              </div>
            </EditorialReveal>
          </div>

          <div className="hero-visual-col">
            <div className="hero-capsule-frame lg-showcase">
              <CapsuleViewport
                customization={DEFAULT_CUSTOMIZATION}
                recipientName="2027 Archive"
                className="hero-capsule-viewport"
                ariaLabel="Interactive 3D New Year 2027 Time Capsule centerpiece"
              />
            </div>
          </div>
        </div>

        <div className="pillars-strip" aria-label="Contribution modes">
          <button
            type="button"
            className="pillar-card pillar-card--interactive lg-surface"
            onClick={() => openExperienceDialog("memory")}
          >
            <div className="pillar-icon">
              <Camera size={17} strokeWidth={1.6} />
            </div>
            <div className="pillar-body">
              <h2>Memory Page</h2>
              <p>Up to two 2026 photos</p>
            </div>
          </button>

          <button
            type="button"
            className="pillar-card pillar-card--interactive lg-surface"
            onClick={() => openExperienceDialog("mystery")}
          >
            <div className="pillar-icon">
              <Mail size={17} strokeWidth={1.6} />
            </div>
            <div className="pillar-body">
              <h2>Mystery Box</h2>
              <p>One sealed note with emoji</p>
            </div>
          </button>

          <button
            type="button"
            className="pillar-card pillar-card--interactive lg-surface"
            onClick={() => openExperienceDialog("wish")}
          >
            <div className="pillar-icon">
              <Sparkles size={17} strokeWidth={1.6} />
            </div>
            <div className="pillar-body">
              <h2>Wish Jar 2027</h2>
              <p>One wish for next year</p>
            </div>
          </button>
        </div>
      </section>

      <AccessibleModal
        isOpen={openModalVisible}
        title={modalTitle}
        onClose={() => setOpenModalVisible(false)}
      >
        <form onSubmit={handleOpenExisting} className="field-stack">
          <p className="muted-copy">
            {targetIntent
              ? EXPERIENCE_META[targetIntent].summary
              : "Paste an invitation link (/c/...) or your NY27 recovery key."}
          </p>

          <label className="field-label">
            <span>Invitation link or key</span>
            <input
              type="text"
              value={openInput}
              onChange={(e) => setOpenInput(e.target.value)}
              placeholder="https://wishyouahappynewyear.pages.dev/c/..."
              autoFocus
            />
          </label>

          {openError && (
            <p className="form-error" role="alert">
              {openError}
            </p>
          )}

          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-glass"
              onClick={() => {
                setOpenModalVisible(false);
                navigate(targetIntent ? "/create" : "/manage");
              }}
            >
              {targetIntent ? "Create New" : "Recovery Portal"}
            </button>
            <button type="submit" className="btn btn-primary">
              <span>{targetIntent ? `Continue` : "Open"}</span>
              <ArrowRight size={15} />
            </button>
          </div>
        </form>
      </AccessibleModal>
    </div>
  );
}
