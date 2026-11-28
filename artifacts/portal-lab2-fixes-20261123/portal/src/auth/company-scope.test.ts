import { afterEach, describe, expect, it, vi } from "vitest";
import { installCompanyFetch, projectSession, selectCompany } from "./company-scope";
import type { PortalSession } from "./portal-api";

const companies = [{ id: "1", name: "Vafri" }, { id: "3", name: "Fricciones Valladolid" }];
const unified = { id: "management:all", role: "management", companyId: "1", companyName: "Todas las empresas", label: "Gerencia",
  href: "/gerencia", available: false, companyIds: ["1", "3"], companies } as const;
const session = (active: unknown): PortalSession => ({ identityId: "9", name: "G", identityKind: "employee", expiresAt: new Date(Date.now() + 6e5).toISOString(),
  csrfToken: "c", accesses: [active as PortalSession["accesses"][number]], activeAccess: active as PortalSession["activeAccess"] });

describe("single access per role", () => {
  afterEach(() => { sessionStorage.clear(); projectSession(null); });

  it("screens see the selected company and every same-origin call names it", async () => {
    const calls: Headers[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_i: RequestInfo | URL, init?: RequestInit) => { calls.push(new Headers(init?.headers)); return new Response("{}"); }));
    installCompanyFetch();
    expect(projectSession(session(unified))!.activeAccess!.companyId).toBe("1");
    selectCompany("management:all", "3");
    const projected = projectSession(session(unified))!;
    expect([projected.activeAccess!.companyId, projected.activeAccess!.companyName]).toEqual(["3", "Fricciones Valladolid"]);
    await fetch("/executive/workspace");
    await fetch("https://elsewhere.example/x");
    expect(calls[0].get("X-Vafri-Company")).toBe("3");
    expect(calls[1].get("X-Vafri-Company")).toBeNull();
    vi.unstubAllGlobals();
  });

  it("a company outside the access is never selected and other accesses are untouched", () => {
    selectCompany("management:all", "2");
    expect(projectSession(session(unified))!.activeAccess!.companyId).toBe("1");
    const single = { ...unified, id: "grant:5", companies: undefined, companyIds: undefined };
    expect(projectSession(session(single))!.activeAccess).toEqual(single);
  });
});
