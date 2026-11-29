"use client";
import { useMemo, useState, useCallback, Fragment, createContext, type ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import accessStyles from "./AccessRequired.module.css";
import { useRouter } from "next/navigation";
import { portalRoles, type PortalRole, type PortalScope } from "./portal-api";
import { usePortalSession, announceAccessChange } from "./use-portal-session";
import styles from "./PortalAccess.module.css";
import { AppShell } from "@/ui/AppShell";
import { portalNavigation } from "@/ui/navigation";
import { SessionExpiryNotice, useSessionKeeper } from "./session-keeper";
import { isShellUnified, selectCompany } from "./company-scope";
import { isCombinedSeller, useSellerSwitch } from "./seller-access";
import { CompanyTabs } from "@/domains/warehouseScope/CompanyTabs";
import {OperationalInventoryContext, canOpenWarehouseLoads, useOperationalWarehouses} from "@/domains/physicalWarehouses/operational";
import { PortalWorkspaceContext } from './portal-workspace-context';
export const PortalScopeContext = createContext<PortalScope | undefined>(
  undefined,
);
export const PortalSessionContext = createContext<ReturnType<typeof usePortalSession>['session']>(null);
export function PortalGuard({
  role,
  children,
  hideCompanySelector = false,
}: {
  role: PortalRole;
  children?: ReactNode;
  hideCompanySelector?: boolean;
}) {
  const router = useRouter();
  const state = usePortalSession();
  const { api, session, setSession, loading, error, setError, busyRef } = state;
  // One «Vendedor» access: arriving here from «Solicitar mercancía» selects the seller access.
  const switching = useSellerSwitch(role, state);
  const [working, setWorking] = useState(false);
  const [operationPending, setOperationPending] = useState(false);
  const setPending = useCallback((pending:boolean) => { busyRef.current=pending; setOperationPending(pending); }, [busyRef]);
  const keeper = useSessionKeeper(api, session, setSession);
  // Stable scope: a background session check must not make workspaces reload their data.
  const identityId = session?.identityId, accessId = session?.activeAccess?.id, companyId = session?.activeAccess?.companyId;
  const companies = session?.activeAccess?.companies;
  const companyKey = companies?.map((c) => `${c.id}:${c.name}`).join("|") ?? "";
  const scope = useMemo(
    () => (identityId && accessId && companyId ? { identityId, accessId, companyId, ...(companies?.length ? { companies } : {}) } : undefined),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [identityId, accessId, companyId, companyKey],
  );
  const warehouseInventory = useOperationalWarehouses(role === "warehouse_view" && session?.activeAccess?.role === role ? scope : undefined);
  async function logout() {
    if (busyRef.current) return;
    busyRef.current = true;
    setWorking(true);
    try {
      await api.logout();
      setSession(null);
      announceAccessChange();
      router.push("/");
    } catch {
      setError("No se pudo confirmar el cierre de sesión. Revisa tu conexión.");
    } finally {
      busyRef.current = false;
      setWorking(false);
    }
  }
  if (loading || switching)
    return (
      <main className={styles.status}>
        <p role="status">Verificando acceso…</p>
      </main>
    );
  if (!session || session.activeAccess?.role !== role || session.activeAccess.companyId === null)
    return (
      <main className={accessStyles.page}>
        <section className={accessStyles.panel} aria-labelledby="access-required-title">
          <div className={accessStyles.brand}>
            <Image src="/brand/vafri.png" alt="Vafri" width={178} height={58} priority />
            <span>Portal de operación</span>
          </div>
          <div className={accessStyles.content}>
            <svg className={accessStyles.icon} width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <rect x="5" y="10" width="14" height="11" rx="2" />
              <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" />
            </svg>
            <h1 id="access-required-title">Selecciona un acceso autorizado</h1>
            <p className={accessStyles.description} role={error ? "alert" : undefined}>
              {error || "Ingresa desde el portal para continuar."}
            </p>
            <Link className={accessStyles.action} href="/">Ir al acceso único</Link>
            <p className={accessStyles.help}>Ahí podrás elegir entre tus accesos disponibles.</p>
          </div>
        </section>
      </main>
    );
  const catalog = process.env.NEXT_PUBLIC_CATALOG_LAB === '1' ||
    (process.env.NEXT_PUBLIC_CATALOG_CONSULTATION === '1' && ['1', '2'].includes(session.activeAccess.companyId));
  // Cargas is a menu preference while the functional scope of the module is being defined.
  const showLoads = role === "warehouse_view" && canOpenWarehouseLoads(warehouseInventory.bodegas,session.accesses);
  return (
    <AppShell portalLabel={role === "seller" && isCombinedSeller(session) ? "Vendedor" : role === "warehouse_view" ? "Almacén" : portalRoles[role].label} companyName={role === "seller" || role === "warehouse_view" || hideCompanySelector ? "" : session.activeAccess.companyName} userName={session.name}
      fallbackBrand={role === "warehouse_view" ? "Vafri" : undefined}
      navigation={portalNavigation(role, {catalog, supply: role === "seller" && isCombinedSeller(session), loads: showLoads, warehouses: warehouseInventory.bodegas?.map(b=>b.warehouse)})} working={working || operationPending} navigationBlocked={operationPending} error={error} onLogout={() => void logout()}>
      <SessionExpiryNotice {...keeper} />
      <Fragment
        key={`${session.identityId}:${session.activeAccess.id}:${session.activeAccess.companyId}`}
      >
        {!hideCompanySelector && isShellUnified(session.activeAccess) && (
          <div className={styles.shellTabs}>
            <CompanyTabs disabled={operationPending} companies={session.activeAccess.companies!} selected={session.activeAccess.companyId}
              onSelect={(id) => { if (!operationPending) selectCompany(session.activeAccess!.id, id); }} />
          </div>
        )}
        <OperationalInventoryContext.Provider value={role === "warehouse_view" ? warehouseInventory : undefined}>
          <PortalWorkspaceContext.Provider value={{session,setPending}}><PortalSessionContext.Provider value={session}>
          <PortalScopeContext.Provider value={scope}>
            {children ?? (
              <main className={styles.status}>
                <h1>{portalRoles[role].label}</h1>
                <p>
                  Tu acceso está autorizado para{" "}
                  {session.activeAccess.companyName}.
                </p>
                <p>
                  Las funciones de este módulo están pendientes de conexión. Aquí
                  aparecerán cuando estén habilitadas.
                </p>
              </main>
            )}
          </PortalScopeContext.Provider>
          </PortalSessionContext.Provider></PortalWorkspaceContext.Provider>
        </OperationalInventoryContext.Provider>
      </Fragment>
    </AppShell>
  );
}
