import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { GlassActionButton } from "@/components/liquid-glass/glass-action-button";
import { GlassButton } from "@/components/liquid-glass/glass-button";
import type {
  ContributionCounts,
  PublicCapsuleSummary,
  UnlockedCollectionResponse,
} from "../../shared/contracts";
import { DEFAULT_CUSTOMIZATION } from "../../shared/customization";
import { ApiError, fetchInvitation, fetchInvitationCollection } from "../lib/api";
import { subscribeCapsuleBroadcast } from "../lib/supabaseRealtime";
import type { ChamberIndex } from "../three/capsuleScene";
import { useThreeStage } from "../three/ThreeStageProvider";
import {
  MemoryContributionModal,
  MysteryBoxModal,
  UnlockedCollectionViewer,
  WishJarModal,
} from "../components/ContributionFlows";
import { StatusNotice, StudioDrawer } from "../components/MotionPrimitives";
import { ObservatoryHud } from "../components/ObservatoryHud";

export function InvitationPage() {
  const { shareToken = "" } = useParams<{ shareToken: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const {
    activeChamber,
    setActiveChamber,
    setExploded,
    setCapsuleCustomization,
    setDrawerOpen,
  } = useThreeStage();

  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState<{ code: string; message: string } | null>(null);
  const [capsule, setCapsule] = useState<PublicCapsuleSummary | null>(null);
  const [collection, setCollection] = useState<UnlockedCollectionResponse | null>(null);
  const [hasAnimatedReveal, setHasAnimatedReveal] = useState(false);

  const [activeModal, setActiveModal] = useState<"memory" | "mystery" | "wish" | null>(null);
  const [collectionDrawerOpen, setCollectionDrawerOpen] = useState(false);
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== "undefined" ? !navigator.onLine : false,
  );
  const [syncStale, setSyncStale] = useState(false);
  const broadcastRef = useRef<{
    broadcastCounts: (counts: ContributionCounts) => void;
    disconnect: () => void;
  } | null>(null);

  const loadInvitation = useCallback(async () => {
    if (!shareToken) return;
    setLoading(true);
    setErrorState(null);
    try {
      const res = await fetchInvitation(shareToken);
      setCapsule(res.capsule);
      document.title = `2027 CAPSULE · For ${res.capsule.recipientName}`;

      if (res.capsule.isUnlocked) {
        const unlocked = await fetchInvitationCollection(shareToken);
        setCollection(unlocked);

        const sessionKey = `ny27_revealed_${res.capsule.id}`;
        const alreadyPlayed = sessionStorage.getItem(sessionKey) === "1";
        if (alreadyPlayed) {
          setExploded(true);
          setHasAnimatedReveal(true);
        } else {
          window.setTimeout(() => {
            setExploded(true);
            setHasAnimatedReveal(true);
            sessionStorage.setItem(sessionKey, "1");
          }, 260);
        }
      } else {
        setCollection(null);
        setExploded(false);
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
  }, [shareToken, setExploded]);

  useEffect(() => {
    loadInvitation();
  }, [loadInvitation]);

  useEffect(() => {
    setCapsuleCustomization(
      capsule?.customization ?? DEFAULT_CUSTOMIZATION,
      Boolean(capsule?.isUnlocked),
    );
  }, [capsule, setCapsuleCustomization]);

  useEffect(() => {
    setDrawerOpen(collectionDrawerOpen);
    return () => setDrawerOpen(false);
  }, [collectionDrawerOpen, setDrawerOpen]);

  useEffect(() => {
    const onOnline = () => {
      setIsOffline(false);
      setSyncStale(false);
      loadInvitation();
    };
    const onOffline = () => setIsOffline(true);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    const channel = shareToken
      ? subscribeCapsuleBroadcast(shareToken, (counts) => {
          setCapsule((prev) => (prev ? { ...prev, counts } : prev));
        })
      : null;
    broadcastRef.current = channel;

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
      channel?.disconnect();
      broadcastRef.current = null;
    };
  }, [shareToken, loadInvitation]);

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
    broadcastRef.current?.broadcastCounts(counts);
  };

  const openChamberContribution = (chamber: ChamberIndex) => {
    setActiveChamber(chamber);
    if (capsule?.isUnlocked) {
      setCollectionDrawerOpen(true);
      return;
    }
    setActiveModal(chamber === 1 ? "memory" : chamber === 2 ? "mystery" : "wish");
  };

  const replayReveal = () => {
    setExploded(false);
    window.setTimeout(() => {
      setExploded(true);
    }, 240);
  };

  if (loading) {
    return (
      <div className="observatory-page">
        <ObservatoryHud hideControls onWordmarkClick={() => navigate("/")} />
        <div className="hud-center-notice">
          <div className="archival-card" aria-busy="true">
            <div className="skeleton-line short" />
            <div className="skeleton-line title" />
          </div>
        </div>
      </div>
    );
  }

  if (errorState || !capsule) {
    const isRevoked = errorState?.code === "INVITATION_REVOKED";
    return (
      <div className="observatory-page">
        <ObservatoryHud hideControls onWordmarkClick={() => navigate("/")} />
        <div className="hud-center-notice">
          <div className="archival-card archival-stack">
            <StatusNotice
              tone={isRevoked ? "warning" : "error"}
              title={
                isRevoked
                  ? "Invitation revoked"
                  : errorState?.code === "NETWORK_ERROR"
                    ? "Connection interrupted"
                    : "Invalid invitation"
              }
              message={errorState?.message || "This Time Capsule invitation could not be loaded."}
              onRetry={errorState?.code === "NETWORK_ERROR" ? loadInvitation : undefined}
            />
            <div className="modal-actions">
              <Link to="/" className="btn-hairline">
                Return Home
              </Link>
              <Link to="/create" className="btn-bone">
                Seal a Capsule →
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const targetModalFromActive = activeChamber === 2 ? "mystery" : activeChamber === 3 ? "wish" : "memory";
  const targetLabel =
    activeChamber === 2 ? "Add Note" : activeChamber === 3 ? "Add Wish" : "Add Photo";

  return (
    <div className="observatory-page">
      {(isOffline || syncStale) && (
        <div className="hud-top-alert">
          <StatusNotice
            tone="warning"
            title={isOffline ? "Connection offline" : "Live sync interrupted"}
            message={
              isOffline
                ? "Submissions resume once connectivity returns."
                : "Could not refresh live contribution counts."
            }
            onRetry={loadInvitation}
          />
        </div>
      )}

      <ObservatoryHud
        anchorText={`For ${capsule.recipientName}.`}
        unlockAt={capsule.unlockAt}
        serverTimeMs={capsule.serverTimeMs}
        onCountdownReached={() => {
          if (!capsule.isUnlocked) loadInvitation();
        }}
        onWordmarkClick={() => navigate("/")}
        hideControls={collectionDrawerOpen}
        customActionSlot={
          capsule.isUnlocked ? (
            <>
              <GlassActionButton
                size="lg"
                material="tinted"
                surface="hybrid"
                className="bg-[#181B24]/88 text-[#F1EFEA]"
                pendingLabel="Opening"
                successLabel="Open"
                onAction={() =>
                  new Promise<void>((resolve) => {
                    setCollectionDrawerOpen(true);
                    window.setTimeout(resolve, 260);
                  })
                }
              >
                Open Archive
              </GlassActionButton>
              {hasAnimatedReveal && (
                <GlassButton
                  size="lg"
                  material="tinted"
                  surface="hybrid"
                  className="bg-[#13161E]/85 text-[#F1EFEA]"
                  onClick={replayReveal}
                >
                  Replay
                </GlassButton>
              )}
            </>
          ) : (
            <GlassActionButton
              size="lg"
              material="tinted"
              surface="hybrid"
              className="bg-[#181B24]/88 text-[#F1EFEA]"
              resetKey={activeModal ?? "idle"}
              pendingLabel="Opening"
              successLabel="Open"
              onAction={() =>
                new Promise<void>((resolve) => {
                  openChamberContribution(
                    targetModalFromActive === "memory"
                      ? 1
                      : targetModalFromActive === "mystery"
                        ? 2
                        : 3,
                  );
                  window.setTimeout(resolve, 240);
                })
              }
            >
              {targetLabel}
            </GlassActionButton>
          )
        }
      />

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

      <StudioDrawer
        isOpen={collectionDrawerOpen && Boolean(collection)}
        title={`For ${capsule.recipientName} · 2027 Archive`}
        subtitle={`Curated by ${capsule.creatorName}`}
        onClose={() => setCollectionDrawerOpen(false)}
      >
        {collection && (
          <UnlockedCollectionViewer
            collection={collection}
            memoryPresentation={capsule.customization.memoryPresentation}
          />
        )}
      </StudioDrawer>
    </div>
  );
}
