export const portalRoles = {
  supply: {label: "Vendedor · Solicitudes", href: "/vendedor/solicitudes"},
  // Must equal what Odoo sends (vafri_seller_web_sale HREF); the landing page is chosen in entryDestination.
  seller: {label: "Vender", href: "/vendedor/ventas"},
  warehouse_view: { label: "Consulta de bodegas", href: "/bodegas" },
  warehouse: { label: "Almacén", href: "/almacen-operativo/index.html" },
  attention: { label: "Atención a Clientes", href: "/atencion" },
  management: { label: "Gerencia", href: "/gerencia" },
  submanagement: { label: "Subgerencia", href: "/subgerencia" },
  accounting: { label: "Facturación", href: "/contabilidad" },
  distributor: { label: "Distribuidores", href: "/distribuidores" },
} as const;
export type PortalRole = keyof typeof portalRoles;
export type PortalAccess = {id:string;companyName:string;label:string;href:string;available:boolean;companies?:{id:string;name:string}[]} & (
 {role:Exclude<PortalRole,'supply'>;companyId:string;companyIds?:string[];assignmentId?:never} |
 {role:'supply';companyId:null;companyIds:string[];assignmentId:number});
export type PortalSession = {
  identityId: string;
  name: string;
  identityKind: "employee" | "distributor";
  expiresAt: string;
  csrfToken: string;
  accesses: PortalAccess[];
  activeAccess: PortalAccess | null;
};
export class PortalError extends Error {
  constructor(
    public code: string,
    public status = 0,
    public retryAt = 0,
  ) {
    super(code);
  }
}
const record = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const text = (v: unknown): v is string => typeof v === "string" && v.length > 0;
export function parsePortalSession(value: unknown): PortalSession {
  const bad = () => {
    throw new PortalError("invalid_response");
  };
  if (
    !record(value) ||
    !["identityId", "name", "expiresAt", "csrfToken"].every((k) =>
      text(value[k]),
    ) ||
    !Number.isFinite(Date.parse(String(value.expiresAt))) ||
    !["employee", "distributor"].includes(String(value.identityKind)) ||
    !Array.isArray(value.accesses)
  )
    return bad();
  const check = (a: unknown): a is PortalAccess =>
    record(a) &&
    ["id", "companyName", "label"].every((k) => text(a[k])) &&
    (a.role === "supply" ? a.companyId === null && Number.isSafeInteger(a.assignmentId) && Number(a.assignmentId)>0 && a.id === `supply:${a.assignmentId}` && Array.isArray(a.companyIds) && a.companyIds.length>0 && a.companyIds.every(x=>typeof x === "string" && /^[1-9][0-9]*$/.test(x)) && new Set(a.companyIds).size===a.companyIds.length : text(a.companyId)) &&
    typeof a.available === "boolean" &&
    typeof a.role === "string" &&
    Object.hasOwn(portalRoles, a.role) &&
    (a.href === portalRoles[a.role as PortalRole].href ||
      (a.role === "seller" && a.href === "/vendedor")) &&
    (value.identityKind === "distributor"
      ? a.role === "distributor"
      : a.role !== "distributor");
  if (
    !value.accesses.every(check) ||
    new Set(value.accesses.map((a) => a.id)).size !== value.accesses.length
  )
    return bad();
  if (value.activeAccess !== null) {
    if (!check(value.activeAccess)) return bad();
    const selected = value.activeAccess;
    const member = value.accesses.find((a) => a.id === selected.id);
    if (
      !member ||
      Object.keys(member).some(
        (k) =>
          JSON.stringify(member[k as keyof PortalAccess]) !== JSON.stringify(selected[k as keyof PortalAccess]),
      )
    )
      return bad();
  }
  return value as PortalSession;
}
// 08/12: Odoo held a company lock for 16 min and the session check never answered, leaving
// «Verificando acceso…» on screen. Give up after this and say so instead of waiting forever.
export const SESSION_TIMEOUT_MS = 20_000;
export class PortalApi {
  session: PortalSession | null = null;
  private generation = 0;
  private async request(
    path: string,
    method = "GET",
    body?: unknown,
    activity = false,
  ): Promise<PortalSession | null> {
    const generation = ++this.generation;
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (method !== "GET" && this.session)
      headers["X-Vafri-CSRF"] = this.session.csrfToken;
    // Only an explicit user-activity ping slides the idle expiry; background checks do not.
    if (activity) headers["X-Vafri-Activity"] = "1";
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), SESSION_TIMEOUT_MS);
    let response: Response;
    try {
      response = await fetch(`/portal/session${path}`, {
        method,
        headers,
        credentials: "same-origin",
        cache: "no-store",
        signal: controller.signal,
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
    } catch (e) {
      if (controller.signal.aborted) throw new PortalError("timeout", 0);
      throw e;
    } finally {
      clearTimeout(timer);
    }
    if (generation !== this.generation) throw new PortalError("stale_response");
    if (response.status === 429) {
      const retryAfter = response.headers.get("Retry-After");
      const retryAt = retryAfter && /^\d+$/.test(retryAfter)
        ? Date.now() + Number(retryAfter) * 1000
        : Date.parse(retryAfter ?? "");
      throw new PortalError("rate_limited", 429, Math.max(Date.now() + 60_000, retryAt || 0));
    }
    const data = response.status === 204 ? null : await response.json();
    if (generation !== this.generation) throw new PortalError("stale_response");
    if (!response.ok) {
      if (response.status === 401 || response.status === 403)
        this.session = null;
      if (method === "DELETE" && response.status === 401) return null;
      throw new PortalError(
        data?.code || "service_unavailable",
        response.status,
      );
    }
    if (method === "DELETE") {
      this.session = null;
      return null;
    }
    try {
      this.session = parsePortalSession(data);
    } catch (e) {
      this.session = null;
      throw e;
    }
    if (Date.parse(this.session.expiresAt) <= Date.now()) {
      this.session = null;
      throw new PortalError("unauthenticated", 401);
    }
    return this.session;
  }
  async restore(activity = false) {
    return (await this.request("", "GET", undefined, activity))!;
  }
  async login(employeeNumber: string, pin: string) {
    return (await this.request("", "POST", { employeeNumber, pin }))!;
  }
  async select(accessId: string) {
    if (!this.session?.accesses.some((a) => a.id === accessId))
      throw new PortalError("forbidden", 403);
    return (await this.request("/select", "POST", { accessId }))!;
  }
  async logout() {
    await this.request("", "DELETE");
  }
}
export type PortalScope = {
  identityId: string;
  accessId: string;
  companyId: string;
  /** Unified «Almacén» only: the companies it covers (each call names one). */
  companies?: readonly {id: string; name: string}[];
};
// Recover only reads of a rejected child cookie. Never pass an operational mutation.
export async function recoverOperationalSession<T>(
  role: PortalRole,
  restore: () => Promise<T>,
  expected?: PortalScope,
): Promise<T> {
  const checked = async () => {
    const value = await restore();
    if (
      expected &&
      (!record(value) ||
        value.companyId !== expected.companyId ||
        value.portalIdentityId !== expected.identityId ||
        value.portalAccessId !== expected.accessId)
    )
      throw new PortalError("scope_mismatch");
    return value;
  };
  try {
    return await checked();
  } catch (error) {
    if (!record(error) || ![401, 403].includes(Number(error.status)))
      throw error;
    const api = new PortalApi();
    const root = await api.restore();
    if (root.activeAccess?.role !== role)
      throw new PortalError("forbidden", 403);
    if (
      expected &&
      (root.identityId !== expected.identityId ||
        root.activeAccess.id !== expected.accessId ||
        root.activeAccess.companyId !== expected.companyId)
    )
      throw new PortalError("scope_mismatch");
    await api.select(root.activeAccess.id);
    return checked();
  }
}
