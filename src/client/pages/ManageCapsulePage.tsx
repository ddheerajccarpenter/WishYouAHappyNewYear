import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { LandingPage } from "./LandingPage";

export function ManageCapsulePage() {
  const [searchParams] = useSearchParams();
  const initialCode = searchParams.get("code");

  useEffect(() => {
    document.title = "Owner Capsule Management · 2027 Capsule";
  }, []);

  return <LandingPage initialDrawer="manage" initialRecoveryCode={initialCode} />;
}
