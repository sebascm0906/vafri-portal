"use client";
import { useState } from "react";
import type { PortalDomainProps } from "../portal-domain";
import { AlmacenPortal } from "../almacen/AlmacenPortal";
import { ExecutivePortal } from "./ExecutivePortal";
import styles from "./gerencia.module.css";

const sections = [
  "Inicio",
  "Recepciones",
  "Transferencias",
  "Inventario",
  "Más",
];
/** Both domains stay mounted: navigation never resets in-memory operations. */
export function GerenciaPortal(context: PortalDomainProps) {
  const [warehouseSection, setWarehouseSection] = useState("Inicio");
  const warehousesOpen = context.section === "Almacenes";
  const [executiveSection, setExecutiveSection] = useState(context.section);
  // Retain the visible executive subtree (including unsent comments) while consulting stock.
  if (!warehousesOpen && executiveSection !== context.section) {
    setExecutiveSection(context.section);
  }
  return (
    <>
      <div hidden={warehousesOpen}>
        <ExecutivePortal
          {...context}
          section={warehousesOpen ? executiveSection : context.section}
        />
      </div>
      <div hidden={!warehousesOpen}>
        <nav aria-label="Secciones de almacenes" className={styles.navigation}>
          {sections.map((section) => (
            <button
              key={section}
              aria-current={warehouseSection === section ? "page" : undefined}
              onClick={() => setWarehouseSection(section)}
            >
              {section === "Inicio"
                ? "Resumen"
                : section === "Más"
                  ? "Bitácora"
                  : section}
            </button>
          ))}
        </nav>
        <AlmacenPortal
          {...context}
          section={warehouseSection}
          navigate={setWarehouseSection}
        />
      </div>
    </>
  );
}
