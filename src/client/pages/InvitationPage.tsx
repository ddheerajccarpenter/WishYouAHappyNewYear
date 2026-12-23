import { useCallback, useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  Camera,
  Lock,
  Mail,
  RotateCcw,
  Sparkles,
  Unlock,
} from "lucide-react";
import type {
  ContributionCounts,
  PublicCapsuleSummary,
  UnlockedCollectionResponse,
} from "../../shared/contracts";
import { ApiError, fetchInvitation, fetchInvitationCollection } from "../lib/api";
import { CapsuleViewport } from "../components/CapsuleViewport";
import { CountdownDisplay } from "../components/CountdownDisplay";
import {
  MemoryContributionModal,
  MysteryBoxModal,
  UnlockedCollectionViewer,
  WishJarModal,
} from "../components/ContributionFlows";
import { StatusNotice } from "../components/MotionPrimitives";

export function InvitationPage() {
  const { shareToken = "" } = useParams<{ shareToken: string }>();
  const [searchParams, setSearchParams] = useSearchParams();

  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState<{
    code: string;
    message: string;
  } | null>(null);
  const [capsule, setCapsule] = useState<PublicCapsuleSummary | null>(null);
  const [sharedGreeting, setSharedGreeting] = useState<{
    headline: string;
    supportingLine: string;
    sharedNote: string;
  } | null>(null);

  const [collection, setCollection] = useState<UnlockedCollectionResponse | null>(null);
  const [revealProgress, setRevealProgress] = useState(0);
  const [hasAnimatedReveal, setHasAnimatedReveal] = useState(false);

  const [activeModal, setActiveModal] = useState<"memory" | "mystery" | "wish" | null>(null);
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== "undefined" ? !navigator.onLine : false,
  );
  const [syncStale, setSyncStale] = useState(false);

  const loadInvitation = useCallback(async () => {
    if (!shareToken) return;
    setLoading(true);
    setErrorState(null);
    try {
      const res = await fetchInvitation(shareToken);
      setCapsule(res.capsule);
      setSharedGreeting(res.greeting);
      document.title = `Time Capsule for ${res.capsule.recipientName} · New Year 2027`;

      if (res.capsule.isUnlocked) {
        const unlocked = await fetchInvitationCollection(shareToken);
        setCollection(unlocked);

        const sessionKey = `ny27_revealed_${res.capsule.id}`;
        const alreadyPlayed = sessionStorage.getItem(sessionKey) === "1";
        if (alreadyPlayed) {
          setRevealProgress(1);
          setHasAnimatedReveal(true);
        } else {
          window.setTimeout(() => {
            setRevealProgress(1);
            setHasAnimatedReveal(true);
            sessionStorage.setItem(sessionKey, "1");
          }, 260);
        }
      } else {
        setCollection(null);
        setRevealProgress(0);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorState({ code: err.code, message: err.message });
      } else {
        setErrorState({
          code: "NETWORK_ERROR",
          message: "Unable to connect to the capsule server.",
        });
      }
    } finally {
      setLoading(false);
    }
  }, [shareToken]);

  useEffect(() => {
    loadInvitation();
  }, [loadInvitation]);

  // Network loss & live count synchronization while invitation page is open
  useEffect(() => {
    const onOnline = () => {
      setIsOffline(false);
      setSyncStale(false);
      loadInvitation();
    };
    const onOffline = () => setIsOffline(true);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    const pollId = window.setInterval(() => {
      if (document.hidden || !shareToken) return;
      fetchInvitation(shareToken)
        .then((res) => {
          setSyncStale(false);
          setCapsule(res.capsule);
        })
        .catch(() => {
          setSyncStale(true);
        });
    }, 25_000);

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.clearInterval(pollId);
    };
  }, [shareToken, loadInvitation]);

  // Honor `?open=memory|mystery|wish` deep links from LandingPage contribution cards
  useEffect(() => {
    if (!capsule || capsule.isUnlocked) return;
    const requested = searchParams.get("open");
    if (requested === "memory" || requested === "mystery" || requested === "wish") {
      setActiveModal(requested);
      const next = new URLSearchParams(searchParams);
      next.delete("open");
      setSearchParams(next, { replace: true });
    }
  }, [capsule, searchParams, setSearchParams]);

  const handleCountsUpdated = (counts: ContributionCounts) => {
    setCapsule((prev) => (prev ? { ...prev, counts } : prev));
  };

  const replayReveal = () => {
    setRevealProgress(0);
    window.setTimeout(() => {
      setRevealProgress(1);
    }, 220);
  };

  if (loading) {
    return (
      <section className="page-container narrow-container">
        <div className="skeleton-card" aria-busy="true">
          <div className="skeleton-line short" />
          <div className="skeleton-line title" />
          <div className="skeleton-stage" />
          <div className="skeleton-line" />
        </div>
      </section>
    );
  }

  if (errorState || !capsule) {
    const isRevoked = errorState?.code === "INVITATION_REVOKED";
    return (
      <section className="page-container narrow-container">
        <div className="invitation-error-panel">
          <StatusNotice
            tone={isRevoked ? "warning" : "error"}
            title={
              isRevoked
                ? "Invitation Revoked"
                : errorState?.code === "NETWORK_ERROR"
                  ? "Connection Interrupted"
                  : "Invalid Invitation"
            }
            message={
              errorState?.message ||
              "This Time Capsule invitation could not be loaded."
            }
            onRetry={errorState?.code === "NETWORK_ERROR" ? loadInvitation : undefined}
          />
          <div className="modal-actions">
            <Link to="/" className="btn btn-secondary">
              Return Home
            </Link>
            <Link to="/create" className="btn btn-primary">
              Create New Capsule
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="page-container">
      {(isOffline || syncStale) && (
        <StatusNotice
          tone="warning"
          title={isOffline ? "Connection Offline" : "Live Sync Interrupted"}
          message={
            isOffline
              ? "Your browser appears offline. Submissions will resume once connectivity returns."
              : "Could not refresh live contribution counts from the server."
          }
          onRetry={loadInvitation}
        />
      )}
      <div className="invitation-hero">
        <div className="invitation-copy">
          <p className="eyebrow-tag">
            {capsule.isUnlocked ? "Unlocked · New Year 2027 Reveal" : "Private Invitation"}
          </p>
          <h1 className="hero-headline">For {capsule.recipientName}</h1>
          <p className="invitation-greeting">&ldquo;{capsule.greetingMessage}&rdquo;</p>
          {sharedGreeting && (
            <p className="muted-copy">
              Curated by <strong>{capsule.creatorName}</strong> · {sharedGreeting.sharedNote}
            </p>
          )}

          <CountdownDisplay
            unlockAt={capsule.unlockAt}
            serverTimeMs={capsule.serverTimeMs}
            onReached={() => {
              if (!capsule.isUnlocked) {
                loadInvitation();
              }
            }}
          />

          <div className="contribution-counts-bar">
            <span>
              <strong>{capsule.counts.memories}</strong> memory pages
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong>{capsule.counts.mysteryBoxes}</strong> mystery boxes
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong>{capsule.counts.wishes}</strong> 2027 wishes
            </span>
          </div>
        </div>

        <div className="invitation-stage">
          <CapsuleViewport
            customization={capsule.customization}
            recipientName={capsule.recipientName}
            revealProgress={revealProgress}
            className="invitation-capsule-viewport"
            ariaLabel={`3D Time Capsule for ${capsule.recipientName}`}
          />
          <div className="stage-status-chip">
            {capsule.isUnlocked ? (
              <>
                <Unlock size={13} />
                <span>Capsule Opened</span>
                {hasAnimatedReveal && (
                  <button type="button" className="btn-link-subtle" onClick={replayReveal}>
                    <RotateCcw size={12} /> Replay Opening
                  </button>
                )}
              </>
            ) : (
              <>
                <Lock size={13} />
                <span>Sealed until midnight IST · No account needed to contribute</span>
              </>
            )}
          </div>
        </div>
      </div>

      {!capsule.isUnlocked ? (
        <section className="contribution-entry-section" aria-label="Add your contribution">
          <div className="section-heading-row">
            <div>
              <h2>Leave Something Inside Before Midnight</h2>
              <p className="muted-copy">
                Every photo, mystery note, and wish stays completely hidden until the backend
                release clock opens the vault.
              </p>
            </div>
          </div>

          <div className="contribution-cards-3">
            <article className="experience-card">
              <div className="experience-icon">
                <Camera size={20} strokeWidth={1.75} />
              </div>
              <h3>1. Memory Page</h3>
              <p>
                Add up to two photographs from 2026 with captions and an optional memory date.
              </p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setActiveModal("memory")}
              >
                Add Photos
              </button>
            </article>

            <article className="experience-card">
              <div className="experience-icon">
                <Mail size={20} strokeWidth={1.75} />
              </div>
              <h3>2. Mystery Box</h3>
              <p>
                Seal an honest note or surprise reflection inside an archival wax envelope.
              </p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setActiveModal("mystery")}
              >
                Seal Mystery Note
              </button>
            </article>

            <article className="experience-card">
              <div className="experience-icon">
                <Sparkles size={20} strokeWidth={1.75} />
              </div>
              <h3>3. Wish Jar — 2027</h3>
              <p>
                Write one shining wish for {capsule.recipientName}&apos;s coming year and drop it into
                the 3D jar.
              </p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setActiveModal("wish")}
              >
                Place 2027 Wish
              </button>
            </article>
          </div>
        </section>
      ) : (
        <section className="reveal-collection-section" aria-label="Unlocked 2027 Collection">
          <div className="section-heading-row">
            <div>
              <p className="eyebrow-tag">Unlocked Collection</p>
              <h2>Memories, Sealed Notes &amp; 2027 Wishes</h2>
            </div>
          </div>
          {collection && (
            <UnlockedCollectionViewer
              collection={collection}
              memoryPresentation={capsule.customization.memoryPresentation}
            />
          )}
        </section>
      )}

      <MemoryContributionModal
        isOpen={activeModal === "memory"}
        onClose={() => setActiveModal(null)}
        shareToken={shareToken}
        recipientName={capsule.recipientName}
        onSubmitted={handleCountsUpdated}
      />

      <MysteryBoxModal
        isOpen={activeModal === "mystery"}
        onClose={() => setActiveModal(null)}
        shareToken={shareToken}
        recipientName={capsule.recipientName}
        onSubmitted={handleCountsUpdated}
      />

      <WishJarModal
        isOpen={activeModal === "wish"}
        onClose={() => setActiveModal(null)}
        shareToken={shareToken}
        recipientName={capsule.recipientName}
        customization={capsule.customization}
        onSubmitted={handleCountsUpdated}
      />
    </section>
  );
}
