"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import Link from "next/link";
import Image from "next/image";
import { demoIdentity, demoAccess, type EmployeeSession } from "@/auth/session";
import {
  clearDemoSession,
  saveDemoSession,
  storedDemoIdentity,
  subscribeDemoSession,
} from "@/auth/demo-session";
import { useConnection } from "@/lib/use-connection";
import type { PortalDefinition } from "@/portals";
import type { PortalDomainProps } from "@/domains/portal-domain";
import { EmployeeLogin } from "./EmployeeLogin";
import styles from "./OperationalShell.module.css";

const serverIdentity = () => null;
const compactNavigation: Record<string, string> = {
  Recepciones: "Recepc.",
  Almacenes: "Almac.",
  "Razones sociales": "Razones",
  Transferencias: "Traspasos",
  Autorizaciones: "Autoriz.",
};

export function OperationalShell({
  portal,
  children,
}: {
  portal: PortalDefinition;
  children: (context: PortalDomainProps) => ReactNode;
}) {
  const identity = useSyncExternalStore(
    subscribeDemoSession,
    storedDemoIdentity,
    serverIdentity,
  );
  const candidate = identity === null ? null : demoIdentity(identity);
  const session = candidate?.role === portal.role ? candidate : null;
  const [section, setSection] = useState("Inicio");
  const [forbidden, setForbidden] = useState("");
  const [generation, setGeneration] = useState(0);
  const [confirmReset, setConfirmReset] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const { online, simulatedOffline, toggleSimulation } = useConnection();
  useEffect(() => {
    heading.current?.focus();
  }, [section, identity]);

  function authenticate(nextSession: EmployeeSession) {
    if (nextSession.role !== portal.role) {
      setForbidden(`Tu empleado no tiene acceso a ${portal.name}.`);
      return;
    }
    setForbidden("");
    setSection("Inicio");
    saveDemoSession(nextSession);
  }
  function navigate(destination: string) {
    if (!portal.navigation.includes(destination)) return;
    setSection(destination);
  }
  const credentials = demoAccess(portal.role);
  if (!session)
    return (
      <main className={styles.loginPage}>
        <Link href="/" className={styles.homeLink}>
          ← Todos los portales
        </Link>
        <Image
          src="/brand/vafri.png"
          alt="Vafri Ceramic"
          width={119}
          height={39}
          priority
        />
        {forbidden && (
          <p role="alert" className={styles.error}>
            {forbidden}
          </p>
        )}
        <EmployeeLogin
          portalName={portal.name}
          distributor={portal.role === "distribuidores"}
          onAuthenticated={authenticate}
        />
        <aside
          className={styles.demoAccess}
          aria-label="Acceso de demostración"
        >
          <strong>Demostración · datos simulados</strong>
          <p>
            {portal.role === "distribuidores" ? "Distribuidor" : "Empleado"}{" "}
            {credentials.employeeNumber} · PIN {credentials.pin}
          </p>
          <p>Sin conexión con Odoo. No ingreses información real.</p>
        </aside>
      </main>
    );

  return (
    <div className={styles.page}>
      <a href="#portal-content" className={styles.skip}>
        Ir al contenido
      </a>
      <header className={styles.header}>
        <Link href="/" aria-label="Todos los portales">
          <Image
            src="/brand/vafri.png"
            alt="Vafri Ceramic"
            width={119}
            height={39}
            priority
          />
        </Link>
        <div className={styles.headerInfo}>
          <span className={styles.demo}>Demo</span>
          <span
            role="status"
            className={online ? styles.connected : styles.disconnected}
          >
            {online ? "● Conectado" : "● Sin conexión"}
          </span>
          <button
            type="button"
            onClick={() => {
              clearDemoSession();
              setSection("Inicio");
            }}
          >
            Cerrar sesión
          </button>
        </div>
      </header>
      <div className={styles.demoBar}>
        <p>
          Datos simulados. Los cambios se reinician al recargar o salir del
          portal.
        </p>
        <button type="button" onClick={toggleSimulation}>
          {simulatedOffline
            ? "Terminar simulación offline"
            : "Simular sin conexión"}
        </button>
        <button
          type="button"
          onClick={() => setConfirmReset((value) => !value)}
        >
          Reiniciar demo
        </button>
      </div>
      {confirmReset && (
        <section
          className={styles.reset}
          aria-label="Confirmar reinicio de demostración"
        >
          <p>
            Se restaurarán los datos iniciales de este portal y se descartarán
            sus cambios simulados.
          </p>
          <button
            type="button"
            onClick={() => {
              setGeneration((value) => value + 1);
              setSection("Inicio");
              setConfirmReset(false);
            }}
          >
            Restaurar datos demo
          </button>
          <button type="button" onClick={() => setConfirmReset(false)}>
            Conservar cambios
          </button>
        </section>
      )}
      {!online && (
        <p role="alert" className={styles.offline}>
          Se requiere conexión para guardar cambios. Puedes seguir consultando;
          no se encolan operaciones en estos portales.
        </p>
      )}
      {portal.role === "subgerencia" && (
        <p className={styles.readOnly}>
          Modo consulta: decisiones exclusivas de Gerencia.
        </p>
      )}
      <main id="portal-content" className={styles.workspace}>
        <div className={styles.titleRow}>
          <div>
            <p className={styles.eyebrow}>{portal.name}</p>
            <h1 ref={heading} tabIndex={-1}>
              {section === "Inicio" ? `Hola, ${session.name}` : section}
            </h1>
          </div>
          <p className={styles.role}>Rol activo: {portal.name}.</p>
        </div>
        <div key={`${session.employeeNumber}:${generation}`}>
          {children({ session, section, online, navigate })}
        </div>
      </main>
      <nav
        aria-label={`Navegación de ${portal.name}`}
        className={styles.navigation}
        style={{
          gridTemplateColumns: `repeat(${portal.navigation.length}, minmax(0, 1fr))`,
        }}
      >
        {portal.navigation.map((item) => (
          <button
            key={item}
            type="button"
            aria-label={item}
            aria-current={section === item ? "page" : undefined}
            onClick={() => navigate(item)}
          >
            <span className={styles.fullLabel}>{item}</span>
            <span className={styles.shortLabel} aria-hidden="true">
              {compactNavigation[item] ?? item}
            </span>
          </button>
        ))}
      </nav>
    </div>
  );
}
