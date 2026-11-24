import { Fragment, useState } from "react";
import { createContabilidadApi, creditStatus } from "./api";
import s from "../executive/Business.module.css";
type AccountingData = ReturnType<
  ReturnType<typeof createContabilidadApi>["read"]
>;
const money = (amount: number) =>
  amount.toLocaleString("es-MX", { style: "currency", currency: "MXN" });
function AccountDetail({
  customer,
  data,
}: {
  customer: AccountingData["customers"][number];
  data: AccountingData;
}) {
  const documents = data.documents.filter((d) => d.customerId === customer.id);
  const payments = data.payments.filter((p) => p.customerId === customer.id);
  const applied = payments.filter((p) => p.status === "Aplicado");
  const balance = documents.reduce((sum, d) => sum + d.balance, 0);
  const days = Math.max(
    0,
    ...documents.filter((d) => d.balance > 0).map((d) => d.days),
  );
  const identifiers = [
    customer.id,
    ...documents.map((d) => d.id),
    ...payments.map((p) => p.id),
  ];
  const audit = data.audit.filter((entry) =>
    identifiers.some((id) => new RegExp(`\\b${id}\\b`).test(entry)),
  );
  return (
    <section
      aria-label={`Detalle de cuenta ${customer.name}`}
      className={s.panel}
    >
      <h3>{customer.name}</h3>
      <p>{customer.id} · Cuenta de cliente</p>
      <span className={s.badge}>{creditStatus(balance, days)}</span>
      <p>
        Saldo: <strong>{money(balance)}</strong> · Antigüedad máxima: {days}{" "}
        días
      </p>
      <h3>Antigüedad de saldos</h3>
      <dl>
        {[
          { label: "0–29 días", min: 0, max: 29 },
          { label: "30–59 días", min: 30, max: 59 },
          { label: "60+ días", min: 60, max: Infinity },
        ].map((bucket) => (
          <Fragment key={bucket.label}>
            <dt>{bucket.label}</dt>
            <dd>
              {money(
                documents
                  .filter((d) => d.days >= bucket.min && d.days <= bucket.max)
                  .reduce((sum, d) => sum + d.balance, 0),
              )}
            </dd>
          </Fragment>
        ))}
      </dl>
      <h3>Documentos</h3>
      {documents.map((d) => (
        <p key={d.id}>
          {d.id} · {money(d.balance)} · {d.days} días · {d.status}
        </p>
      ))}
      <h3>Pagos aplicados</h3>
      {applied.length ? (
        applied.map((p) => (
          <p key={p.id}>
            {p.id} → {p.documentId}: {money(p.amount)}
          </p>
        ))
      ) : (
        <p>Sin pagos aplicados.</p>
      )}
      <h3>Bitácora de la cuenta</h3>
      <ul className={s.audit}>
        {audit.length ? (
          audit.map((entry, index) => <li key={index}>{entry}</li>)
        ) : (
          <li>Sin movimientos registrados para esta cuenta en la sesión.</li>
        )}
      </ul>
    </section>
  );
}
export function AccountsPanel({ data }: { data: AccountingData }) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState("C1");
  const search = query.trim().toLocaleLowerCase("es-MX");
  const customers = data.customers.filter((c) =>
    [
      c.id,
      c.name,
      ...data.documents.filter((d) => d.customerId === c.id).map((d) => d.id),
    ]
      .join(" ")
      .toLocaleLowerCase("es-MX")
      .includes(search),
  );
  const current = customers.find((c) => c.id === selected) || customers[0];
  return (
    <>
      <h2>Cuentas por cobrar</h2>
      <label>
        Buscar cuenta por cliente o documento
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Nombre, código de cliente o documento"
        />
      </label>
      {customers.length ? (
        <div className={s.split}>
          <div className={s.list}>
            {customers.map((c) => (
              <button
                key={c.id}
                aria-pressed={current.id === c.id}
                onClick={() => setSelected(c.id)}
              >
                {c.name}
                <small>
                  {c.id} ·{" "}
                  {money(
                    data.documents
                      .filter((d) => d.customerId === c.id)
                      .reduce((sum, d) => sum + d.balance, 0),
                  )}
                </small>
              </button>
            ))}
          </div>
          <AccountDetail customer={current} data={data} />
        </div>
      ) : (
        <div className={s.panel}>
          <h3>No se encontraron cuentas.</h3>
          <p>Prueba con otro nombre o código.</p>
          <button onClick={() => setQuery("")}>Limpiar búsqueda</button>
        </div>
      )}
    </>
  );
}
