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
  lines: { code: string; description: string; quantity: number }[];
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
};
export class DistributorError extends Error {
  constructor(
    public code: string,
    public status = 0,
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
    !Array.isArray(value.requests)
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
          l.quantity > 0,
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
    try {
      new Intl.DateTimeFormat("es-MX", { timeZone: String(row.timeZone) });
    } catch {
      return bad();
    }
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
  private async request(
    path: string,
    body?: { revision: number; requiresInvoice: boolean; entityId: string },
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
        let code =
          response.status === 401
            ? "unauthenticated"
            : response.status === 403
              ? "forbidden"
              : "server_error";
        try {
          const error = await response.json();
          if (object(error) && text(error.code)) code = error.code;
        } catch {}
        throw new DistributorError(code, response.status);
      }
      const result = parseWorkspace(await response.json(), this.scope);
      current();
      return result;
    } catch (error) {
      current();
      if (error instanceof DistributorError) throw error;
      throw new DistributorError(sent ? "uncertain" : "connection_error");
    }
  }
  read() {
    return this.request("/workspace");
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
    return this.request(`/requests/${id}/confirmation`, {
      revision,
      requiresInvoice,
      entityId,
    });
  }
}
