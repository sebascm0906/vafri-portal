# Vafri Gerencia — Diseño del mockup navegable PWA

**Fecha:** 2026-08-14  
**Estado:** Aprobado para especificación; pendiente de revisión documental

## Objetivo

Crear un mockup navegable del **Portal de Gerencia** de Vafri. Validará el control ejecutivo de ventas, cobranza, crédito, inventario/cargas y rutas, además de la autorización de excepciones operativas. Será la referencia UX para una futura PWA React/TypeScript conectada a Odoo.sh y módulos personalizados.

## Rol y límites

Gerencia supervisa el desempeño integral del negocio, prioriza riesgos y decide solicitudes excepcionales. Autoriza o rechaza solicitudes de:

- crédito;
- cambios de ruta;
- cargas especiales/adicionales;
- razón social fiscal.

Cada decisión requiere comentario, conserva solicitante, motivo, evidencia, fecha/hora y estado previo/nuevo en la bitácora. Una solicitud decidida no puede resolverse por segunda vez.

Gerencia también exporta y comparte reportes demostrativos. No registra ventas, no prepara mercancía, no cambia inventario físico, no timbra, no aplica cobros ni realiza conciliación bancaria.

El portal comparte acceso por número de empleado y PIN administrados en Odoo. Es desktop-first y responsivo. Requiere conexión a internet y no contiene cola local.

## Flujo de autorización

```text
Portal origen crea solicitud con motivo y evidencia
        ↓
Gerencia recibe la bandeja priorizada
        ↓
Consulta contexto operativo y financiero
        ↓
Aprueba o rechaza con decisión auditada
        ↓
El portal origen recibe el resultado
```

Los portales de origen son responsables de ejecutar la transición autorizada en producción; este mockup sólo demuestra la decisión y su trazabilidad.

## Contexto mínimo por tipo

### Crédito

Cliente, saldo, antigüedad de documentos, historial de pago, límite actual/propuesto y motivo de excepción.

### Ruta

Día y secuencia actual/propuesta, ruta, clientes impactados, motivo y evidencia.

### Carga

Origen, destino, productos/cantidades, disponibilidad informativa, solicitud de carga sugerida/especial, motivo y evidencia. No reserva ni descuenta existencias.

### Razón social fiscal

Cliente, asignación vigente, razón social propuesta, tipo S.A. de C.V./RESICO, motivo fiscal y evidencia. No timbra ni cambia fiscalidad real.

## Pantallas y navegación

Navegación propuesta: **Inicio**, **Alertas**, **Autorizaciones**, **Reportes** y **Más**.

### 1. Acceso

Número de empleado y PIN de demostración para iniciar sesión de Gerencia. En producción, Odoo resuelve identidad, rol y permisos.

### 2. Inicio ejecutivo

Tablero con filtros por periodo, CEDIS y ruta. Muestra KPIs de:

- ventas y cobranza;
- cuentas vencidas y crédito;
- inventario/cargas;
- avance de rutas.

El espacio de escritorio presenta bandejas y detalle contextual en dos columnas cuando el ancho lo permite.

### 3. Alertas

Riesgos priorizados con texto, no sólo color:

- documentos de 60+ días;
- cargas con diferencia;
- rutas atrasadas;
- cobros pendientes;
- solicitudes por autorizar.

### 4. Autorizaciones

Cuatro bandejas: Crédito, Ruta, Cargas y Razón social. Cada detalle permite consultar contexto, evidencia y agregar comentario para `Aprobar` o `Rechazar`.

### 5. Reportes

Resúmenes por área con los mismos filtros. Las acciones `Exportar` y `Compartir` son demostrativas: generan un resumen/archivo ficticio o estado compartido, sin transmitir información real.

### 6. Más

Perfil de Gerencia, estado/conmutador demostrativo de conexión y ayuda.

## Reglas demostrables

| Caso | Regla |
| --- | --- |
| Solicitud pendiente | No ejecuta la excepción hasta una aprobación de Gerencia. |
| Decisión | Aprobar o rechazar exige comentario y crea una bitácora completa. |
| Doble decisión | Una solicitud ya aprobada/rechazada no cambia de nuevo mediante el mockup. |
| Contexto | Cada tipo muestra el contexto mínimo definido en esta especificación. |
| Filtros | Periodo, CEDIS y ruta recalculan los KPIs, alertas y reportes demo visibles. |
| Exportar/compartir | Genera sólo resultado demostrativo; no envía datos ni crea archivos reales. |
| Sin conexión | Bloquea autorización, exportación y compartir; no hay cola local. |

## Identidad visual y accesibilidad

- Nombre: **Vafri Gerencia**.
- Fondo claro, azul Vafri para navegación y contexto; rojo Vafri sólo para prioridades/alertas críticas.
- Los estados incluyen texto e indicadores semánticos, no sólo color.
- Controles de al menos 44 px; navegación por teclado, alertas y foco visible.
- Logotipo Vafri proporcionado por el usuario y consistencia visual con Ruta, Almacén, Atención y Contabilidad.

## Datos demo

Usar datos ficticios de refaccionarias/talleres, vendedores, rutas, CEDIS, productos Vafri, documentos/cobros y solicitudes. No utilizar datos personales, financieros o fiscales reales.

## Arquitectura objetivo

La futura PWA React/TypeScript consulta Odoo.sh en tiempo real. Odoo y módulos personalizados son la fuente de verdad para reportes, solicitudes, evidencias, permisos y ejecución de transiciones. El backend verifica que sólo Gerencia pueda decidir y que no exista doble decisión; los portales de origen reciben el resultado y hacen la ejecución válida en sus respectivos flujos.

## Exclusiones

- Sin integración real con Odoo, autenticación real, API, base de datos, correo/mensajería, creación de archivos ni compartir externo.
- Sin ejecución productiva de crédito, rutas, transferencias/cargas, asignación fiscal, inventario, ventas, descuentos, cobros, timbrado, SAT, banco o conciliación bancaria.
- Sin permisos detallados de Subgerencia en este mockup; se diseñará como portal posterior de consulta, exportación y compartir sin escritura.

## Verificación del mockup

1. Login de Gerencia y navegación de escritorio/móvil.
2. KPIs, alertas y reportes filtrables por periodo/CEDIS/ruta.
3. Cuatro tipos de autorización con contexto, evidencia y comentario obligatorio.
4. Aprobación/rechazo auditado e inmutable en el mockup.
5. Exportar/compartir demostrativos.
6. Bloqueo completo sin conexión y ausencia de cola local.
7. Ausencia de ejecución de operaciones de ventas, almacén, Contabilidad o fiscalidad real.
