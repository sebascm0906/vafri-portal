import { parsePortalSession, type PortalScope } from "@/auth/portal-api";
export type FiscalChoice = { requiresInvoice: boolean; entityId: string };
export type DistributorRequest = {
  id: string;
  name: string;
  createdAt: string;
  region: string;
  revision: number;
  cutoff: string | null;
  timeZone: string;
  cutoffReached: boolean;
  /** `unit` is null on older lines captured without one: never assumed to be pieces. */
  lines: { code: string; description: string; quantity: number; unit?: string | null }[];
  confirmation: FiscalChoice | null;
  audit: {
    id: string;
    actorName: string;
    timestamp: string;
    previous: FiscalChoice | null;
    next: FiscalChoice;
  }[];
};
export type DistributorWorkspace = {
  scope: PortalScope;
  account: { id: string; name: string };
  serverNow: string;
  entities: { id: string; name: string }[];
  requests: DistributorRequest[];
  /** Absent while Odoo does not accept new requests from the portal. */
  ordering?: Ordering;
};
export type Ordering = {
  maxLines: number;
  maxQuantity: number;
  period: { region: string; cutoff: string; timeZone: string } | null;
};
export type CatalogItem = {
  id: string;
  code: string;
  name: string;
  brand: string;
  formula: string;
  fmsi: string;
  unit: string;
  requestClass: "special" | "miscellaneous";
};
export type CatalogPage = { items: CatalogItem[]; nextOffset: number | null };
export type Submission = {
  requestId: string;
  lines: { productId: string; quantity: number }[];
};
export type Submitted = DistributorWorkspace & { created: string[] };
export class DistributorError extends Error {
  constructor(
    public code: string,
    public status = 0,
    /** Products the server refused, when it names them. */
    public productIds: string[] = [],
  ) {
    super(code);
  }
}
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const text = (v: unknown): v is string => typeof v === "string" && v.length > 0;
const date = (v: unknown) => text(v) && Number.isFinite(Date.parse(v));
const entity = (v: unknown) => object(v) && text(v.id) && text(v.name);
const choice = (v: unknown) =>
  object(v) && typeof v.requiresInvoice === "boolean" && text(v.entityId);
const sameScope = (a: PortalScope, b: PortalScope) =>
  a.identityId === b.identityId &&
  a.accessId === b.accessId &&
  a.companyId === b.companyId;
const validZone = (zone: unknown) => {
  try {
    new Intl.DateTimeFormat("es-MX", { timeZone: String(zone) });
    return text(zone);
  } catch {
    return false;
  }
};
const validOrdering = (v: unknown) =>
  object(v) &&
  Number.isSafeInteger(v.maxLines) &&
  Number.isSafeInteger(v.maxQuantity) &&
  (v.period === null ||
    (object(v.period) &&
      typeof v.period.region === "string" &&
      date(v.period.cutoff) &&
      validZone(v.period.timeZone)));
