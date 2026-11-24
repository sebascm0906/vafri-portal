"use client";
import { useEffect, useState } from "react";

export function useConnection() {
  const [connected, setConnected] = useState(true);
  const [simulatedOffline, setSimulatedOffline] = useState(false);
  useEffect(() => {
    let live = true;
    const online = () => setConnected(true);
    const offline = () => setConnected(false);
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    queueMicrotask(() => {
      if (live) setConnected(navigator.onLine);
    });
    return () => {
      live = false;
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
    };
  }, []);
  return {
    online: connected && !simulatedOffline,
    simulatedOffline,
    toggleSimulation: () => setSimulatedOffline((value) => !value),
  };
}
