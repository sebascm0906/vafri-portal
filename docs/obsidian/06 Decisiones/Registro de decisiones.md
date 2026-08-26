# Registro de decisiones

Las decisiones confirmadas de diseño rigen la implementación actual. La [propuesta comercial](<../99 Fuentes/propuesta_vafri_odoo.tex>) se conserva como fuente histórica y comercial, sin reescribirla.

| Fecha | Decisión | Estado | Impacto | Fuente |
| --- | --- | --- | --- | --- |
| 2026-08-14 | Odoo.sh y los módulos personalizados son la fuente de verdad para desarrollo, despliegue y validaciones sensibles. | Confirmada | Arquitectura y todos los portales. | [[04 Flujos y reglas/Conectividad y aplicaciones]]; [propuesta comercial](<../99 Fuentes/propuesta_vafri_odoo.tex>) |
| 2026-08-14 | La entidad operativa de almacén es neutral; se conserva la compañía estándar de `stock.warehouse`, sin eliminarla ni vaciarla. | Confirmada | Inventario y multiempresa. | [[04 Flujos y reglas/Inventario, almacenes y cargas]]; [propuesta comercial](<../99 Fuentes/propuesta_vafri_odoo.tex>) |
| 2026-08-14 | Si el cliente solicita factura, se usa la Sociedad S.A. de C.V. asignada; sin factura, se registra por la ruta RESICO asignada. | Confirmada | Fiscal, rutas y Contabilidad. | [[04 Flujos y reglas/Fiscal y multiempresa]]; [propuesta comercial](<../99 Fuentes/propuesta_vafri_odoo.tex>) |
| 2026-08-14 | Una corrección fiscal de Contabilidad exige motivo y bitácora, sin aprobación posterior. | Confirmada | Auditoría fiscal. | [[04 Flujos y reglas/Autorizaciones y auditoría]] |
| 2026-08-14 | El doble 10% equivale a 19% y lo determina el vendedor. | Confirmada | Ventas y Ruta. | [[04 Flujos y reglas/Ventas, crédito y cobranza]]; [propuesta comercial](<../99 Fuentes/propuesta_vafri_odoo.tex>) |
| 2026-08-14 | El crédito queda bloqueado hasta la tercera compra; después se calcula con el promedio de compras y el historial al corriente. | Confirmada | Crédito y cobranza. | [[04 Flujos y reglas/Ventas, crédito y cobranza]] |
| 2026-08-14 | El semáforo es 0–29 verde, 30–59 amarillo y 60+ rojo; bloquea la venta. | Confirmada | Crédito y cobranza. | [[04 Flujos y reglas/Ventas, crédito y cobranza]]; [propuesta comercial](<../99 Fuentes/propuesta_vafri_odoo.tex>) |
| 2026-08-14 | El chofer acepta o rechaza la carga; una diferencia rechazada exige reconteo antes de salida o documentación. | Confirmada | Almacén y Ruta. | [[04 Flujos y reglas/Inventario, almacenes y cargas]] |
| 2026-08-14 | Subgerencia es solo lectura: mantiene visibilidad de Gerencia sin escritura; sus exportaciones/compartir son demostrativos. | Confirmada | Permisos y tableros. | [[04 Flujos y reglas/Autorizaciones y auditoría]] |
| 2026-08-14 | Android Ruta puede usar cola local; los PWA internos operan en línea y sin cola local. | Confirmada | Conectividad por portal. | [[04 Flujos y reglas/Conectividad y aplicaciones]] |

## Precedencia sobre frases históricas de la propuesta

La decisión de implementación **doble 10% = 19%** sustituye la frase menos precisa de la propuesta sobre doble 10%, sin alterar la fuente histórica: prevalece para implementar [[04 Flujos y reglas/Ventas, crédito y cobranza]] y conserva enlace a la [propuesta comercial](<../99 Fuentes/propuesta_vafri_odoo.tex>).

Las decisiones de implementación **0–29 / 30–59 / 60+** sustituyen los rangos históricos menos precisos de la propuesta: prevalecen para implementar [[04 Flujos y reglas/Ventas, crédito y cobranza]] sin alterar la [propuesta comercial](<../99 Fuentes/propuesta_vafri_odoo.tex>).

## Pendiente de confirmar

- Empresas y regímenes definitivos, almacenes/ubicaciones, documentos y separación multiempresa.
- Consumo y condiciones de Finkok, certificados, datos fiscales, corte de Distribuidores y responsables de excepción.
- Matriz de permisos/evidencia, reportes definitivos, condiciones de compra, comisiones y mantenimiento posterior.

## Referencia

[[05 Proyecto comercial/Riesgos y pendientes]] y [[99 Fuentes/Índice de fuentes]].
