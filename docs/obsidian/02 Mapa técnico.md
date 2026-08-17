# Mapa técnico

**Estado:** mapa inicial de arquitectura; los enlaces de dominio aún son `Próximamente documentado` hasta que existan sus notas de detalle.

```mermaid
flowchart TD
  O[Odoo Enterprise / Odoo.sh] --> S[Módulos estándar]
  O --> C[Módulos personalizados]
  S --> M[Multiempresa]
  S --> W[Almacenes]
  S --> V[Ventas / cobranza]
  S --> F[Fiscal]
  C --> P[PWA internos]
  C --> D[Distribuidores]
  C --> A[Android Ruta]
  M --> F
  W --> V
  V --> P
  F --> D
  W --> A
```

## Principios técnicos

- Odoo Enterprise / Odoo.sh y sus módulos son la fuente de verdad para la operación.
- La entidad operativa técnica neutral de almacén conserva el modelo estándar: no se elimina la compañía de `stock.warehouse`.
- El alcance de **3 S.A. de C.V. y 6 RESICO** queda **a confirmar/configurar** dentro de la configuración multiempresa.
- Los PWA internos operan **en línea** y no usan cola local; Android Ruta puede usar una **cola local** ante desconexión.
- Las acciones de reportes y exportación de Gerencia y Subgerencia son **demostrativas** en los mockups; no integran archivos ni red productiva.

## Dominios por documentar

- Flujos y reglas — `Próximamente documentado`: [[04 Flujos y reglas/Ventas, crédito y cobranza]], [[04 Flujos y reglas/Inventario, almacenes y cargas]], [[04 Flujos y reglas/Fiscal y multiempresa]], [[04 Flujos y reglas/Autorizaciones y auditoría]], [[04 Flujos y reglas/Conectividad y aplicaciones]]
- Portales — `Próximamente documentado`: [[03 Portales/Ruta y vendedor]], [[03 Portales/Almacén]], [[03 Portales/Atención a clientes]], [[03 Portales/Contabilidad]], [[03 Portales/Gerencia]], [[03 Portales/Subgerencia]], [[03 Portales/Distribuidores]]

## Cómo navegar

Siga el Mermaid para ubicar el dominio y consulte las fuentes versionadas antes de convertir una suposición técnica en decisión de implementación. Vea [[99 Fuentes/Índice de fuentes]].
