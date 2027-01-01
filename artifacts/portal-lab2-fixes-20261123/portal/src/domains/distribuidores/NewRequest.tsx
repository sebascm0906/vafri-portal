"use client";
import { useEffect, useRef, useState } from "react";
import {
  DistributorError,
  type CatalogItem,
  type CatalogPage,
  type DistributorApi,
  type Ordering,
  type Submission,
  type Submitted,
} from "./real-api";
import styles from "./distribuidores.module.css";
import ui from "./DistributorReal.module.css";

type Draft = { item: CatalogItem; quantity: string };
/** `pending` is a request already sent whose answer never arrived: it is only ever resent unchanged. */
type Saved = { draft: Draft[]; pending: Submission | null };
const EMPTY: Saved = { draft: [], pending: null };

const storageKey = (api: DistributorApi) =>
  `vafri-distributor-draft:${api.scope.identityId}:${api.scope.accessId}`;
function load(api: DistributorApi): Saved {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey(api)) ?? "null");
    return Array.isArray(saved?.draft) ? saved : EMPTY;
  } catch {
    return EMPTY;
  }
}
function store(api: DistributorApi, saved: Saved) {
  try {
    if (saved.draft.length)
      sessionStorage.setItem(storageKey(api), JSON.stringify(saved));
    else sessionStorage.removeItem(storageKey(api));
  } catch {}
}
const pieces = (value: string, max: number) =>
  /^[1-9]\d*$/.test(value.trim()) && Number(value) <= max ? Number(value) : null;
const detail = (item: CatalogItem) =>
  [item.brand, item.formula, item.fmsi && `FMSI ${item.fmsi}`]
    .filter(Boolean)
    .join(" · ");
const failure = (code: string) =>
  (
    ({
      unauthenticated:
        "Tu sesión terminó. Ingresa de nuevo desde el portal; tu lista sigue guardada en esta pestaña.",
      forbidden: "Este acceso ya no está autorizado.",
      no_open_cutoff:
        "El corte cerró antes de enviar. Contacta a Atención a Cliente; tu lista sigue aquí.",
      product_unavailable:
        "Los productos marcados ya no están disponibles. Quítalos y vuelve a enviar.",
      invalid_request: "Revisa los productos y las cantidades.",
      conflict:
        "Este envío ya se había registrado con otros productos. Revisa tus solicitudes antes de enviar otra.",
    }) as Record<string, string>
  )[code];

