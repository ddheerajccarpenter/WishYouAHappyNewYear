import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Camera, KeyRound, Mail, Sparkles } from "lucide-react";
import { COMMON_NEW_YEAR_GREETING, RELEASE_AT_ISO } from "../../shared/constants";
import { DEFAULT_CUSTOMIZATION } from "../../shared/customization";
import { fetchGreeting } from "../lib/api";
import { useThreeStage } from "../three/ThreeStageProvider";
import { CapsuleViewport } from "../components/CapsuleViewport";
import { CountdownDisplay } from "../components/CountdownDisplay";
import { AccessibleModal, EditorialReveal } from "../components/MotionPrimitives";

type ContributionIntent = "memory" | "mystery" | "wish";

const EXPERIENCE_META: Record<
  ContributionIntent,
  { title: string; summary: string }
> = {
  memory: {
    title: "Memory Page",
    summary:
      "Enter the invitation link or token for the capsule where you want to upload up to two 2026 photographs with captions.",
  },
  mystery: {
    title: "Mystery Box",
    summary:
      "Enter the invitation link or token to seal a private mystery note with emoji and optional anonymity.",
  },
  wish: {
    title: "Wish Jar 2027",
    summary:
      "Enter the invitation link or token to drop one personal 2027 wish into the glowing jar.",
  },
};

export function LandingPage() {
  const navigate = useNavigate();
  const { fireAsset, stageEnabled } = useThreeStage();

  const [serverTimeMs, setServerTimeMs] = useState<number | undefined>(undefined);
  const [releaseAt, setReleaseAt] = useState<string>(RELEASE_AT_ISO);
  const [greeting, setGreeting] = useState<{
    headline: string;
    supportingLine: string;
    sharedNote: string;
  }>({ ...COMMON_NEW_YEAR_GREETING });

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
          sharedNote: res.greeting.sharedNote,
        });
      })
      .catch(() => {
        // Fallback to static greeting constants when offline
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
      setOpenError("Paste an invitation URL, share token, or recovery key.");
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
      setOpenError("Enter a valid invitation link (/c/...) or NY27-... recovery credential.");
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
            <EditorialReveal delayMs={40}>
              <p className="eyebrow-tag">New Year 2027 · Midnight Time Capsule</p>
            </EditorialReveal>

            <EditorialReveal delayMs={90}>
              <h1 className="hero-headline">{greeting.headline}</h1>
            </EditorialReveal>

            <EditorialReveal delayMs={140}>
              <p className="hero-supporting">{greeting.supportingLine}</p>
            </EditorialReveal>

            <EditorialReveal delayMs={180}>
              <blockquote className="shared-greeting-note">{greeting.sharedNote}</blockquote>
            </EditorialReveal>

            <EditorialReveal delayMs={220}>
              <CountdownDisplay unlockAt={releaseAt} serverTimeMs={serverTimeMs} />
            </EditorialReveal>

            <EditorialReveal delayMs={260}>
              <div className="hero-cta-block">
                <div className="hero-actions">
                  <Link to="/create" className="btn btn-primary">
                    <span>Create My Capsule</span>
                    <ArrowRight size={16} strokeWidth={1.75} />
                  </Link>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => openExperienceDialog(null)}
                  >
                    <KeyRound size={15} strokeWidth={1.75} />
                    <span>Open Existing Capsule</span>
                  </button>
                </div>
                <p className="zero-account-pill">No account. No sign-up. Just share.</p>
              </div>
            </EditorialReveal>
          </div>

          <div className="hero-visual-col">
            <div className="hero-capsule-frame">
              <CapsuleViewport
                customization={DEFAULT_CUSTOMIZATION}
                recipientName="2027 Archive"
                className="hero-capsule-viewport"
                ariaLabel="Interactive 3D New Year 2027 Time Capsule centerpiece"
              />
              <div className="hero-capsule-caption">
                <span>
                  {stageEnabled && fireAsset.status === "loading"
                    ? `Loading 3D environment (${Math.round(fireAsset.progress * 100)}%)`
                    : "Drag to inspect capsule · Unlocks Jan 1, 2027 · 12:00 AM IST"}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="pillars-strip" aria-label="Three contribution experiences">
          <button
            type="button"
            className="pillar-card pillar-card--interactive"
            onClick={() => openExperienceDialog("memory")}
          >
            <div className="pillar-icon">
              <Camera size={17} strokeWidth={1.75} />
            </div>
            <div className="pillar-body">
              <h2>Memory Page</h2>
              <p>
                Up to two 2026 photographs with optional captions and dates stored in a private
                vault.
              </p>
              <span className="pillar-action">
                Add photo memory <ArrowRight size={13} />
              </span>
            </div>
          </button>

          <button
            type="button"
            className="pillar-card pillar-card--interactive"
            onClick={() => openExperienceDialog("mystery")}
          >
            <div className="pillar-icon">
              <Mail size={17} strokeWidth={1.75} />
            </div>
            <div className="pillar-body">
              <h2>Mystery Box</h2>
              <p>
                One sealed mystery message with emoji support and optional anonymous display until
                midnight.
              </p>
              <span className="pillar-action">
                Compose mystery note <ArrowRight size={13} />
              </span>
            </div>
          </button>

          <button
            type="button"
            className="pillar-card pillar-card--interactive"
            onClick={() => openExperienceDialog("wish")}
          >
            <div className="pillar-icon">
              <Sparkles size={17} strokeWidth={1.75} />
            </div>
            <div className="pillar-body">
              <h2>Wish Jar 2027</h2>
              <p>
                One personal wish per contributor for the coming year inside the illuminated 2027
                jar.
              </p>
              <span className="pillar-action">
                Place 2027 wish <ArrowRight size={13} />
              </span>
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
              : "Paste a friend's invitation link (/c/...) to contribute memories, or enter your private owner recovery key (NY27-XXXX-XXXX-XXXX) to manage a capsule."}
          </p>

          <label className="field-label">
            <span>
              {targetIntent
                ? "Invitation Link or Share Token"
                : "Invitation Link, Share Token, or Owner Recovery Key"}
            </span>
            <input
              type="text"
              value={openInput}
              onChange={(e) => setOpenInput(e.target.value)}
              placeholder={
                targetIntent
                  ? "https://wishyouahappynewyear.pages.dev/c/..."
                  : "https://wishyouahappynewyear.pages.dev/c/... or NY27-...."
              }
              autoFocus
            />
          </label>

          {openError && (
            <p className="form-error" role="alert">
              {openError}
            </p>
          )}

          <div className="modal-actions">
            {targetIntent ? (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setOpenModalVisible(false);
                  navigate("/create");
                }}
              >
                Create New Capsule Instead
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setOpenModalVisible(false);
                  navigate("/manage");
                }}
              >
                Go to Recovery Portal
              </button>
            )}
            <button type="submit" className="btn btn-primary">
              <span>{targetIntent ? `Continue to ${EXPERIENCE_META[targetIntent].title}` : "Open Capsule"}</span>
              <ArrowRight size={15} />
            </button>
          </div>
        </form>
      </AccessibleModal>
    </div>
  );
}
