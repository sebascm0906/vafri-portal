# Inventario, almacenes y cargas

## Confirmado

- El modelo stock.warehouse conserva la compañía para la entidad operativa técnica neutral; no elimina ni vacía ese campo estándar de Odoo.
- [[03 Portales/Atención a clientes]] aporta carga sugerida. [[03 Portales/Almacén]] puede agregar producto adicional sólo si está disponible.
- El chofer de [[03 Portales/Ruta y vendedor]] **acepta o rechaza** la carga completa; el rechazo por diferencia manda a **reconteo requerido**, sin salida ni documentación autorizada.
- Las solicitudes de distribuidor se preparan en orden FIFO y la preparación no decide razón social ni descuenta inventario definitivo.

## Pendiente de confirmar

- Deben validarse número de almacenes reales, reglas específicas, importaciones, pedimentos, tipo de cambio y prorrateo de costos.
- Hardware, cámara, escáner y simbología de códigos de barras siguen fuera del requisito operativo hasta confirmación.

## Portales relacionados

[[03 Portales/Almacén]], [[03 Portales/Ruta y vendedor]] y [[03 Portales/Distribuidores]].

## Referencia

[[99 Fuentes/Índice de fuentes]] y [[04 Flujos y reglas/Fiscal y multiempresa]].
