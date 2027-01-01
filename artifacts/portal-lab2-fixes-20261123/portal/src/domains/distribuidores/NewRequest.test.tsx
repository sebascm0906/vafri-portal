import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PortalScopeContext } from "@/auth/PortalGuard";
import { DistributorReal } from "./DistributorReal";

const scope = { identityId: "7", accessId: "grant:3", companyId: "2" };
const session = {
  identityId: "7", name: "Contacto de prueba", identityKind: "distributor", csrfToken: "csrf-token-synthetic",
  expiresAt: "2099-01-01T00:00:00Z",
  accesses: [{ id: "grant:3", role: "distributor", companyId: "2", companyName: "Empresa de prueba", label: "Distribuidores", href: "/distribuidores", available: true }],
  activeAccess: { id: "grant:3", role: "distributor", companyId: "2", companyName: "Empresa de prueba", label: "Distribuidores", href: "/distribuidores", available: true },
};
const period = { region: "Oriente", cutoff: "2027-01-07T21:00:00Z", timeZone: "America/Mexico_City" };
const ordering = { maxLines: 200, maxQuantity: 100000, period };
const workspace = (extra: object = {}) => ({
  scope, account: { id: "9", name: "Distribuidor de prueba" }, serverNow: "2027-01-01T18:00:00Z",
  entities: [{ id: "1", name: "Razón de prueba" }], requests: [], ordering, ...extra,
});
const item = (id: string, code: string, requestClass = "special") => ({ id, code, name: `Producto ${code}`, brand: "MARCA", formula: "VFB", fmsi: "", unit: "pieza", requestClass });
const row = (id: string, name: string) => ({
  id, name, createdAt: "2027-01-01T18:00:00Z", region: "Oriente", revision: 1, cutoff: period.cutoff, timeZone: period.timeZone,
  cutoffReached: false, lines: [{ code: "736V", description: "Producto 736V", quantity: 12, unit: "pieza" }], confirmation: null, audit: [],
});
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
let catalogAll = false, view: object, submit: (body: { requestId: string; lines: object[] }) => Response | Promise<Response>, sent: { requestId: string; lines: object[] }[];