function parseCatalog(value: unknown, scope: PortalScope): CatalogPage {
  if (
    !object(value) ||
    !object(value.scope) ||
    !sameScope(value.scope as PortalScope, scope) ||
    !Array.isArray(value.items) ||
    !value.items.every(
      (i) =>
        object(i) &&
        [i.id, i.code, i.name, i.unit].every(text) &&
        [i.brand, i.formula, i.fmsi].every((v) => typeof v === "string") &&
        ["special", "miscellaneous"].includes(String(i.requestClass)),
    ) ||
    (value.nextOffset !== null && !Number.isSafeInteger(value.nextOffset))
  )
    throw new DistributorError("invalid_response");
  return value as CatalogPage;
}
function parseSubmitted(value: unknown, scope: PortalScope): Submitted {
  const view = parseWorkspace(value, scope) as Submitted;
  if (
    !Array.isArray(view.created) ||
    !view.created.length ||
    !view.created.every((id) => view.requests.some((row) => row.id === id))
  )
    throw new DistributorError("invalid_response");
  return view;
}
function parseWorkspace(
  value: unknown,
  scope: PortalScope,
): DistributorWorkspace {
  const bad = () => {
    throw new DistributorError("invalid_response");
  };
  if (
    !object(value) ||
    !object(value.scope) ||
    !sameScope(value.scope as PortalScope, scope) ||
    !entity(value.account) ||
    !date(value.serverNow) ||
    !Array.isArray(value.entities) ||
    !value.entities.every(entity) ||
    !Array.isArray(value.requests) ||
    (value.ordering !== undefined && !validOrdering(value.ordering))
  )
    return bad();
  for (const row of value.requests) {
    if (
      !object(row) ||
      ![row.id, row.name, row.timeZone].every(text) ||
      typeof row.region !== "string" ||
      !date(row.createdAt) ||
      !Number.isSafeInteger(row.revision) ||
      Number(row.revision) < 1 ||
      (row.cutoff !== null && !date(row.cutoff)) ||
      typeof row.cutoffReached !== "boolean" ||
      !Array.isArray(row.lines) ||
      !row.lines.every(
        (l) =>
          object(l) &&
          typeof l.code === "string" &&
          text(l.description) &&
          typeof l.quantity === "number" &&
          Number.isFinite(l.quantity) &&
          l.quantity > 0 &&
          (l.unit === undefined || l.unit === null || text(l.unit)),
      ) ||
      (row.confirmation !== null && !choice(row.confirmation)) ||
      !Array.isArray(row.audit) ||
      !row.audit.every(
        (a) =>
          object(a) &&
          text(a.id) &&
          text(a.actorName) &&
          date(a.timestamp) &&
          (a.previous === null || choice(a.previous)) &&
          choice(a.next),
      )
    )
      return bad();
    if (!validZone(row.timeZone)) return bad();
  }
  return value as DistributorWorkspace;
}
export class DistributorApi {
  private generation = 0;
  private disposed = false;
  constructor(readonly scope: PortalScope) {}
  dispose() {
    this.disposed = true;
    this.generation++;
  }
  private async request<T extends DistributorWorkspace>(
    path: string,
    parse: (value: unknown, scope: PortalScope) => T,
    body?: object,
  ) {
    if (this.disposed) throw new DistributorError("stale_response");
    const version = ++this.generation;
    const current = () => {
      if (this.disposed || version !== this.generation)
        throw new DistributorError("stale_response");
    };
    let sent = false;
    try {
      const sessionResponse = await fetch("/portal/session", {
        credentials: "same-origin",
        cache: "no-store",
      });
      current();
      if (!sessionResponse.ok)
        throw new DistributorError("unauthenticated", sessionResponse.status);
      const session = parsePortalSession(await sessionResponse.json());
      current();
      const access = session.activeAccess;
      if (
        !access ||
        access.role !== "distributor" ||
        session.identityKind !== "distributor" ||
        !sameScope(
          {
            identityId: session.identityId,
            accessId: access.id,
            companyId: access.companyId,
          },
          this.scope,
        ) ||
        Date.parse(session.expiresAt) <= Date.now()
      )
        throw new DistributorError("unauthenticated", 401);
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (body) headers["X-Vafri-CSRF"] = session.csrfToken;
      sent = !!body;
      const response = await fetch("/distributor" + path, {
        method: body ? "POST" : "GET",
        credentials: "same-origin",
        cache: "no-store",
        headers,
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      current();
      if (!response.ok) {
        let productIds: string[] = [];
        let code =
          response.status === 401
            ? "unauthenticated"
            : response.status === 403
              ? "forbidden"
              : "server_error";
        try {
          const error = await response.json();
          if (object(error) && text(error.code)) code = error.code;
          if (object(error) && object(error.detail) && Array.isArray(error.detail.productIds))
            productIds = error.detail.productIds.filter(text);
        } catch {}
        throw new DistributorError(code, response.status, productIds);
      }
      const result = parse(await response.json(), this.scope);
      current();
      return result;
    } catch (error) {
      current();
      if (error instanceof DistributorError) throw error;
      throw new DistributorError(sent ? "uncertain" : "connection_error");
    }
  }
  read() {
    return this.request("/workspace", parseWorkspace);
  }
  confirm(
    id: string,
    revision: number,
    requiresInvoice: boolean,
    entityId: string,
  ) {
    if (
      !/^\d+$/.test(id) ||
      !Number.isSafeInteger(revision) ||
      revision < 1 ||
      typeof requiresInvoice !== "boolean" ||
      !text(entityId)
    )
      return Promise.reject(new DistributorError("invalid_request"));
    return this.request(`/requests/${id}/confirmation`, parseWorkspace, {
      revision,
      requiresInvoice,
      entityId,
    });
  }
  submit(submission: Submission) {
    return this.request("/requests", parseSubmitted, submission);
  }
  /** Read only: the answer names its own access, so it needs no session check and never cancels another call. */
  async catalog(query: string, offset = 0, signal?: AbortSignal) {
    if (this.disposed) throw new DistributorError("stale_response");
    try {
      const response = await fetch(
        "/distributor/catalog?" +
          new URLSearchParams({ query: query.trim(), offset: String(offset) }),
        { credentials: "same-origin", cache: "no-store", signal },
      );
      if (!response.ok)
        throw new DistributorError(
          response.status === 401
            ? "unauthenticated"
            : response.status === 403
              ? "forbidden"
              : "server_error",
          response.status,
        );
      const page = parseCatalog(await response.json(), this.scope);
      if (this.disposed) throw new DistributorError("stale_response");
      return page;
    } catch (error) {
      if (this.disposed || signal?.aborted)
        throw new DistributorError("stale_response");
      if (error instanceof DistributorError) throw error;
      throw new DistributorError("connection_error");
    }
  }
}
