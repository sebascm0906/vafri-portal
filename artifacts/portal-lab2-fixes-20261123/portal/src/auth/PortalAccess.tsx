"use client";
import { useState, type FormEvent } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { PortalError, portalRoles, type PortalSession } from "./portal-api";
import { usePortalSession, announceAccessChange } from "./use-portal-session";
import {UNIFIED_ACCESS} from "@/domains/warehouseScope/CompanyTabs";
import styles from "./PortalAccess.module.css";
import { entryDestination } from "@/domains/vafri/entry";
import { isCombinedSeller } from "./seller-access";
export function PortalEntry({
  navigate,
}: {
  navigate?: (path: string) => void;
}) {
  const router = useRouter();
  const open =
    navigate ??
    ((path: string) =>
      path.startsWith("/almacen-operativo/")
        ? window.location.assign(path)
        : router.push(path));
  const state = usePortalSession();
  const { api, session, setSession, loading, error, setError, busyRef } = state;
  const [working, setWorking] = useState(false);
  async function run(action: () => Promise<void>) {
    if (busyRef.current) return;
    busyRef.current = true;
    setWorking(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setSession(api.session);
      setError(
        e instanceof PortalError && [401, 403].includes(e.status)
          ? "ID, NIP o acceso no autorizado. Verifica tus datos."
          : e instanceof PortalError && e.status === 429
            ? "Odoo está recibiendo demasiadas solicitudes. Espera un momento e intenta de nuevo."
            : "No se pudo confirmar la solicitud. Revisa tu conexión e intenta nuevamente.",
      );
    } finally {
      busyRef.current = false;
      setWorking(false);
    }
  }
  async function choose(id: string) {
    await run(async () => {
      const value = await api.select(id);
      setSession(value);
      announceAccessChange();
      if (value.activeAccess) open(entryDestination(value));
    });
  }
  async function signedIn(value: PortalSession) {
    setSession(value);
    if (value.accesses.length === 1) {
      const selected = await api.select(value.accesses[0].id);
      setSession(selected);
      announceAccessChange();
      if (selected.activeAccess)
        open(entryDestination(selected));
    }
  }
  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const id = String(data.get("id") ?? "");
    const pin = String(data.get("pin") ?? "");
    (form.elements.namedItem("pin") as HTMLInputElement).value = "";
    await run(async () => signedIn(await api.login(id, pin)));
  }
  return (
    <main className={styles.page}>
      <section className={styles.brand}>
        <Image
          src="/brand/vafri.png"
          alt="Vafri"
          width={178}
          height={58}
          priority
        />
        <p className={styles.eyebrow}>PORTAL VAFRI</p>
        <h1>
          Un acceso.
          <br />
          Tu operación.
        </h1>
        <p>
          Ingresa con tu ID y NIP para consultar las empresas y funciones que
          tienes autorizadas.
        </p>
        <small>Empleados y distribuidores · Acceso seguro en línea</small>
      </section>
      <section className={styles.card}>
        {loading ? (
          <p role="status">Verificando acceso…</p>
        ) : session ? (
          <>
            <p className={styles.eyebrow}>
              {session.identityKind === "distributor"
                ? "DISTRIBUIDOR"
                : "EQUIPO VAFRI"}
            </p>
            <h2>Hola, {session.name}</h2>
            <p>{session.accesses.some((a) => a.id.endsWith(":all")) ? "Selecciona lo que vas a hacer; la empresa la define el sistema." : "Selecciona la empresa y función que vas a utilizar."}</p>
            {(() => {
              // One «Almacén» over every company (owner 2026-11-28): per-company warehouse
              // consultation is hidden, and per-company load operations are tucked away.
              const unified = session.accesses.find((a) => a.id === UNIFIED_ACCESS);
              const singles = session.accesses.filter((a) => a.id.endsWith(":all"));
              const coveredRoles = new Set(singles.map((a) => a.role));
              // One «Vendedor» card: «Solicitar mercancía» lives inside it (owner 2026-11-28).
              const combined = isCombinedSeller(session);
              const visible = session.accesses.filter((a) => (a.id.endsWith(":all") || !coveredRoles.has(a.role)) && !(combined && a.role === "supply"));
              // Device-based roles (Almacén loads/returns, Atención) open one company at a time:
              // with two or more companies they are grouped under one entry per role.
              const GROUPED = { warehouse: "Cargas y devoluciones", attention: "Atención a Clientes" } as const;
              const groups = (Object.keys(GROUPED) as (keyof typeof GROUPED)[])
                .map((role) => ({ role, items: visible.filter((a) => a.role === role) }))
                // With the single «Almacén», loads and returns live inside it (menu «Cargas y devoluciones»).
                .filter((g) => !(g.role === "warehouse" && unified) && g.items.length > 1);
              const grouped = new Set(groups.flatMap((g) => g.items.map((a) => a.id)));
              const primary = [...singles, ...visible.filter((a) => !a.id.endsWith(":all") && !grouped.has(a.id) && !(unified && a.role === "warehouse"))];
              const card = (a: (typeof session.accesses)[number]) => (
                <button className={styles.choice} key={a.id} disabled={working} onClick={() => void choose(a.id)}>
                  <strong>{combined && a.role === "seller" ? "Vendedor" : a.id.endsWith(":all") ? a.label : grouped.has(a.id) ? a.companyName : `${a.companyName} · ${portalRoles[a.role].label}`}</strong>
                  <span>
                    {combined && a.role === "seller"
                      ? "Inicio · Vender · Solicitar mercancía · Alta de cliente"
                      : a.id.endsWith(":all")
                      ? `${a.id === UNIFIED_ACCESS ? "Solicitudes y existencias" : "Todas tus empresas"} · ${a.companies?.map((c) => c.name).join(", ") ?? ""}`
                      : a.available ? "Abrir operación" : "Consultar estado de habilitación"}{" "}
                    →
                  </span>
                </button>
              );
              return (
                <>
                  <div className={styles.choices}>{primary.map(card)}</div>
                  {groups.map((g) => (
                    <details className={styles.group} key={g.role}>
                      <summary>
                        <strong>{GROUPED[g.role]}</strong>
                        <span>Elige la empresa · {g.items.map((a) => a.companyName).join(", ")}</span>
                      </summary>
                      <div className={styles.choices}>{g.items.map(card)}</div>
                    </details>
                  ))}
                </>
              );
            })()}
            {!session.accesses.length && (
              <p>
                No tienes accesos vigentes. Contacta a la persona que administra
                tus permisos.
              </p>
            )}
            <button
              className={styles.secondary}
              disabled={working}
              onClick={() =>
                void run(async () => {
                  await api.logout();
                  setSession(null);
                  announceAccessChange();
                })
              }
            >
              Cerrar sesión
            </button>
          </>
        ) : (
          <form onSubmit={login}>
            <p className={styles.eyebrow}>BIENVENIDO</p>
            <h2>Ingresa al portal</h2>
            <label>
              ID de acceso
              <input
                name="id"
                autoComplete="username"
                required
                maxLength={128}
              />
            </label>
            <label>
              NIP
              <input
                name="pin"
                type="password"
                inputMode="numeric"
                autoComplete="current-password"
                required
                maxLength={128}
              />
            </label>
            <button disabled={working}>
              {working ? "Verificando…" : "Ingresar"}
            </button>
            <p className={styles.help}>
              Usa el ID y NIP que te asignaron. Tus permisos determinan lo que
              puedes consultar y realizar.
            </p>
          </form>
        )}
        {error && (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        )}
      </section>
    </main>
  );
}
