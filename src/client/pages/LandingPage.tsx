import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { RELEASE_AT_ISO } from "../../shared/constants";
import { DEFAULT_CUSTOMIZATION } from "../../shared/customization";
import { fetchGreeting } from "../lib/api";
import { useThreeStage } from "../three/ThreeStageProvider";
import { CapsuleAccessDialog } from "../components/CapsuleAccessDialog";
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
  const { activeChamber, setCapsuleCustomization, setActiveChamber, setExploded } = useThreeStage();

  const [serverTimeMs, setServerTimeMs] = useState<number | undefined>(undefined);
  const [releaseAt, setReleaseAt] = useState<string>(RELEASE_AT_ISO);

  const [accessOpen, setAccessOpen] = useState(false);
  const [activeDrawer, setActiveDrawer] = useState<"create" | "manage" | null>(initialDrawer);
  const [createInitialStep, setCreateInitialStep] = useState<number>(0);
  const [manageRecoveryCode, setManageRecoveryCode] = useState<string | null>(initialRecoveryCode);
  const [sealResetKey, setSealResetKey] = useState<number>(0);

  useEffect(() => {
    setActiveDrawer(initialDrawer);
  }, [initialDrawer]);

  useEffect(() => {
    setManageRecoveryCode(initialRecoveryCode);
  }, [initialRecoveryCode]);

  useEffect(() => {
    document.title = "2027 Capsule · Some moments stay.";
    if (!activeDrawer) {
      setCapsuleCustomization(DEFAULT_CUSTOMIZATION, false);
    }
  }, [activeDrawer, setCapsuleCustomization]);

  useEffect(() => {
    let active = true;
    fetchGreeting()
      .then((res) => {
        if (!active) return;
        setServerTimeMs(res.serverTimeMs);
        setReleaseAt(res.releaseAt);
      })
      .catch(() => {
        // Fallback to static constants
      });
    return () => {
      active = false;
    };
  }, []);

  const closeActiveDrawer = () => {
    setActiveDrawer(null);
    setCreateInitialStep(0);
    setActiveChamber(null);
    setExploded(false);
    setSealResetKey((n) => n + 1);
    if (window.location.pathname === "/create" || window.location.pathname === "/manage") {
      navigate("/", { replace: true });
    }
  };

  const openCreateDrawer = (initialStep = 0) => {
    setCreateInitialStep(initialStep);
    setActiveDrawer("create");
  };

  const openManageDrawer = (code: string | null = null) => {
    setManageRecoveryCode(code);
    setActiveDrawer("manage");
  };

  return (
    <div className="observatory-page">
      <ObservatoryHud
        anchorText="Some moments stay."
        unlockAt={releaseAt}
        serverTimeMs={serverTimeMs}
        onWordmarkClick={closeActiveDrawer}
        onPrimaryAction={() => openCreateDrawer(0)}
        onOpenAccess={() => setAccessOpen(true)}
        primaryLabel="Seal"
        sealResetKey={sealResetKey}
        hideControls={activeDrawer !== null}
      />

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
