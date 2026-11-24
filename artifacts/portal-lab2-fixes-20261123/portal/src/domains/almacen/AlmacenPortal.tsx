"use client";
import { useEffect, useRef, useState } from "react";
import type { PortalDomainProps } from "@/domains/portal-domain";
import {
  createAlmacenApi,
  products,
  warehouses,
  warehouseName,
  type Warehouse,
  type TransferAction,
} from "./api";
import styles from "./almacen.module.css";

const statusNames: Record<string, string> = {
  preparing: "Preparando",
  "driver-review": "Pendiente de aceptación del chofer",
  "recount-required": "Reconteo requerido",
  "documentation-pending": "Validada, pendiente de documentación",
  "departure-authorized": "Salida autorizada",
  departed: "Salida confirmada",
  "assignment-pending": "Pendiente de asignación",
  "assignment-confirmed": "Asignación confirmada",
  ready: "Lista para preparar",
};
export function AlmacenPortal({
  session: identity,
  section,
  online,
  navigate,
}: PortalDomainProps) {
  const [interventionReason, setInterventionReason] = useState("");
  const session = { ...identity, interventionReason };
  const connectivity = useRef(online);
  // The API callback reads current connectivity again at each write.
  useEffect(() => {
    connectivity.current = online;
  }, [online]);
  // Factory stores this callback without invoking it; connectivity is read only by event-time mutations.
  // eslint-disable-next-line react-hooks/refs
  const [api] = useState(() => createAlmacenApi(() => connectivity.current));
  const [state, setState] = useState(() => api.read(session));
  const [cedis, setCedis] = useState<Warehouse>("cedis-morelia");
  const [inventoryWarehouse, setInventoryWarehouse] =
    useState<Warehouse>("cedis-morelia");
  const [receiptId, setReceiptId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [notice, setNoticeValue] = useState({ section: "", text: "" });
  const [error, setErrorValue] = useState({ section: "", text: "" });
  function setNotice(text: string) {
    setNoticeValue({ section, text });
  }
  function setError(text: string) {
    setErrorValue({ section, text });
  }
  const [creating, setCreating] = useState(false);
  const receipts = state.receipts.filter((r) => r.destination === cedis);
  const requests = state.requests
    .filter((r) => r.source === cedis)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const transfers = state.transfers.filter((t) => t.source === cedis);
  const detail = receipts.find((r) => r.id === receiptId);
  function act(fn: () => void, message = "Operación registrada.") {
    try {
      fn();
      setState(api.read(session));
      setNotice(message);
      setError("");
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "No se pudo completar la operación",
      );
      setNotice("");
    }
  }
  const matching = (productId: string) => {
    const p = products.find((p) => p.id === productId)!;
    return `${p.code} ${p.name}`.toLowerCase().includes(query.toLowerCase());
  };
  function transferAction(id: string, action: TransferAction) {
    act(() => api.transfer(session, id, action));
  }
  const search = (
    <label className={styles.search}>
      Buscar por nombre o código
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Ej. 1005A o filtro"
      />
    </label>
  );
  return (
    <div className={styles.portal}>
      {session.role === "gerencia" && (
        <section className={styles.card} aria-label="Intervención gerencial">
          <h2>Supervisión y operación de almacenes</h2>
          <p>
            Operas como {session.name} · Gerencia. Cada cambio conserva tu
            identidad y su motivo en la bitácora.
          </p>
          <label>
            Motivo de intervención gerencial
            <input
              value={interventionReason}
              onChange={(e) => setInterventionReason(e.target.value)}
              placeholder="Ej. cobertura de turno o revisión de una diferencia"
            />
          </label>
          <p>
            Este motivo se aplica a cada acción que registres mientras
            permanezca escrito. Las validaciones de stock y documentos siguen
            vigentes.
          </p>
        </section>
      )}
      {session.role === "gerencia" && section === "Inicio" && (
        <section aria-label="Resumen de almacenes">
          <h2>Todos los almacenes</h2>
          <div className={styles.grid}>
            {warehouses.map((w) => {
              const stock = Object.values(state.stock[w]);
              const physical = stock.reduce(
                (sum, item) => sum + item.onHand,
                0,
              );
              const reserved = stock.reduce(
                (sum, item) => sum + item.reserved,
                0,
              );
              const transit = stock.reduce(
                (sum, item) => sum + item.inTransit,
                0,
              );
              return (
                <article className={styles.card} key={w}>
                  <h3>{warehouseName(w)}</h3>
                  <p>
                    Físico: {physical} · Reservado: {reserved} · Disponible:{" "}
                    {physical - reserved} · En tránsito: {transit}
                  </p>
                  <button
                    onClick={() => {
                      setInventoryWarehouse(w);
                      setQuery("");
                      navigate("Inventario");
                    }}
                  >
                    Ver inventario de {warehouseName(w)}
                  </button>
                </article>
              );
            })}
          </div>
        </section>
      )}

      <div className={styles.context}>
        <div>
          <p>Existencias y movimientos del turno.</p>
        </div>
        <label>
          CEDIS activo
          <select
            value={cedis}
            onChange={(e) => {
              const w = e.target.value as Warehouse;
              setCedis(w);
              setInventoryWarehouse(w);
              setReceiptId(null);
              setQuery("");
              setNotice("");
              setError("");
            }}
          >
            {warehouses.slice(0, 2).map((w) => (
              <option key={w} value={w}>
                {warehouseName(w)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!online && (
        <p className={styles.warning} role="status">
          Sin conexión. Consulta disponible; captura y movimientos bloqueados.
          No se guardan operaciones pendientes.
        </p>
      )}
      {error.text && error.section === section && (
        <p className={styles.error} role="alert">
          {error.text}
        </p>
      )}
      {notice.text && notice.section === section && (
        <p className={styles.success} role="status">
          {notice.text}
        </p>
      )}
      {section === "Inicio" && (
        <>
          <div className={styles.hero}>
            <span>PRIORIDAD DEL TURNO</span>
            <h3>Cada movimiento, bajo control.</h3>
            <p>
              Valida las entradas, prepara por antigüedad y confirma cada
              movimiento.
            </p>
            <button onClick={() => navigate("Transferencias")}>
              Abrir cola de trabajo →
            </button>
          </div>
          <div className={styles.metrics}>
            {[
              [
                receipts.filter((r) => r.status === "counting").length,
                "Recepciones abiertas",
                "Recepciones",
              ],
              [
                receipts.filter(
                  (r) =>
                    r.status === "counting" &&
                    r.lines.some(
                      (l) => l.received !== l.expected && !l.resolved,
                    ),
                ).length,
                "Diferencias por resolver",
                "Recepciones",
              ],
              [
                requests.filter((r) => r.status === "ready").length,
                "Solicitudes en prioridad FIFO",
                "Transferencias",
              ],
              [
                products.filter(
                  (p) =>
                    state.stock[cedis][p.id].onHand -
                      state.stock[cedis][p.id].reserved <=
                    6,
                ).length,
                "Productos con stock crítico",
                "Inventario",
              ],
            ].map(([count, label, target]) => (
              <button
                className={styles.metric}
                aria-label={`${count} ${label}`}
                key={label}
                onClick={() => navigate(String(target))}
              >
                <strong>{count}</strong>
                <span>{label}</span>
                <small>Consultar →</small>
              </button>
            ))}
          </div>
          <div className={styles.grid}>
            <article className={styles.card}>
              <span className={styles.eyebrow}>SIGUIENTE EN LA FILA</span>
              <h3>
                {requests.find((r) => r.status === "ready")?.id ??
                  "Sin solicitudes pendientes"}
              </h3>
              <p>
                Las solicitudes acumuladas se preparan primero. La reserva
                mantiene trazabilidad de la existencia.
              </p>
              <button onClick={() => navigate("Transferencias")}>
                Ver transferencias
              </button>
            </article>
            <article className={styles.card}>
              <span className={styles.eyebrow}>CARGAS A MÓVILES</span>
              <h3>
                {transfers.filter((t) => t.status !== "departed").length} cargas
                en proceso
              </h3>
              <p>
                {transfers.filter((t) => t.status === "departed").length}{" "}
                salidas confirmadas. Revisa aceptación y documentación antes de
                liberar.
              </p>
              <button onClick={() => navigate("Inventario")}>
                Consultar existencias
              </button>
            </article>
          </div>
        </>
      )}
      {section === "Recepciones" && (
        <>
          <div className={styles.toolbar}>
            {search}
            <button
              disabled={!online}
              className={styles.primary}
              onClick={() => setCreating(!creating)}
            >
              {creating ? "Cancelar nueva recepción" : "+ Nueva recepción"}
            </button>
            <button
              onClick={() =>
                setNotice(
                  "Escaneo opcional: usa búsqueda por código. Hardware y cámara pendientes de integración.",
                )
              }
            >
              Escaneo opcional
            </button>
          </div>
          {creating && (
            <form
              className={styles.card}
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                act(() => {
                  const id = api.createReceipt(
                    session,
                    cedis,
                    String(f.get("source")),
                    String(f.get("product")),
                    Number(f.get("expected")),
                  );
                  setReceiptId(id);
                  setCreating(false);
                }, "Recepción creada. Captura el conteo físico.");
              }}
            >
              <h3>Nueva recepción · {warehouseName(cedis)}</h3>
              <div className={styles.fields}>
                <label>
                  Origen
                  <select name="source">
                    <option>Proveedor · Autopartes del Bajío</option>
                    <option>
                      {cedis === "cedis-morelia"
                        ? "CEDIS Uruapan"
                        : "CEDIS Morelia"}
                    </option>
                  </select>
                </label>
                <label>
                  Producto
                  <select name="product">
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.code} · {p.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Cantidad esperada
                  <input
                    name="expected"
                    type="number"
                    min="1"
                    step="1"
                    defaultValue="1"
                    required
                    disabled={!online}
                  />
                </label>
              </div>
              <button disabled={!online} className={styles.primary}>
                Crear recepción
              </button>
            </form>
          )}
          <div className={styles.grid}>
            {receipts
              .filter((r) => r.lines.some((l) => matching(l.productId)))
              .map((r) => (
                <article className={styles.card} key={r.id}>
                  <div className={styles.row}>
                    <h3>{r.id}</h3>
                    <span className={styles.badge}>
                      {r.status === "released" ? "Liberada" : "En conteo"}
                    </span>
                  </div>
                  <p>{r.source}</p>
                  <p>
                    {r.lines.length} productos ·{" "}
                    {
                      r.lines.filter(
                        (l) => l.received !== l.expected && !l.resolved,
                      ).length
                    }{" "}
                    diferencias pendientes
                  </p>
                  <button onClick={() => setReceiptId(r.id)}>
                    Abrir {r.id}
                  </button>
                </article>
              ))}
          </div>
          {!receipts.length && (
            <p className={styles.card}>
              Sin recepciones abiertas en este CEDIS. Puedes crear una
              recepción.
            </p>
          )}
          {detail && (
            <article className={styles.card}>
              <div className={styles.row}>
                <h3>Conteo de {detail.id}</h3>
                <button onClick={() => setReceiptId(null)}>
                  Cerrar detalle
                </button>
              </div>
              <p>
                1. Recibir físicamente → 2. Validar conteo → 3. Liberar
                existencia
              </p>
              {detail.lines
                .filter((l) => matching(l.productId))
                .map((l) => {
                  const p = products.find((p) => p.id === l.productId)!;
                  const locked = !online || detail.status === "released";
                  return (
                    <div className={styles.receiptLine} key={l.productId}>
                      <h4>
                        {p.code} · {p.name}
                      </h4>
                      <div className={styles.fields}>
                        <div>
                          Esperado
                          <strong className={styles.value}>{l.expected}</strong>
                        </div>
                        <label>
                          Recibido {p.code}
                          <input
                            aria-label={`Recibido ${p.code}`}
                            type="number"
                            min="0"
                            step="1"
                            value={l.received}
                            disabled={locked}
                            onChange={(e) =>
                              act(
                                () =>
                                  api.count(
                                    session,
                                    detail.id,
                                    p.id,
                                    Number(e.target.value),
                                    l.reason,
                                  ),
                                "Conteo actualizado.",
                              )
                            }
                          />
                        </label>
                        <div>
                          Diferencia
                          <strong className={styles.value}>
                            {l.received - l.expected}
                          </strong>
                        </div>
                      </div>
                      {l.received !== l.expected && (
                        <>
                          <label>
                            Motivo {p.code}
                            <input
                              value={l.reason}
                              disabled={locked}
                              onChange={(e) =>
                                act(
                                  () =>
                                    api.count(
                                      session,
                                      detail.id,
                                      p.id,
                                      l.received,
                                      e.target.value,
                                    ),
                                  "Motivo actualizado.",
                                )
                              }
                            />
                          </label>
                          <p>
                            {l.resolved
                              ? "Diferencia resuelta: se liberará la cantidad físicamente recibida."
                              : "Documenta el motivo y confirma la resolución."}
                          </p>
                          <button
                            disabled={locked || l.resolved || !l.reason.trim()}
                            onClick={() =>
                              act(
                                () => api.resolve(session, detail.id, p.id),
                                "Diferencia resuelta.",
                              )
                            }
                          >
                            Resolver diferencia {p.code}
                          </button>
                        </>
                      )}
                    </div>
                  );
                })}
              <button
                disabled={!online || detail.status === "released"}
                className={styles.primary}
                onClick={() =>
                  act(
                    () => api.releaseReceipt(session, detail.id),
                    "Recepción liberada. Existencia actualizada.",
                  )
                }
              >
                {detail.status === "released"
                  ? "Recepción liberada"
                  : "Liberar recepción"}
              </button>
            </article>
          )}
        </>
      )}
      {section === "Transferencias" && (
        <>
          <div className={styles.sectionHeading}>
            <h3>Solicitudes de distribuidores</h3>
            <span className={styles.badge}>
              Prioridad FIFO · más antiguas primero
            </span>
          </div>
          <div className={styles.grid}>
            {requests.map((r) => {
              const first = requests.find((x) => x.status === "ready");
              return (
                <article className={styles.card} key={r.id}>
                  <div className={styles.row}>
                    <h3>{r.id}</h3>
                    <span className={styles.badge}>
                      {statusNames[r.status]}
                    </span>
                  </div>
                  <p>
                    {r.destination} · Solicitud del {r.createdAt.slice(0, 10)}
                  </p>
                  <p>
                    {r.productId} · {r.quantity} unidades ·{" "}
                    {warehouseName(r.source)}
                  </p>
                  {r.status === "ready" ? (
                    <>
                      <p>
                        {first?.id === r.id
                          ? "Primera solicitud pendiente"
                          : "En espera de solicitudes anteriores"}
                      </p>
                      <button
                        disabled={!online || first?.id !== r.id}
                        onClick={() =>
                          act(
                            () => api.prepareRequest(session, r.id),
                            "Enviada a lista de asignación. Stock reservado.",
                          )
                        }
                      >
                        Preparar para lista de asignación
                      </button>
                    </>
                  ) : r.status === "assignment-pending" ? (
                    <>
                      <p>
                        Stock reservado. Pendiente de respuesta de Atención a
                        Clientes.
                      </p>
                      <button
                        disabled={!online}
                        onClick={() =>
                          act(
                            () => api.confirmAssignmentDemo(session, r.id),
                            "Respuesta demo: asignación confirmada.",
                          )
                        }
                      >
                        Simular respuesta de asignación confirmada
                      </button>
                    </>
                  ) : (
                    <p>
                      Asignación confirmada. Reserva conservada para
                      procesamiento operativo posterior.
                    </p>
                  )}
                </article>
              );
            })}
          </div>
          {!requests.length && (
            <p className={styles.card}>
              Sin solicitudes pendientes en {warehouseName(cedis)}.
            </p>
          )}
          <h3>Cargas a almacén móvil</h3>
          <div className={styles.grid}>
            {transfers.map((t) => (
              <article className={styles.card} key={t.id}>
                <div className={styles.row}>
                  <h3>{t.id}</h3>
                  <span className={styles.badge}>{statusNames[t.status]}</span>
                </div>
                <p>
                  {warehouseName(t.source)} → {warehouseName(t.destination)}
                </p>
                <p>
                  {products.find((p) => p.id === t.productId)?.code} ·{" "}
                  {t.quantity} unidades
                </p>
                <p>
                  Documentación de traslado:{" "}
                  {t.documentStatus === "valid"
                    ? "válida"
                    : t.documentStatus === "pending"
                      ? "pendiente"
                      : "no solicitada"}
                </p>
                {["preparing", "recount-required"].includes(t.status) && (
                  <label>
                    Cantidad de carga
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={t.quantity}
                      disabled={!online}
                      onChange={(e) =>
                        act(
                          () =>
                            api.transferQuantity(
                              session,
                              t.id,
                              Number(e.target.value),
                            ),
                          "Conteo de carga actualizado.",
                        )
                      }
                    />
                  </label>
                )}
                {t.status === "preparing" && (
                  <button
                    disabled={!online}
                    className={styles.primary}
                    onClick={() => transferAction(t.id, "review")}
                  >
                    Reservar y enviar a revisión del chofer
                  </button>
                )}
                {t.status === "driver-review" && (
                  <div className={styles.simulation}>
                    <strong>Respuesta simulada del chofer</strong>
                    <p>
                      Representa una respuesta recibida desde su aplicación
                      móvil.
                    </p>
                    <div className={styles.actions}>
                      <button
                        disabled={!online}
                        onClick={() => transferAction(t.id, "accept")}
                      >
                        Simular aceptación
                      </button>
                      <button
                        disabled={!online}
                        onClick={() => transferAction(t.id, "reject")}
                      >
                        Simular rechazo por diferencia
                      </button>
                    </div>
                  </div>
                )}
                {t.status === "recount-required" && (
                  <>
                    <p>
                      Reserva liberada. Cuenta nuevamente la carga y registra la
                      cantidad correcta.
                    </p>
                    <button
                      disabled={!online}
                      onClick={() => transferAction(t.id, "recount")}
                    >
                      Confirmar reconteo
                    </button>
                  </>
                )}
                {t.status === "documentation-pending" && (
                  <>
                    <p>La salida requiere documentación válida.</p>
                    <button
                      disabled={!online}
                      onClick={() => transferAction(t.id, "document")}
                    >
                      Simular documentación válida recibida
                    </button>
                  </>
                )}
                {t.status === "departure-authorized" && (
                  <button
                    disabled={!online}
                    className={styles.primary}
                    onClick={() => transferAction(t.id, "depart")}
                  >
                    Confirmar salida de la unidad
                  </button>
                )}
                {t.status === "departed" && (
                  <p className={styles.success}>
                    Transferencia confirmada. Existencia del móvil actualizada.
                  </p>
                )}
              </article>
            ))}
          </div>
          {!transfers.length && (
            <p className={styles.card}>Sin cargas a móvil en este CEDIS.</p>
          )}
        </>
      )}
      {section === "Inventario" && (
        <>
          <div className={styles.toolbar}>
            {search}
            <label>
              Almacén a consultar
              <select
                value={inventoryWarehouse}
                onChange={(e) =>
                  setInventoryWarehouse(e.target.value as Warehouse)
                }
              >
                {warehouses.map((w) => (
                  <option key={w} value={w}>
                    {warehouseName(w)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className={styles.grid}>
            {products
              .filter((p) => matching(p.id))
              .map((p) => {
                const s = state.stock[inventoryWarehouse][p.id];
                return (
                  <article className={styles.card} key={p.id}>
                    <div className={styles.row}>
                      <span className={styles.code}>{p.code}</span>
                      <span className={styles.badge}>
                        {s.onHand - s.reserved <= 6
                          ? "Stock crítico"
                          : "Disponible"}
                      </span>
                    </div>
                    <h3>{p.name}</h3>
                    <p>
                      {warehouseName(inventoryWarehouse)} · {s.location}
                    </p>
                    <div className={styles.stock}>
                      <div>
                        Disponible<strong>{s.onHand - s.reserved}</strong>
                      </div>
                      <div>
                        Reservado<strong>{s.reserved}</strong>
                      </div>
                      <div>
                        En tránsito<strong>{s.inTransit}</strong>
                      </div>
                    </div>
                    <p>
                      Diferencias pendientes:{" "}
                      {state.receipts
                        .filter(
                          (r) =>
                            r.destination === inventoryWarehouse &&
                            r.status === "counting",
                        )
                        .flatMap((r) => r.lines)
                        .filter((l) => l.productId === p.id && !l.resolved)
                        .reduce(
                          (sum, l) => sum + Math.abs(l.received - l.expected),
                          0,
                        )}{" "}
                      unidades
                    </p>
                    <small>
                      Los cambios se registran desde recepciones o
                      transferencias trazables.
                    </small>
                  </article>
                );
              })}
          </div>
          {!products.some((p) => matching(p.id)) && (
            <p>No hay productos que coincidan.</p>
          )}
        </>
      )}
      {section === "Más" && (
        <div className={styles.grid}>
          <article className={styles.card}>
            <h3>Operación conectada</h3>
            <p>
              PWA operativa con conexión obligatoria. El estado de conexión se
              controla desde la barra superior.
            </p>
            <p>
              Demo local: los datos se reinician al cerrar la sesión o recargar.
              No se comunica con Odoo.
            </p>
          </article>
          <article className={styles.card}>
            <h3>Escaneo opcional</h3>
            <p>
              Consulta productos por nombre o código. La captura de cámara y los
              dispositivos de escaneo se integrarán cuando se confirme el
              hardware.
            </p>
            <button onClick={() => navigate("Inventario")}>
              Buscar en inventario
            </button>
          </article>
        </div>
      )}
      {["Recepciones", "Inventario", "Transferencias", "Más"].includes(
        section,
      ) && (
        <article className={styles.card}>
          <h3>Movimientos recientes</h3>
          {state.movements.length === 0 ? (
            <p>Sin movimientos registrados en esta sesión.</p>
          ) : (
            <ol className={styles.movements}>
              {state.movements.slice(0, 20).map((m, i) => (
                <li key={`${m.timestamp}-${i}`}>
                  <strong>
                    {m.type} · {m.reference}
                  </strong>
                  <p>
                    {products.find((p) => p.id === m.productId)?.code} ·
                    Cantidad: {m.quantity} · {m.origin} → {m.destination}
                  </p>
                  {m.differenceReason && <p>Motivo: {m.differenceReason}</p>}
                  {m.interventionReason && (
                    <p>Intervención gerencial: {m.interventionReason}</p>
                  )}
                  {m.documentStatus && (
                    <p>
                      Documentación:{" "}
                      {m.documentStatus === "valid"
                        ? "válida"
                        : m.documentStatus === "pending"
                          ? "pendiente"
                          : "no solicitada"}
                    </p>
                  )}
                  <small>
                    {m.employee} · Empleado {m.employeeNumber} ·{" "}
                    {m.role === "gerencia" ? "Gerencia" : "Almacén"} ·{" "}
                    {new Date(m.timestamp).toLocaleString("es-MX")}
                  </small>
                </li>
              ))}
            </ol>
          )}
        </article>
      )}
    </div>
  );
}
