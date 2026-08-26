# Distribuidores

## Propósito

Permitir al distribuidor consultar solicitudes pendientes y definir la razón social de destino de su material en cola fiscal.

## Usuario

Distribuidor cliente de Vafri autorizado.

## Acciones permitidas

Consultar solicitudes pendientes y confirmar si requiere factura, así como seleccionar su razón social de destino antes del corte operativo.

## Permisos y límites

No descuenta inventario definitivamente ni procesa timbrado o cobranza. Después del horario límite de Vafri la asignación queda bloqueada; las solicitudes sin confirmación permanecen en cola.

## Reglas relevantes

El material espera en la cola fiscal y se atiende FIFO: primero órdenes acumuladas de semanas anteriores y después órdenes nuevas.

## Conectividad

El comportamiento técnico de conectividad está **Pendiente de confirmar**; el alcance comercial sólo define el portal básico y la cola fiscal.

## Estado y mockup

Alcance comercial definido; **mockup pendiente**. No existe especificación, plan ni mockup de este portal.

## Especificación fuente

La única fuente disponible es la [propuesta comercial versionada](../99 Fuentes/propuesta_vafri_odoo.tex), en sus apartados de portal básico y cola fiscal de distribuidores.

## Dependencias

[[04 Flujos y reglas/Fiscal y multiempresa]], [[04 Flujos y reglas/Inventario, almacenes y cargas]] y Odoo.sh.

## Referencia

[[99 Fuentes/Índice de fuentes]] y [[04 Flujos y reglas/Conectividad y aplicaciones]].
