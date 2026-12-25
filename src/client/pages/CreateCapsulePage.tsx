import { useEffect } from "react";
import { LandingPage } from "./LandingPage";

export function CreateCapsulePage() {
  useEffect(() => {
    document.title = "Create 2027 Capsule · Digital Time Capsule";
  }, []);

  return <LandingPage initialDrawer="create" />;
}
