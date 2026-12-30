import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { RELEASE_AT_ISO } from "../../shared/constants";
import { DEFAULT_CUSTOMIZATION } from "../../shared/customization";
import { fetchGreeting } from "../lib/api";
import { getPreviewChamberContent } from "../lib/chamberContent";
import { computeCountdown } from "../lib/countdown";
import { useThreeStage } from "../three/ThreeStageProvider";
import { CapsuleAccessDialog } from "../components/CapsuleAccessDialog";
import { ChamberOverlays } from "../components/ChamberOverlays";
import { CreateCapsuleDrawer } from "../components/CreateCapsuleDrawer";
import { ManageCapsuleDrawer } from "../components/ManageCapsuleDrawer";
import { ObservatoryHud } from "../components/ObservatoryHud";

export function LandingPage({
  initialDrawer = null,
  initialRecoveryCode = null,
}: {
  initialDrawer?: "create" | "manage" | null;
  initialRecoveryCode?: string | null;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const {
    activeChamber,
    setCapsuleCustomization,
    setLiveBindings,
    setStageContent,
    setActiveChamber,
    setExploded,
    exitToOverview,
  } = useThreeStage();

  const [serverTimeMs, setServerTimeMs] = useState<number | undefined>(undefined);
  const [releaseAt, setReleaseAt] = useState<string>(RELEASE_AT_ISO);
  const [releaseReached, setReleaseReached] = useState<boolean>(
    () => computeCountdown(RELEASE_AT_ISO, 0).isReached,
  );

  const [accessOpen, setAccessOpen] = useState(false);
  const [activeDrawer, setActiveDrawer] = useState<"create" | "manage" | null>(initialDrawer);
  const [createInitialStep, setCreateInitialStep] = useState<number>(0);
  const [manageRecoveryCode, setManageRecoveryCode] = useState<string | null>(initialRecoveryCode);
  const [sealResetKey, setSealResetKey] = useState<number>(0);
  const [devAnchorText, setDevAnchorText] = useState<string | null>(null);

  const devDataParam = import.meta.env.DEV ? searchParams.get("data") : null;

  useEffect(() => {
    setActiveDrawer(initialDrawer);
  }, [initialDrawer]);

  useEffect(() => {
    setManageRecoveryCode(initialRecoveryCode);
  }, [initialRecoveryCode]);

  useEffect(() => {
    document.title = "2027 Capsule · Some moments stay.";
    if (activeDrawer) return;

    if (import.meta.env.DEV && devDataParam) {
      let active = true;
      import("../dev/breakUiFixtures").then(({ getBreakUiDataset, parseBreakUiMode }) => {
        if (!active) return;
        const ds = getBreakUiDataset(parseBreakUiMode(devDataParam));
        setDevAnchorText(`For ${ds.recipientName}.`);
        setCapsuleCustomization(DEFAULT_CUSTOMIZATION, true, false);
        setStageContent(ds.stageContent);
        setLiveBindings({
          photoUrls: ds.stageContent.photos.slice(0, 3).map((p) => p.url),
          noteHasText: ds.stageContent.notes.length > 0,
          wishHasText: ds.stageContent.wishes.length > 0,
        });
      });
      return () => {
        active = false;
      };
    }

    setDevAnchorText(null);
    const preview = getPreviewChamberContent();
    // Preview chambers stay sealed until Jan 1, 2027 00:00 IST; contributions remain open.
    setCapsuleCustomization(DEFAULT_CUSTOMIZATION, releaseReached, !releaseReached);
    setStageContent(preview);
    setLiveBindings({
      photoUrls: preview.photos.map((p) => p.url),
      noteHasText: false,
      wishHasText: false,
    });
  }, [
    activeDrawer,
    devDataParam,
    releaseReached,
    setCapsuleCustomization,
    setStageContent,
    setLiveBindings,
  ]);

  useEffect(() => {
    let active = true;
    fetchGreeting()
      .then((res) => {
        if (!active) return;
        setServerTimeMs(res.serverTimeMs);
        setReleaseAt(res.releaseAt);
        setReleaseReached(
          res.isGlobalNewYearReached ||
            computeCountdown(res.releaseAt, res.serverTimeMs - Date.now()).isReached,
        );
      })
      .catch(() => {
        // Fallback to static constants
      });
    return () => {
      active = false;
    };
  }, []);

  const handleCountdownReached = useCallback(() => {
    setReleaseReached(true);
  }, []);

  const closeActiveDrawer = () => {
    setActiveDrawer(null);
    setCreateInitialStep(0);
    setActiveChamber(null);
    setExploded(false);
    setSealResetKey((n) => n + 1);
    if (location.pathname === "/create" || location.pathname === "/manage") {
      navigate("/", { replace: true });
    }
  };

  const openCreateDrawer = (initialStep = 0) => {
    exitToOverview();
    setCreateInitialStep(initialStep);
    setActiveDrawer("create");
  };

  const openManageDrawer = (code: string | null = null) => {
    exitToOverview();
    setManageRecoveryCode(code);
    setActiveDrawer("manage");
  };

  return (
    <div className="observatory-page">
      <ObservatoryHud
        anchorText={devAnchorText ?? "Some moments stay."}
        unlockAt={releaseAt}
        serverTimeMs={serverTimeMs}
        onCountdownReached={handleCountdownReached}
        onWordmarkClick={() => {
          if (activeDrawer !== null) {
            closeActiveDrawer();
          } else {
            exitToOverview();
          }
        }}
        onPrimaryAction={() => openCreateDrawer(0)}
        onOpenAccess={() => setAccessOpen(true)}
        primaryLabel="Seal"
        sealResetKey={sealResetKey}
        hideControls={activeDrawer !== null}
        dimmed={accessOpen}
      />

      <ChamberOverlays disabled={activeDrawer !== null || accessOpen} />

      <CapsuleAccessDialog
        isOpen={accessOpen}
        intentChamber={activeChamber}
        onOpenChange={setAccessOpen}
        onOpenInvitation={(token, openTab) => {
          const qs = openTab ? `?open=${openTab}` : "";
          navigate(`/c/${encodeURIComponent(token)}${qs}`);
        }}
        onOpenOwnerKey={(code) => openManageDrawer(code)}
      />

      <CreateCapsuleDrawer
        isOpen={activeDrawer === "create"}
        initialStep={createInitialStep}
        onClose={closeActiveDrawer}
        onOpenOwnerConsole={(code) => openManageDrawer(code)}
      />

      <ManageCapsuleDrawer
        isOpen={activeDrawer === "manage"}
        initialCode={manageRecoveryCode}
        onClose={closeActiveDrawer}
      />
    </div>
  );
}