beforeEach(() => {
  sessionStorage.clear();
  sent = [];
  catalogAll = false;
  view = workspace();
  submit = () => json({ ...workspace({ requests: [row("50", "SD-00050")] }), created: ["50"] });
  vi.stubGlobal("fetch", vi.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(input, "http://portal.test");
    if (url.pathname === "/portal/session") return json(session);
    if (url.pathname === "/distributor/workspace") return json(view);
    if (url.pathname === "/distributor/catalog") {
      const all = [item("11", "736V"), item("12", "900R", "miscellaneous")];
      return json({ scope, items: all.filter((i) => catalogAll || i.code.toLowerCase().includes(url.searchParams.get("query")!.toLowerCase())), nextOffset: null });
    }
    if (url.pathname === "/distributor/requests") {
      expect(new Headers(init?.headers).get("X-Vafri-CSRF")).toBe(session.csrfToken);
      const body = JSON.parse(String(init?.body));
      sent.push(body);
      return submit(body);
    }
    throw new Error("unexpected " + url.pathname);
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const open = async () => {
  const user = userEvent.setup();
  const screenView = render(<PortalScopeContext.Provider value={scope}><DistributorReal /></PortalScopeContext.Provider>);
  await user.click(await screen.findByRole("button", { name: "Nueva solicitud" }));
  return { user, ...screenView };
};
const add = async (user: ReturnType<typeof userEvent.setup>, code: string) => {
  const box = screen.getByRole("searchbox", { name: "Buscar producto" });
  await user.clear(box);
  await user.type(box, code);
  await user.click(await screen.findByRole("button", { name: new RegExp(`^Agregar ${code} Producto ${code}`) }));
};

it("searches, sends whole pieces and opens the new request ready to confirm", async () => {
  const { user } = await open();
  await add(user, "736V");
  const quantity = screen.getByRole("textbox", { name: /Cantidad de 736V/ });
  const send = screen.getByRole("button", { name: "Enviar solicitud" });
  for (const bad of ["0", "1.5", "100001", "abc"]) {
    await user.clear(quantity); await user.type(quantity, bad);
    expect(send).toBeDisabled();
  }
  await user.clear(quantity); await user.type(quantity, "12");
  await user.click(send);
  expect(await screen.findByText(/Solicitud enviada\. Falta confirmar/)).toBeVisible();
  expect(sent[0].lines).toEqual([{ productId: "11", quantity: 12 }]);
  expect(screen.getByRole("heading", { name: "SD-00050" })).toBeVisible();
  expect(screen.getByText(/Cantidad: 12 piezas/)).toBeVisible();
  expect(screen.getByRole("button", { name: "Confirmar asignación" })).toBeVisible();
  expect(sessionStorage.length).toBe(0);
});

it("keeps every product when several are added at once", async () => {
  const { user } = await open();
  catalogAll = true;
  await user.type(screen.getByRole("searchbox"), "todo");
  const buttons = await waitFor(() => {
    const found = screen.getAllByRole("button", { name: /^Agregar/ });
    expect(found).toHaveLength(2);
    return found;
  });
  act(() => buttons.forEach((button) => button.click()));
  expect(within(screen.getByRole("list", { name: "Tu lista" })).getAllByRole("listitem")).toHaveLength(2);
});

it("warns before sending a mixed list as two requests", async () => {
  const { user } = await open();
  await add(user, "736V");
  expect(screen.queryByText(/dos solicitudes/)).toBeNull();
  await add(user, "900R");
  expect(screen.getByText(/Se enviará como dos solicitudes/)).toBeVisible();
});

it("resends the same request after a lost answer, also after reloading", async () => {
  submit = () => { throw new TypeError("network"); };
  const { user, unmount } = await open();
  await add(user, "736V");
  await user.click(screen.getByRole("button", { name: "Enviar solicitud" }));
  expect(await screen.findByText(/No se pudo confirmar si la solicitud llegó/)).toBeVisible();
  expect(screen.getByRole("textbox", { name: /Cantidad de 736V/ })).toBeDisabled();
  unmount();
  submit = () => json({ ...workspace({ requests: [row("50", "SD-00050")] }), created: ["50"] });
  const again = await open();
  await again.user.click(screen.getByRole("button", { name: "Reintentar envío" }));
  await screen.findByText(/Solicitud enviada/);
  expect(sent).toHaveLength(2);
  expect(sent[1]).toEqual(sent[0]);
});

it("marks the products the server refused and lets the list be corrected", async () => {
  submit = () => json({ code: "product_unavailable", detail: { productIds: ["11"] } }, 422);
  const { user } = await open();
  await add(user, "736V");
  await user.click(screen.getByRole("button", { name: "Enviar solicitud" }));
  const list = await screen.findByRole("list", { name: "Tu lista" });
  expect(await within(list).findByText("Ya no está disponible")).toBeVisible();
  await user.click(screen.getByRole("button", { name: /Quitar 736V/ }));
  expect(within(list).queryAllByRole("listitem")).toHaveLength(0);
});

it("does not let a request be sent without an open cutoff", async () => {
  view = workspace({ ordering: { ...ordering, period: null } });
  const { user } = await open();
  expect(screen.getByText(/No hay un corte abierto/)).toBeVisible();
  await user.type(screen.getByRole("searchbox"), "736V");
  expect(await screen.findByRole("button", { name: /Agregar 736V/ })).toBeDisabled();
});

it("keeps the previous screen while Odoo does not offer new requests, and never assumes a unit", async () => {
  const old = row("40", "SOL-1");
  view = workspace({ ordering: undefined, requests: [{ ...old, lines: [{ code: "X", description: "Texto libre", quantity: 2 }] }] });
  const user = userEvent.setup();
  render(<PortalScopeContext.Provider value={scope}><DistributorReal /></PortalScopeContext.Provider>);
  await user.click(await screen.findByRole("button", { name: "Solicitudes" }));
  expect(await screen.findByText(/unidad sin especificar/)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Nueva solicitud" })).toBeNull();
  await waitFor(() => expect(sent).toHaveLength(0));
});
