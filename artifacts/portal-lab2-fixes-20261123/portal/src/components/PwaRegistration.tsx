"use client";
import { useEffect, useState } from "react";

export function PwaRegistration() {
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    if (
      process.env.NODE_ENV !== "production" ||
      !("serviceWorker" in navigator)
    )
      return;
    let live = true;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      if (live) setUnavailable(true);
    });
    return () => {
      live = false;
    };
  }, []);
  return unavailable ? (
    <p role="status">
      La instalación sin conexión no está disponible. Puedes usar el portal en
      el navegador.
    </p>
  ) : null;
}