export function NewRequest({
  api,
  ordering,
  closed,
  disabled,
  onSent,
}: {
  api: DistributorApi;
  ordering: Ordering;
  closed: boolean;
  disabled: boolean;
  onSent: (result: Submitted) => void;
}) {
  const [saved, setSaved] = useState<Saved>(() => load(api));
  const { draft, pending } = saved;
  const [query, setQuery] = useState("");
  const [page, setPage] = useState<CatalogPage | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [error, setError] = useState("");
  const [refused, setRefused] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const inFlight = useRef(false);
  const search = useRef<AbortController | null>(null);

  // The latest list, so that several quick clicks before a redraw all count.
  const latest = useRef(saved);
  function change(next: Saved) {
    latest.current = next;
    setSaved(next);
    store(api, next);
  }
  function edit(update: (draft: Draft[]) => Draft[]) {
    if (!latest.current.pending)
      change({ draft: update(latest.current.draft), pending: null });
  }
  async function find(text: string, offset: number) {
    search.current?.abort();
    const control = new AbortController();
    search.current = control;
    setSearching(true);
    setSearchError("");
    try {
      const result = await api.catalog(text, offset, control.signal);
      if (control.signal.aborted) return;
      setPage((old) =>
        offset && old
          ? { ...result, items: [...old.items, ...result.items] }
          : result,
      );
    } catch (e) {
      if (control.signal.aborted) return;
      const code = e instanceof DistributorError ? e.code : "";
      setSearchError(
        failure(code) ?? "No se pudo consultar el catálogo. Intenta de nuevo.",
      );
    } finally {
      if (!control.signal.aborted) setSearching(false);
    }
  }
  const text = query.trim();
  useEffect(() => {
    const timer = setTimeout(() => {
      if (text.length >= 2) void find(text, 0);
    }, 300);
    return () => {
      clearTimeout(timer);
      search.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, api]);

  const locked = disabled || sending || closed || !!pending;
  const full = draft.length >= ordering.maxLines;
  const ready =
    draft.length > 0 &&
    draft.every((row) => pieces(row.quantity, ordering.maxQuantity));
  const mixed = new Set(draft.map((row) => row.item.requestClass)).size > 1;

  async function send() {
    if (inFlight.current || disabled || (!pending && (!ready || closed))) return;
    const submission = pending ?? {
      requestId: crypto.randomUUID(),
      lines: draft.map((row) => ({
        productId: row.item.id,
        quantity: Number(row.quantity),
      })),
    };
    inFlight.current = true;
    setSending(true);
    setError("");
    setRefused([]);
    // Saved before sending: after a reload or a lost answer the same request is resent, never a second one.
    change({ draft, pending: submission });
    try {
      const result = await api.submit(submission);
      change(EMPTY);
      setQuery("");
      setPage(null);
      onSent(result);
    } catch (e) {
      const code = e instanceof DistributorError ? e.code : "";
      const known = failure(code);
      if (known) {
        // Nothing was saved, so the list can be edited again. Without access an earlier uncertain send stays unknown.
        change({
          draft,
          pending: ["unauthenticated", "forbidden"].includes(code) ? pending : null,
        });
        if (e instanceof DistributorError) setRefused(e.productIds);
        setError(known);
      } else
        setError(
          "No se pudo confirmar si la solicitud llegó. Pulsa Reintentar envío: no se duplica.",
        );
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  }

  const format = (value: string, zone: string) =>
    new Intl.DateTimeFormat("es-MX", {
      timeZone: zone,
      dateStyle: "full",
      timeStyle: "short",
    }).format(new Date(value));
  return (
    <div className={ui.order}>
      <section className={styles.card}>
        <h2>Nueva solicitud</h2>
        {ordering.period && !closed ? (
          <p>
            Corte: {format(ordering.period.cutoff, ordering.period.timeZone)}
            {ordering.period.region && ` · ${ordering.period.region}`}
          </p>
        ) : (
          <p role="alert">
            No hay un corte abierto, por eso no puedes enviar solicitudes.
            Contacta a Atención a Cliente.
          </p>
        )}
        <label>
          Buscar producto
          <input
            type="search"
            value={query}
            maxLength={100}
            placeholder="Clave, FMSI, marca o nombre"
            onChange={(e) => {
              setQuery(e.target.value);
              if (e.target.value.trim().length < 2) {
                setPage(null);
                setSearching(false);
                setSearchError("");
              }
            }}
          />
        </label>
        {searching && <p role="status">Buscando…</p>}
        {searchError && <p role="alert">{searchError}</p>}
        {page && text.length >= 2 && (
          <>
            {!page.items.length && !searching && (
              <p>No encontramos «{text}». Prueba con la clave o el FMSI.</p>
            )}
            <ul className={`${ui.products} ${ui.results}`} aria-label="Resultados">
              {page.items.map((item) => {
                const added = draft.some((row) => row.item.id === item.id);
                return (
                  <li key={item.id}>
                    <span>
                      <strong>{item.code}</strong> {item.name}
                      <small>{detail(item)}</small>
                    </span>
                    <button
                      disabled={locked || added || full}
                      aria-label={`Agregar ${item.code} ${item.name} ${detail(item)}`.trim()}
                      onClick={() =>
                        edit((rows) =>
                          rows.length >= ordering.maxLines ||
                          rows.some((row) => row.item.id === item.id)
                            ? rows
                            : [...rows, { item, quantity: "1" }],
                        )
                      }
                    >
                      {added ? "Agregado" : "Agregar"}
                    </button>
                  </li>
                );
              })}
            </ul>
            {page.nextOffset !== null && (
              <button
                disabled={searching}
                onClick={() => void find(text, page.nextOffset ?? 0)}
              >
                Ver más productos
              </button>
            )}
          </>
        )}
      </section>
      <section className={styles.card}>
        <h2>Tu lista ({draft.length})</h2>
        {!draft.length && <p>Busca un producto y agrégalo.</p>}
        {full && <p>Llegaste al máximo de {ordering.maxLines} productos.</p>}
        <ul className={ui.products} aria-label="Tu lista">
          {draft.map((row) => {
            const valid = pieces(row.quantity, ordering.maxQuantity) !== null;
            return (
              <li key={row.item.id}>
                <span>
                  <strong>{row.item.code}</strong> {row.item.name}
                  <small>{detail(row.item)}</small>
                  {refused.includes(row.item.id) && (
                    <small className={ui.problem}>Ya no está disponible</small>
                  )}
                  {!valid && (
                    <small className={ui.problem}>
                      Escribe un número entero de 1 a{" "}
                      {ordering.maxQuantity.toLocaleString("es-MX")}
                    </small>
                  )}
                </span>
                <label className={ui.quantity}>
                  {row.item.unit === "pieza" ? "Piezas" : row.item.unit}
                  <input
                    inputMode="numeric"
                    aria-label={`Cantidad de ${row.item.code} ${row.item.name} ${detail(row.item)}`.trim()}
                    aria-invalid={!valid}
                    value={row.quantity}
                    disabled={locked}
                    onChange={(e) =>
                      edit((rows) =>
                        rows.map((d) =>
                          d.item.id === row.item.id
                            ? { ...d, quantity: e.target.value }
                            : d,
                        ),
                      )
                    }
                  />
                </label>
                <button
                  disabled={disabled || sending || !!pending}
                  aria-label={`Quitar ${row.item.code} ${row.item.name} ${detail(row.item)}`.trim()}
                  onClick={() =>
                    edit((rows) => rows.filter((d) => d.item.id !== row.item.id))
                  }
                >
                  Quitar
                </button>
              </li>
            );
          })}
        </ul>
        {mixed && (
          <p>
            Se enviará como dos solicitudes: el misceláneo va aparte de pastas
            y tacón.
          </p>
        )}
        {draft.length > 0 && (
          <p>
            Enviar no aparta existencias. Después confirma si requieres factura
            y tu razón social.
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        {pending && !sending && !error && (
          <p role="alert">
            Quedó un envío sin confirmar. Pulsa Reintentar envío: no se duplica.
          </p>
        )}
        {draft.length > 0 && (
          <button
            className={styles.primary}
            disabled={disabled || sending || (!pending && (!ready || closed))}
            onClick={() => void send()}
          >
            {sending
              ? "Enviando…"
              : pending
                ? "Reintentar envío"
                : "Enviar solicitud"}
          </button>
        )}
      </section>
    </div>
  );
}
