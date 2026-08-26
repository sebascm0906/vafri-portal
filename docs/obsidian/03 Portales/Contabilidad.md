# Contabilidad

## Propósito

Consultar y aplicar la operación fiscal/cobranza permitida, incluida la corrección excepcional de razón social.

## Usuario

Personal autorizado de Contabilidad.

## Acciones permitidas

Validar y aplicar cobros, consultar cuenta por cobrar y registrar una corrección fiscal excepcional.

## Permisos y límites

No aprueba excepciones, no cambia precios/descuentos, no prepara cargas ni modifica inventario o rutas. No realiza conciliación bancaria.

## Reglas relevantes

Una corrección de razón social exige motivo y bitácora, se aplica de inmediato y no requiere aprobación posterior. Sólo un cobro **Aplicado** modifica saldo, cuenta por cobrar y semáforo de crédito.

## Conectividad

PWA interna en línea: sin conexión bloquea captura y no crea cola local.

## Estado y mockup

**Mockup implementado; pendiente de revisión documental.** [Abrir mockup](../../../mockups/vafri-contabilidad.html).

## Especificación fuente

[Especificación de Contabilidad](../../superpowers/specs/2026-08-14-vafri-contabilidad-pwa-mockup-design.md) y [plan de implementación](../../superpowers/plans/2026-08-14-vafri-contabilidad-pwa-mockup.md).

## Dependencias

Odoo.sh, cuentas por cobrar, documentos fiscales y [[04 Flujos y reglas/Fiscal y multiempresa]].

## Referencia

[[99 Fuentes/Índice de fuentes]] y [[04 Flujos y reglas/Autorizaciones y auditoría]].
