"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { PortalApi, PortalSession } from "./portal-api";

/** Server slides the 30-minute idle expiry only on real use; background checks never keep a session alive. */
export const ACTIVITY_PING_MS = 60_000;
export const WARNING_MS = 120_000;
const ACTIVITY_EVENTS = ["pointerdown", "keydown", "wheel", "touchstart"] as const;

export function useSessionKeeper(api: PortalApi, session: PortalSession | null, setSession: (value: PortalSession | null) => void) {
  const last = useRef(0);
  const inflight = useRef(false);
  const [now, setNow] = useState(() => Date.now());
  const ping = useCallback(async (force = false) => {
    if (!session || inflight.current) return;
    if (!force && Date.now() - last.current < ACTIVITY_PING_MS) return;
    inflight.current = true;
    last.current = Date.now();
    try {
      setSession(await api.restore(true));
    } catch {
      // The regular session check reports expiry or loss of access.
    } finally {
      inflight.current = false;
      setNow(Date.now());
    }
  }, [api, session, setSession]);
  useEffect(() => {
    if (!session) return;
    const onActivity = () => void ping();
    for (const name of ACTIVITY_EVENTS) window.addEventListener(name, onActivity, { passive: true });
    window.addEventListener("scroll", onActivity, { passive: true, capture: true });
    const tick = setInterval(() => setNow(Date.now()), 15_000);
    // Exact updates when the warning window opens and when the session expires.
    const left = Date.parse(session.expiresAt) - Date.now();
    const marks = [left - WARNING_MS, left].filter((ms) => ms > 0).map((ms) => setTimeout(() => setNow(Date.now()), Math.min(ms, 2147483647)));
    return () => {
      marks.forEach(clearTimeout);
      for (const name of ACTIVITY_EVENTS) window.removeEventListener(name, onActivity);
      window.removeEventListener("scroll", onActivity, { capture: true });
      clearInterval(tick);
    };
  }, [session, ping]);
  const remaining = session ? Date.parse(session.expiresAt) - now : Number.POSITIVE_INFINITY;
  // Only before expiry: once expired the regular session check ends the session.
  return { warning: !!session && remaining > 0 && remaining <= WARNING_MS, remaining, keepAlive: () => void ping(true) };
}

export function SessionExpiryNotice({ warning, remaining, keepAlive }: ReturnType<typeof useSessionKeeper>) {
  if (!warning) return null;
  const minutes = Math.max(1, Math.ceil(remaining / 60_000));
  return (
    <div role="alert" style={{ position: "fixed", left: 16, right: 16, bottom: 16, zIndex: 50, maxWidth: 560, margin: "0 auto", display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap", padding: "14px 18px", background: "#ffffff", color: "#152b50", border: "1px solid #b7c8e1", borderLeft: "6px solid #22409a", borderRadius: 10, boxShadow: "0 10px 30px #152b5026" }}>
      <span style={{ flex: "1 1 240px" }}>Tu sesión se cerrará por inactividad en {minutes} {minutes === 1 ? "minuto" : "minutos"}.</span>
      <button type="button" onClick={keepAlive} style={{ minHeight: 44, padding: "0 18px", border: 0, borderRadius: 8, background: "#22409a", color: "#ffffff", font: "inherit", fontWeight: 700, cursor: "pointer" }}>Seguir conectado</button>
    </div>
  );
}
