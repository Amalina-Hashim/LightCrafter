import { useContext } from "react";
import Header from "@/components/Header";
import LightDisplay from "@/components/LightDisplay";
import ControlPanel from "@/components/ControlPanel";
import { LightContext } from "@/context/LightContext";
import useWakeLock from "@/hooks/useWakeLock";

export default function Home() {
  const { isLightOn } = useContext(LightContext);
  
  // Keep screen awake when light is on
  useWakeLock(isLightOn);

  return (
    <div className="font-sans bg-dark text-light min-h-screen flex flex-col select-none">
      <div className="flex flex-col h-screen relative overflow-hidden">
        <Header />
        <LightDisplay />
        <ControlPanel />
      </div>
    </div>
  );
}
