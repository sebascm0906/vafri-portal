"use client";
import type { PortalAccess, PortalScope, PortalSession } from "./portal-api";

/**
 * One access per role over every company the person already has (owner 2026-11-28).
 * For these «shell» accesses the portal keeps the company selected in a tab of the page
 * shell; every screen sees the session as if the access were that company's, and every
 * same-origin call names the company in X-Vafri-Company (Odoo then uses that company's
 * own grant). «Almacén» (`warehouses:all`) keeps its own in-page tabs.
 */
// Sellers never pick or see a company (owner 2026-11-28: «son rutas de Fricciones»): Odoo chooses it
// from the load that departed, so `seller:all` sends no company header.
export const SHELL_UNIFIED = new Set(["management:all", "submanagement:all", "accounting:all"]);
export const COMPANY_EVENT = "vafri-company-changed";
const KEY = "vafri-unified-company";

export const isShellUnified = (a: PortalAccess | null | undefined): a is PortalAccess =>
  !!a && SHELL_UNIFIED.has(a.id) && (a.companies?.length ?? 0) > 1;

function stored(): Record<string, string> {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) || "{}") as Record<string, string>;
  } catch {
    return {};
  }
}
export function selectedCompany(a: PortalAccess): { id: string; name: string } {
  const companies = a.companies ?? [];
  const wanted = typeof window === "undefined" ? undefined : stored()[a.id];
  return companies.find((c) => c.id === wanted) ?? companies[0];
}
export function selectCompany(accessId: string, companyId: string) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ ...stored(), [accessId]: companyId }));
  } catch {
    /* private mode: the selection lasts until reload */
  }
  memory = { ...memory, [accessId]: companyId };
  window.dispatchEvent(new Event(COMPANY_EVENT));
}
/**
 * The scope every workspace sends back as `expectedScope`. Odoo compares it field by field
 * with {identityId, accessId, companyId}, so only the in-page unified «Almacén»
 * (`warehouses:all`, which reads several companies per screen) carries its company list.
 * A shell-unified access acts in exactly one company per call: listing every company here
 * made each action in its tabs fail with scope_mismatch (403) or invalid_request (422).
 */
export function workspaceScope(
  identityId: string | null | undefined,
  accessId: string | null | undefined,
  companyId: string | null | undefined,
  companies?: readonly { id: string; name: string }[],
): PortalScope | undefined {
  if (!identityId || !accessId || !companyId) return undefined;
  return companies?.length && !SHELL_UNIFIED.has(accessId)
    ? { identityId, accessId, companyId, companies }
    : { identityId, accessId, companyId };
}
let memory: Record<string, string> = {};
let headerCompany: string | null = null;

/** The session as the screens see it: a shell-unified access acts as the selected company. */
export function projectSession(session: PortalSession | null): PortalSession | null {
  const active = session?.activeAccess;
  if (!session || !isShellUnified(active)) {
    headerCompany = null;
    return session;
  }
  const wanted = memory[active.id];
  const company = active.companies!.find((c) => c.id === wanted) ?? selectedCompany(active);
  headerCompany = company.id;
  const projected = { ...active, companyId: company.id, companyName: company.name } as PortalAccess;
  return {
    ...session,
    activeAccess: projected,
    accesses: session.accesses.map((a) => (a.id === active.id ? projected : a)),
  };
}

function sameOrigin(input: RequestInfo | URL): boolean {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (url.startsWith("/")) return !url.startsWith("//");
  try {
    return new URL(url).origin === window.location.origin;
  } catch {
    return false;
  }
}
let installed = false;
export function installCompanyFetch() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  const original = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    if (!headerCompany || !sameOrigin(input)) return original(input, init);
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    if (!headers.has("X-Vafri-Company")) headers.set("X-Vafri-Company", headerCompany);
    return original(input, { ...init, headers });
  };
}
