"use client";
import type { PortalDefinition } from "@/portals";
import type { PortalDomainProps } from "@/domains/portal-domain";
import { AlmacenPortal } from "@/domains/almacen/AlmacenPortal";
import { AtencionPortal } from "@/domains/atencion/AtencionPortal";
import { ContabilidadPortal } from "@/domains/contabilidad/ContabilidadPortal";
import { DistributorPortal } from "@/domains/distribuidores/DistributorPortal";
import { GerenciaPortal } from "@/domains/executive/GerenciaPortal";
import { ExecutivePortal } from "@/domains/executive/ExecutivePortal";
import { OperationalShell } from "./OperationalShell";

function Domain(context: PortalDomainProps) {
  switch (context.session.role) {
    case "distribuidores":
      return <DistributorPortal {...context} />;
    case "almacen":
      return <AlmacenPortal {...context} />;
    case "atencion":
      return <AtencionPortal {...context} />;
    case "contabilidad":
      return <ContabilidadPortal {...context} />;
    case "gerencia":
      return <GerenciaPortal {...context} />;
    case "subgerencia":
      return <ExecutivePortal {...context} />;
  }
}

export function PortalExperience({ portal }: { portal: PortalDefinition }) {
  return (
    <OperationalShell portal={portal}>
      {(context) => <Domain {...context} />}
    </OperationalShell>
  );
}
