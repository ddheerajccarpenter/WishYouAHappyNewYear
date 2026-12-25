import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { RELEASE_AT_ISO } from "../../shared/constants";
import { DEFAULT_CUSTOMIZATION } from "../../shared/customization";
import { fetchGreeting } from "../lib/api";
import type { ChamberIndex } from "../three/capsuleScene";
import { useThreeStage } from "../three/ThreeStageProvider";
import { CreateCapsuleDrawer } from "../components/CreateCapsuleDrawer";
import { ManageCapsuleDrawer } from "../components/ManageCapsuleDrawer";
import { ObservatoryHud } from "../components/ObservatoryHud";
import { OpenCapsuleModal } from "../components/OpenCapsuleModal";
import { RecoverCodeModal } from "../components/RecoverCodeModal";

export function LandingPage({
  initialDrawer = null,
  initialRecoveryCode = null,
}: {
  initialDrawer?: "create" | "manage" | null;
  initialRecoveryCode?: string | null;
}) {
  const navigate = useNavigate();
  const { setCapsuleCustomization, setActiveChamber, setExploded } = useThreeStage();

  const [serverTimeMs, setServerTimeMs] = useState<number | undefined>(undefined);
  const [releaseAt, setReleaseAt] = useState<string>(RELEASE_AT_ISO);

  const [openModalOpen, setOpenModalOpen] = useState(false);
  const [openIntentChamber, setOpenIntentChamber] = useState<ChamberIndex | null>(null);
  const [recoverModalOpen, setRecoverModalOpen] = useState(false);

  const [activeDrawer, setActiveDrawer] = useState<"create" | "manage" | null>(initialDrawer);
  const [createInitialStep, setCreateInitialStep] = useState<number>(0);
  const [manageRecoveryCode, setManageRecoveryCode] = useState<string | null>(initialRecoveryCode);

  useEffect(() => {
    setActiveDrawer(initialDrawer);
  }, [initialDrawer]);

  useEffect(() => {
    setManageRecoveryCode(initialRecoveryCode);
  }, [initialRecoveryCode]);

  useEffect(() => {
    document.title = "2027 CAPSULE · Some moments deserve to stay.";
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
        headline="Some moments deserve to stay."
        supportingLine="Seal two 2026 photos, a private note, and one wish until midnight."
        editionStamp="EDITION 26→27 · NO ACCOUNT"
        unlockAt={releaseAt}
        serverTimeMs={serverTimeMs}
        onWordmarkClick={closeActiveDrawer}
        onPrimaryAction={() => openCreateDrawer(0)}
        onOpenWithCode={() => {
          setOpenIntentChamber(null);
          setOpenModalOpen(true);
        }}
        onRecoverCode={() => setRecoverModalOpen(true)}
        onChamberAction={(chamberId) => openCreateDrawer(chamberId)}
        hideBottomZones={activeDrawer !== null}
      />

      <OpenCapsuleModal
        isOpen={openModalOpen}
        intentChamber={openIntentChamber}
        onClose={() => setOpenModalOpen(false)}
        onOpenInvitation={(token, openTab) => {
          const qs = openTab ? `?open=${openTab}` : "";
          navigate(`/c/${encodeURIComponent(token)}${qs}`);
        }}
        onOpenOwnerKey={(code) => openManageDrawer(code)}
        onSwitchToRecover={() => setRecoverModalOpen(true)}
      />

      <RecoverCodeModal
        isOpen={recoverModalOpen}
        onClose={() => setRecoverModalOpen(false)}
        onSubmitOwnerCode={(code) => openManageDrawer(code)}
        onOpenInviteToken={(token) => navigate(`/c/${encodeURIComponent(token)}`)}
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
