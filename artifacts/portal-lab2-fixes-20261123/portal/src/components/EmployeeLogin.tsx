"use client";

import { FormEvent, useState } from "react";
import { authenticateDemoEmployee, type EmployeeSession } from "@/auth/session";
import styles from "./EmployeeLogin.module.css";

type EmployeeLoginProps = {
  onAuthenticated: (session: EmployeeSession) => void;
  portalName: string;
  distributor?: boolean;
};

export function EmployeeLogin({
  onAuthenticated,
  portalName,
  distributor = false,
}: EmployeeLoginProps) {
  const [message, setMessage] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const session = authenticateDemoEmployee(
      String(form.get("employeeNumber") ?? ""),
      String(form.get("pin") ?? ""),
    );

    if (!session) {
      setMessage(
        distributor
          ? "Verifica tu código de distribuidor y PIN."
          : "Verifica tu número de empleado y PIN.",
      );
      return;
    }

    setMessage("");
    onAuthenticated(session);
  }

  return (
    <form className={styles.form} noValidate onSubmit={submit}>
      <p className={styles.eyebrow}>
        {distributor ? "Acceso de distribuidor" : "Acceso interno"}
      </p>
      <h1>Vafri {portalName}</h1>
      <p>
        {distributor
          ? "Consulta tus solicitudes con tu código de distribuidor y PIN demo."
          : "Ingresa con tu número de empleado y PIN."}
      </p>
      <label>
        {distributor ? "Código de distribuidor" : "Número de empleado"}
        <input
          autoComplete="username"
          inputMode={distributor ? "text" : "numeric"}
          name="employeeNumber"
          required
        />
      </label>
      <label>
        PIN
        <input
          autoComplete="current-password"
          inputMode="numeric"
          name="pin"
          required
          type="password"
        />
      </label>
      {message ? (
        <p aria-live="assertive" className={styles.error} role="alert">
          {message}
        </p>
      ) : null}
      <button type="submit">Ingresar a {portalName}</button>
    </form>
  );
}
