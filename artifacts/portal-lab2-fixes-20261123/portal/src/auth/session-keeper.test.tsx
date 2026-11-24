import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { PortalApi, PortalSession } from "./portal-api";
import { SessionExpiryNotice, useSessionKeeper } from "./session-keeper";

afterEach(() => { cleanup(); vi.useRealTimers(); });
const session = (msLeft: number) => ({ identityId: "1", name: "Persona", identityKind: "employee", expiresAt: new Date(Date.now() + msLeft).toISOString(), csrfToken: "t", accesses: [], activeAccess: null }) as unknown as PortalSession;

function Harness({ api, initial }: { api: PortalApi; initial: PortalSession }) {
  const [value, setValue] = React.useState<PortalSession | null>(initial);
  const keeper = useSessionKeeper(api, value, setValue);
  return <><button>trabajar</button><span data-testid="exp">{value?.expiresAt}</span><SessionExpiryNotice {...keeper} /></>;
}

it("avisa sólo en los últimos dos minutos y extiende con la actividad", async () => {
  vi.useFakeTimers();
  const restored = session(30 * 60_000);
  const restore = vi.fn(async () => restored);
  const api = { restore } as unknown as PortalApi;
  render(<Harness api={api} initial={session(90_000)} />);
  expect(screen.getByRole("alert").textContent).toContain("2 minutos");
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Seguir conectado" })); await vi.advanceTimersByTimeAsync(0); });
  expect(restore).toHaveBeenCalledWith(true);
  expect(screen.getByTestId("exp").textContent).toBe(restored.expiresAt);
  expect(screen.queryByRole("alert")).toBeNull();
});

it("la actividad hace como máximo una petición por minuto", async () => {
  vi.useFakeTimers();
  const restore = vi.fn(async () => session(30 * 60_000));
  render(<Harness api={{ restore } as unknown as PortalApi} initial={session(20 * 60_000)} />);
  await act(async () => { fireEvent.pointerDown(window); fireEvent.keyDown(window); fireEvent.pointerDown(window); await vi.advanceTimersByTimeAsync(0); });
  expect(restore).toHaveBeenCalledTimes(1);
  await act(async () => { await vi.advanceTimersByTimeAsync(61_000); fireEvent.keyDown(window); await vi.advanceTimersByTimeAsync(0); });
  expect(restore).toHaveBeenCalledTimes(2);
});

it("no muestra el aviso con la sesión ya vencida", () => {
  render(<Harness api={{ restore: vi.fn() } as unknown as PortalApi} initial={session(-1000)} />);
  expect(screen.queryByRole("alert")).toBeNull();
});
