# Mapa ejecutivo

**Estado:** mapa de contexto; los portales ya tienen notas de detalle. Los destinos comerciales y de decisiones marcados como `Próximamente documentado` aún son stubs de navegación.

```mermaid
flowchart TD
  V[Vafri] --> E[Mapa ejecutivo]
  V --> T[Mapa técnico]
  E --> C[Cotización y pagos]
  E --> P[Portales]
  E --> F[Fases y prioridades]
  E --> R[Riesgos, supuestos y decisiones]
  T --> O[Odoo.sh y módulos]
  T --> G[Flujos y reglas]
```

## Panorama comercial

- Honorarios de implementación: **$178,000 MXN**, hasta **190 horas** en **90 días**.
- Esquema de pago: **40% / 30% / 30%**.
- **Odoo.sh** y el timbrado **Finkok** son costos externos al honorario de implementación.

## Portales y estado

| Portal | Estado actual |
| --- | --- |
| Ruta y vendedor | Mockup implementado; diseño aprobado por el usuario. |
| Almacén | Mockup implementado; diseño aprobado por el usuario. |
| Atención a clientes | Mockup implementado; diseño aprobado por el usuario. |
| Contabilidad | Mockup implementado; pendiente de revisión documental. |
| Gerencia | Mockup implementado; pendiente de revisión documental. |
| Subgerencia | Mockup implementado; diseño aprobado para implementación, solo lectura. |
| Distribuidores | Alcance comercial definido; mockup pendiente. |

## Fases y prioridades

La prioridad es liberar operación funcional y productiva dentro de 90 días, con entregables por fase y control formal de alcance. El desglose por fases y prioridades queda `Próximamente documentado`: [[05 Proyecto comercial/Fases y entregables]].

## Riesgos, supuestos y decisiones pendientes

Riesgos principales: crecimiento no controlado de alcance, calidad de datos fuente, confirmación fiscal/Finkok y configuraciones de almacén. Supuestos y decisiones pendientes incluyen la confirmación de proveedores externos, configuración multiempresa y reportes finales. Detalle `Próximamente documentado`: [[05 Proyecto comercial/Riesgos y pendientes]] y [[06 Decisiones/Registro de decisiones]].

## Destinos de detalle

- Cotización y pagos — `Próximamente documentado`: [[05 Proyecto comercial/Cotización y pagos]]
- Alcance y supuestos — `Próximamente documentado`: [[05 Proyecto comercial/Alcance, supuestos y exclusiones]]
- Portales — [[03 Portales/Ruta y vendedor]], [[03 Portales/Almacén]], [[03 Portales/Atención a clientes]], [[03 Portales/Contabilidad]], [[03 Portales/Gerencia]], [[03 Portales/Subgerencia]], [[03 Portales/Distribuidores]]

## Cómo navegar

Los portales enlazan a sus notas vigentes; los enlaces comerciales y de decisiones siguen siendo rutas previstas. Para cifras, condiciones y alcance comercial, consulte [[99 Fuentes/Índice de fuentes]].
