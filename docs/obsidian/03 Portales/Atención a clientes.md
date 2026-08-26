# Atención a clientes

## Propósito

Centralizar consultas, preventas, altas de cliente y la confirmación fiscal posterior.

## Usuario

Personal autorizado de Atención a Clientes.

## Acciones permitidas

Capturar preventas, corregir datos de cliente, revisar altas enviadas por vendedores y activar solicitudes aprobadas.

## Permisos y límites

Una preventa no reserva ni descuenta inventario, ni permite precios o descuentos. El usuario no fuerza una línea de crédito.

## Reglas relevantes

Una alta aprobada activa al cliente, pero su crédito queda bloqueado hasta cumplir la elegibilidad de [[04 Flujos y reglas/Ventas, crédito y cobranza]]. La preventa alimenta carga sugerida, no una asignación fiscal inmediata.

## Conectividad

PWA interna en línea: sin conexión bloquea captura y no conserva cola local.

## Estado y mockup

**Mockup implementado; diseño aprobado por el usuario.** [Abrir mockup](../../../mockups/vafri-atencion-clientes.html).

## Especificación fuente

[Especificación de Atención a Clientes](../../superpowers/specs/2026-08-12-vafri-atencion-clientes-pwa-mockup-design.md) y [plan de implementación](../../superpowers/plans/2026-08-12-vafri-atencion-clientes-pwa-mockup.md).

## Dependencias

Odoo.sh, clientes y rutas, [[04 Flujos y reglas/Ventas, crédito y cobranza]] y [[04 Flujos y reglas/Fiscal y multiempresa]].

## Referencia

[[99 Fuentes/Índice de fuentes]] y [[04 Flujos y reglas/Conectividad y aplicaciones]].
