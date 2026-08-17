# Ruta y vendedor

## Propósito

Permitir al vendedor/chofer operar su ruta y ventas móviles con trazabilidad hacia Odoo.

## Usuario

Chofer o vendedor de ruta autorizado.

## Acciones permitidas

Consultar ruta, clientes y carga; capturar ventas, entregas y cobros sujetos a las validaciones del servidor.

## Permisos y límites

No decide crédito, razón social fiscal, descuentos excepcionales ni movimientos de almacén fuera de su flujo autorizado.

## Reglas relevantes

La ruta aplica las reglas de venta, crédito y cobranza descritas en [[04 Flujos y reglas/Ventas, crédito y cobranza]].

## Conectividad

La aplicación Android de Ruta puede conservar una **cola local** ante desconexión y sincroniza las operaciones cuando vuelve la conexión.

## Estado y mockup

**Mockup implementado; diseño aprobado por el usuario.** [Abrir mockup](../../../mockups/vafri-ruta.html).

## Especificación fuente

[Especificación de Ruta y vendedor](../../superpowers/specs/2026-08-11-vafri-ruta-mockup-design.md) y [plan de implementación](../../superpowers/plans/2026-08-11-vafri-ruta-mockup.md).

## Dependencias

Odoo.sh, módulos personalizados de ventas/rutas, clientes y existencias de [[04 Flujos y reglas/Inventario, almacenes y cargas]].

## Referencia

[[99 Fuentes/Índice de fuentes]] y [[04 Flujos y reglas/Conectividad y aplicaciones]].
