"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PortalApi, PortalError, type PortalSession } from "./portal-api";
import { COMPANY_EVENT, installCompanyFetch, projectSession } from "./company-scope";
export const ACCESS_EVENT = "vafri-access-changed";
let backgroundRetryAt = 0;
const busyMessage = "Odoo está recibiendo demasiadas solicitudes. Espera un momento e intenta de nuevo.";
const slowMessage = "Odoo está tardando en responder. Espera un momento y vuelve a cargar la página.";
const unverified = (e: unknown) =>
  e instanceof PortalError && e.code === "timeout"
    ? slowMessage
    : "No se pudo verificar el acceso. Revisa tu conexión e intenta nuevamente.";

function deferBackgroundCheck(error: unknown) {
  if (!(error instanceof PortalError) || error.status !== 429) return false;
  backgroundRetryAt = Math.max(backgroundRetryAt, error.retryAt);
  return true;
}
export function announceAccessChange() {
  window.dispatchEvent(new Event(ACCESS_EVENT));
  if (typeof BroadcastChannel !== "undefined") {
    const channel = new BroadcastChannel(ACCESS_EVENT);
    channel.postMessage("invalidate");
    channel.close();
  }
}
export function usePortalSession() {
  const [api] = useState(() => new PortalApi());
  const [raw, setSession] = useState<PortalSession | null>(null);
  const [companyTick, setCompanyTick] = useState(0);
  installCompanyFetch();
  useEffect(() => {
    const changed = () => setCompanyTick((n) => n + 1);
    window.addEventListener(COMPANY_EVENT, changed);
    return () => window.removeEventListener(COMPANY_EVENT, changed);
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const session = useMemo(() => projectSession(raw), [raw, companyTick]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const initial = useRef<Promise<PortalSession> | null>(null);
  const busyRef = useRef(false);
  const restore = useCallback(async () => {
    try {
      const value = await api.restore();
      setSession(value);
      setError("");
    } catch (e) {
      if (deferBackgroundCheck(e)) {
        if (!api.session) setError(busyMessage);
        return;
      }
      if (e instanceof PortalError && e.code === "stale_response") return;
      const lost =
        e instanceof PortalError && (e.status === 401 || e.status === 403);
      // Background checks never tear down an open screen on a transient failure
      // (Odoo restarting workers, a 502 page, a network blip): keep working and
      // let the next check confirm. Only a real loss of session closes it.
      if (!lost && api.session) return;
      setSession(null);
      if (lost) setError("");
      else setError(unverified(e));
    } finally {
      setLoading(false);
    }
  }, [api]);
  useEffect(() => {
    let active = true;
    const promise = initial.current ?? (initial.current = api.restore());
    promise
      .then((value) => {
        if (active) setSession(value);
      })
      .catch((e) => {
        if (deferBackgroundCheck(e)) {
          if (active) setError(busyMessage);
          return;
        }
        if (
          active &&
          !(
            e instanceof PortalError &&
            (e.status === 401 || e.code === "stale_response")
          )
        )
          setError(unverified(e));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    const check = () => {
      if (!busyRef.current && Date.now() >= backgroundRetryAt) void restore();
    };
    // Another tab changed access: re-check in the background. A different access
    // remounts the workspace through its scope key; a logout ends it with 401.
    const invalidate = check;
    const channel =
      typeof BroadcastChannel !== "undefined"
        ? new BroadcastChannel(ACCESS_EVENT)
        : null;
    if (channel) channel.onmessage = invalidate;
    window.addEventListener("focus", check);
    window.addEventListener("pageshow", check);
    window.addEventListener(ACCESS_EVENT, invalidate);
    const timer = setInterval(() => {
      if (api.session && !document.hidden) check();
    }, 15000);
    return () => {
      active = false;
      clearInterval(timer);
      channel?.close();
      window.removeEventListener("focus", check);
      window.removeEventListener("pageshow", check);
      window.removeEventListener(ACCESS_EVENT, invalidate);
    };
  }, [api, restore]);
  useEffect(() => {
    if (!session) return;
    const timer = setTimeout(
      () => {
        api.session = null;
        setSession(null);
        setError("La sesión venció. Ingresa nuevamente.");
      },
      Math.max(
        0,
        Math.min(Date.parse(session.expiresAt) - Date.now(), 2147483647),
      ),
    );
    return () => clearTimeout(timer);
  }, [api, session]);
  return {
    api,
    session,
    setSession,
    loading,
    error,
    setError,
    busyRef,
    restore,
  };
}
