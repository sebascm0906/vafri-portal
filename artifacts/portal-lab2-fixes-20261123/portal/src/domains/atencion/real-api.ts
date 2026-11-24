export type AttentionSession = {
  employeeId: string;
  deviceId: string;
  employeeNumber: string;
  name: string;
  companyId: string;
  role: "attention";
  expiresAt: string;
  csrfToken: string;
};
export type Application = {
  id: string;
  revision: number;
  state: "received" | "approved" | "returned" | "superseded";
  requestingCompanyId: string;
  requesterId: string;
  routeId: string;
  receivedAt: string;
  reason: string;
  partnerId?: string;
  previousApplicationId?: string;
  supersededById?: string;
  payload: {
    businessName: string;
    contactName: string;
    phone: string;
    address: string;
    routeNotes: string;
  };
};
export type Contact = {
  id: string;
  name: string;
  address: string;
  phone?: string;
};
export type WeeklyRoute = {
  companyId: string;
  id: string;
  name: string;
  sellerName: string;
  startDate: string;
  endDate: string;
  revision: number;
  stops: {
    id: string;
    customerName: string;
    scheduledDate: string;
    kind: string;
    sequence: number;
  }[];
};
export type VisitIntent = {
  id: string;
  expectedRevision: number;
  customerId: string;
  scheduledDate: string;
  reason: string;
};
export class AttentionError extends Error {
  constructor(
    public code: string,
    public status = 0,
  ) {
    super(code);
  }
}
export class AttentionApi {
  session: AttentionSession | null = null;
  async request<T>(path: string, method = "GET", body?: unknown): Promise<T> {
    if (typeof navigator !== "undefined" && !navigator.onLine)
      throw new AttentionError("offline");
    if (method !== "GET" && path !== "/session" && !this.session)
      throw new AttentionError("unauthenticated", 401);
    let captured = this.session;
    // The server slides expiry on activity; confirm before treating a locally stale expiry as final.
    if (path !== "/session" && captured && Date.parse(captured.expiresAt) <= Date.now()) {
      try {
        await this.checkSession();
        captured = this.session;
      } catch {
        this.session = null;
        throw new AttentionError("unauthenticated", 401);
      }
    }
    if (
      path !== "/session" &&
      (!captured || Date.parse(captured.expiresAt) <= Date.now())
    ) {
      this.session = null;
      throw new AttentionError("unauthenticated", 401);
    }
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (method !== "GET" && this.session)
      headers["X-Vafri-CSRF"] = this.session.csrfToken;
    const response = await fetch(`/attention${path}`, {
      method,
      headers,
      credentials: "same-origin",
      cache: "no-store",
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    let data;
    try { data = response.status === 204 ? null : await response.json(); }
    catch {
      if(response.status === 401 || response.status === 403) {
        this.session = null;
        throw new AttentionError(response.status === 401 ? "unauthenticated" : "forbidden", response.status);
      }
      throw new AttentionError("service_unavailable", response.status);
    }
    if (path !== "/session" && this.session !== captured)
      throw new AttentionError("stale_response");
    if (!response.ok) {
      if (response.status === 401 || response.status === 403)
        this.session = null;
      throw new AttentionError(
        data?.code || "service_unavailable",
        response.status,
      );
    }
    if (path !== "/session") this.validateProjection(path, data, captured!);
    return data;
  }
  private validateProjection(
    path: string,
    data: unknown,
    captured: AttentionSession,
  ) {
    const record = (v: unknown): v is Record<string, unknown> =>
      !!v && typeof v === "object" && !Array.isArray(v);
    const text = (v: unknown) => typeof v === "string";
    const application = (v: unknown) =>
      record(v) &&
      v.requestingCompanyId === captured.companyId &&
      text(v.id) &&
      text(v.requesterId) &&
      Number.isInteger(v.revision) &&
      Number(v.revision) > 0 &&
      ["received", "returned", "approved", "superseded"].includes(
        String(v.state),
      ) &&
      record(v.payload) &&
      ["businessName", "contactName", "phone", "address", "routeNotes"].every(
        (key) => text((v.payload as Record<string, unknown>)[key]),
      );
    const contact = (v: unknown) =>
      record(v) && text(v.id) && text(v.name) && text(v.address);
    const route = (v: unknown) =>
      record(v) &&
      v.companyId === captured.companyId &&
      text(v.id) &&
      text(v.name) &&
      text(v.startDate) &&
      text(v.endDate) &&
      Number.isInteger(v.revision) &&
      Array.isArray(v.stops) &&
      v.stops.every(
        (stop) =>
          record(stop) &&
          text(stop.id) &&
          text(stop.customerName) &&
          text(stop.scheduledDate) &&
          Number.isInteger(stop.sequence),
      );
    let valid = record(data);
    if (path === "/customer-applications")
      valid =
        record(data) &&
        Array.isArray(data.applications) &&
        data.applications.every(application);
    else if (path.endsWith("/decision")) valid = application(data);
    else if (path === "/weekly-routes")
      valid =
        record(data) && Array.isArray(data.routes) && data.routes.every(route);
    else if (path === "/eligible-customers")
      valid =
        record(data) &&
        Array.isArray(data.customers) &&
        data.customers.every(contact);
    else if (path.startsWith("/contact-candidates"))
      valid =
        record(data) &&
        Array.isArray(data.contacts) &&
        data.contacts.every(contact);
    if (!valid) {
      this.session = null;
      throw new AttentionError("invalid_response_scope", 403);
    }
  }
  private accept(value: AttentionSession) {
    if (
      !value ||
      [
        "employeeId",
        "employeeNumber",
        "deviceId",
        "name",
        "companyId",
        "csrfToken",
        "expiresAt",
      ].some(
        (key) =>
          typeof value[key as keyof AttentionSession] !== "string" ||
          !value[key as keyof AttentionSession],
      ) ||
      value.role !== "attention" ||
      !Number.isFinite(Date.parse(value.expiresAt)) ||
      !value.csrfToken ||
      Date.parse(value.expiresAt) <= Date.now()
    ) {
      this.session = null;
      throw new AttentionError("forbidden", 403);
    }
    this.session = value;
    return value;
  }
  async login(employeeNumber: string, pin: string) {
    return this.accept(
      await this.request<AttentionSession>("/session", "POST", {
        employeeNumber,
        pin,
      }),
    );
  }
  async restore() {
    return this.accept(await this.request<AttentionSession>("/session"));
  }
  async checkSession() {
    const captured = this.session;
    if (!captured) throw new AttentionError("unauthenticated", 401);
    const value = await this.request<AttentionSession>("/session");
    if (this.session !== captured) throw new AttentionError("stale_response");
    const checked = this.accept(value);
    if (
      checked.companyId !== captured.companyId ||
      checked.employeeId !== captured.employeeId ||
      checked.deviceId !== captured.deviceId ||
      checked.csrfToken !== captured.csrfToken
    ) {
      this.session = null;
      throw new AttentionError("session_changed", 401);
    }
    // Keep reference identity stable so concurrent reads are bound to the original session.
    this.session = captured;
    return captured;
  }
  async logout() {
    await this.request("/session", "DELETE");
    this.session = null;
  }
  applications() {
    return this.request<{ applications: Application[] }>(
      "/customer-applications",
    );
  }
  async contacts(q: string) {
    if (q.trim().length < 2 || q.length > 100)
      throw new AttentionError("invalid_search");
    await this.checkSession();
    const result = await this.request<{ contacts: Contact[] }>(
      `/contact-candidates?q=${encodeURIComponent(q)}`,
    );
    await this.checkSession();
    return result;
  }
  customers() {
    return this.request<{ customers: Contact[] }>("/eligible-customers");
  }
  routes() {
    return this.request<{ routes: WeeklyRoute[] }>("/weekly-routes");
  }
  async decide(
    id: string,
    expectedRevision: number,
    decision: "approve" | "return",
    reason: string,
    partnerId?: string,
  ) {
    if (!reason.trim()) throw new AttentionError("reason_required");
    return this.request<Application>(
      `/customer-applications/${encodeURIComponent(id)}/decision`,
      "POST",
      {
        expectedRevision,
        decision,
        reason,
        ...(decision === "approve" && partnerId ? { partnerId } : {}),
      },
    );
  }
  async visit(routeId: string, intent: VisitIntent) {
    if (!intent.reason.trim()) throw new AttentionError("reason_required");
    return this.request<{ state: string; revision: number }>(
      `/weekly-routes/${encodeURIComponent(routeId)}/visits`,
      "POST",
      intent,
    );
  }
  receipt(id: string) {
    return this.request(`/weekly-routes/operations/${encodeURIComponent(id)}`);
  }
}
