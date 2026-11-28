"use client";
import { useEffect, useRef, useState } from "react";
import type { PortalRole, PortalSession } from "./portal-api";
import type { usePortalSession } from "./use-portal-session";

/**
 * One «Vendedor» access (owner 2026-11-28: «juntar las vistas de vendedor todo en un acceso»).
 * Odoo keeps the seller's two accesses exactly as they are — «Vender» (`seller:all` or one
 * company) and «Solicitar mercancía» (`supply:<assignment>`), each with its own permissions.
 * The portal shows one card and one menu, and switches the session's active access when the
 * seller moves between sections. Nobody gains anything: only accesses the person already has
 * are ever selected.
 */
const PAIR = new Set<PortalRole>(["seller", "supply"]);

export const hasRole = (session: PortalSession | null | undefined, role: PortalRole) =>
  !!session?.accesses.some((a) => a.role === role);

/** True when the person has both halves, so the portal presents them as one «Vendedor». */
export const isCombinedSeller = (session: PortalSession | null | undefined) =>
  hasRole(session, "seller") && hasRole(session, "supply");

/** The access to switch to for this section, or null when no switch applies. */
export function sellerSwitchTarget(session: PortalSession | null | undefined, role: PortalRole): string | null {
  if (!session || !PAIR.has(role)) return null;
  const active = session.activeAccess?.role;
  if (active === role || !active || !PAIR.has(active)) return null;
  const pick =
    role === "seller"
      ? (session.accesses.find((a) => a.id === "seller:all") ?? session.accesses.find((a) => a.role === "seller"))
      : session.accesses.find((a) => a.role === "supply");
  return pick?.id ?? null;
}

/**
 * Switches once per screen mount to the access this section needs. Returns true while the
 * switch is pending, so the screen waits instead of flashing «Selecciona un acceso».
 * It does not broadcast the change: another open tab notices on its next check and shows
 * its own «Volver» link instead of switching back (no ping-pong between tabs).
 */
export function useSellerSwitch(role: PortalRole, state: ReturnType<typeof usePortalSession>): boolean {
  const { api, session, setSession, loading, busyRef } = state;
  const tried = useRef(false);
  const [switching, setSwitching] = useState(false);
  const target = loading ? null : sellerSwitchTarget(session, role);
  useEffect(() => {
    if (!target || tried.current || busyRef.current) return;
    tried.current = true;
    busyRef.current = true;
    setSwitching(true);
    api
      .select(target)
      .then((value) => setSession(value))
      .catch(() => {
        /* The screen falls back to its «Ir al acceso único» message. */
      })
      .finally(() => {
        busyRef.current = false;
        setSwitching(false);
      });
  }, [target, api, setSession, busyRef]);
  return switching || (!!target && !tried.current);
}
