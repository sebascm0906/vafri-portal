# Almacén

## Propósito

Controlar recepciones, disponibilidad, transferencias y cargas a unidades móviles sin revelar decisiones fiscales.

## Usuario

Almacenista autorizado.

## Acciones permitidas

Consultar existencias, preparar transferencias, procesar recepciones y preparar cargas sugeridas o producto adicional disponible.

## Permisos y límites

No asigna razón social, fecha fiscal ni realiza ajustes irrestrictos de inventario. Las diferencias se atienden desde una recepción o reconteo trazable.

## Reglas relevantes

La carga sugerida proviene de preventas; puede sumar producto adicional sólo si hay disponibilidad. El chofer **acepta o rechaza** la carga completa; un rechazo por diferencia obliga a **reconteo**, sin salida ni documento autorizado.

## Conectividad

PWA interna en línea: sin conexión bloquea la captura y no crea cola local.

## Estado y mockup

**Mockup implementado; diseño aprobado por el usuario.** [Abrir mockup](../../../mockups/vafri-almacen.html).

## Especificación fuente

[Especificación de Almacenista](../../superpowers/specs/2026-08-12-vafri-almacenista-pwa-mockup-design.md) y [plan de implementación](../../superpowers/plans/2026-08-12-vafri-almacenista-pwa-mockup.md).

## Dependencias

[[04 Flujos y reglas/Inventario, almacenes y cargas]], Odoo.sh, permisos, disponibilidades y la respuesta de Ruta.

## Referencia

[[99 Fuentes/Índice de fuentes]] y [[04 Flujos y reglas/Conectividad y aplicaciones]].
