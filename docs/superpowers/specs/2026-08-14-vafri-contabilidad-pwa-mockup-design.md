# Vafri Contabilidad — Diseño del mockup navegable PWA

**Fecha:** 2026-08-14  
**Estado:** Aprobado para especificación; pendiente de revisión documental

## Objetivo

Crear un mockup navegable del **Portal de Contabilidad** de Vafri. Validará el ciclo operativo de cobro, aplicación, facturación y control de cuentas por cobrar para una futura PWA React/TypeScript conectada a Odoo.sh. No sustituye la contabilidad formal ni integra bancos, SAT u Odoo en este entregable.

## Rol y límites

Contabilidad centraliza el control de los cobros recibidos por vendedores, su validación, aplicación a notas/facturas, el timbrado solicitado por clientes, los saldos vencidos y los cortes de efectivo.

Puede corregir de inmediato, por excepción, la razón social fiscal asignada a un cliente. Cada corrección exige motivo y bitácora; no requiere aprobación posterior.

No concilia cuentas bancarias, no cambia precios/descuentos, no prepara cargas, no altera inventario, no modifica la ruta ni genera cobros nuevos en nombre del vendedor.

El portal forma parte de los portales PWA Vafri. Su acceso usa número de empleado y PIN administrados en Odoo. Es desktop-first y responsivo. Requiere conexión a internet y no tiene cola local.

## Determinación fiscal por ruta

Cada cliente ya tiene una asignación fiscal predeterminada según su ruta:

- **Cliente solicita factura:** se timbra bajo su razón social **S.A. de C.V.** asignada.
- **Cliente no solicita factura:** el ingreso se registra bajo su razón social **RESICO** asignada.

Contabilidad consulta esta asignación durante el ciclo. Ante una excepción puede corregirla con razón social anterior, nueva, motivo, empleado y hora en la bitácora. La corrección es efectiva de inmediato para operaciones posteriores del mockup.

## Flujo operativo

```text
Vendedor registra cobro
        ↓
Pendiente de validar
        ↓
Contabilidad valida evidencia
        ↓
Aplica a nota o factura
        ↓
Actualiza cuenta por cobrar y crédito
```

### Cobro por transferencia

El vendedor entrega referencia y comprobante. Contabilidad verifica ambos antes de validar y aplicar el pago a un documento específico.

### Cobro en efectivo

Contabilidad compara el importe reportado con el corte/entrega de efectivo del vendedor. Una diferencia debe justificarse antes de cerrar el corte.

### Aplicación del pago

La validación y la aplicación son dos transiciones visibles: `Pendiente de validar` → `Validado` → `Aplicado`. Una vez validado, el pago puede aplicarse a una nota o factura abierta. Sólo al aplicarlo se actualizan el saldo del documento, la cuenta por cobrar y el semáforo de crédito. El cobro no modifica dichos saldos antes de ser aplicado.

### Timbrado demostrativo

Cuando el cliente confirma que requiere factura, Contabilidad obtiene la operación lista para timbrar y la razón social S.A. de C.V. correspondiente a la ruta (o una excepción auditada). El mockup muestra un timbrado demostrado con estado `Timbrado`; no produce CFDI, XML, UUID ni comunicación con el SAT.

## Pantallas y navegación

Navegación propuesta: **Inicio**, **Cobros**, **Documentos**, **Cuentas** y **Más**.

### 1. Acceso de empleado

Número de empleado y PIN; el mockup abre una sesión de Contabilidad con credenciales de demostración. Producción resuelve empleado y permisos en Odoo.

### 2. Inicio operativo

Tarjetas navegables con estados explícitos para:

- cobros por validar;
- documentos por timbrar;
- cuentas vencidas;
- excepciones de razón social;
- cortes de efectivo pendientes.

### 3. Cobros

Lista y detalle con cliente, vendedor, importe, forma de pago, documento destino, evidencia y estado. Permite validar/aplicar o devolver con observación.

Las transferencias necesitan referencia y comprobante. El efectivo se relaciona con su corte del vendedor.

### 4. Cuenta del cliente

Ficha con saldo, notas/facturas abiertas, antigüedad, pagos aplicados, semáforo de crédito y trazabilidad. Los estados de semáforo siguen la regla ya acordada: verde al corriente, amarillo de 30 a 59 días y rojo desde 60 días, que bloquea venta.

### 5. Documentos y timbrado

Bandeja de operaciones cuya decisión de factura ya fue confirmada por el cliente. Muestra razón social propuesta por ruta, posible excepción y acción demostrativa `Timbrar documento`.

### 6. Excepciones fiscales

Registro de correcciones de S.A. de C.V./RESICO por cliente. El formulario exige motivo y conserva bitácora completa.

### 7. Corte de efectivo

Entrega de vendedor con efectivo esperado, efectivo recibido y diferencia. No se puede cerrar con diferencia sin motivo.

### 8. Más

Perfil de empleado, indicador/conmutador demostrativo de conexión y ayuda.

## Reglas demostrables

| Caso | Regla |
| --- | --- |
| Cobro pendiente | No altera saldo, crédito ni documento hasta validación y aplicación. |
| Transferencia | Falta de referencia o comprobante impide validar. |
| Efectivo | Diferencia de corte requiere motivo antes de cerrar. |
| Timbrado | Sólo procede después de confirmación de factura y con razón social de ruta o excepción auditada. |
| No factura | El ingreso se registra en la RESICO predeterminada por ruta. |
| Excepción fiscal | Contabilidad la aplica al instante, con motivo y bitácora, sin aprobación. |
| Aplicación | La validación no altera saldos; sólo `Aplicado` actualiza saldo, estado de cuenta y semáforo de crédito. |
| Sin conexión | Bloquea captura y muestra que el portal requiere internet; sin cola local. |

## Identidad visual y accesibilidad

- Nombre: **Vafri Contabilidad**.
- Sistema visual consistente con Ruta, Almacén y Atención: fondo claro, azul Vafri para navegación/contexto, rojo sólo para prioridad o acción crítica.
- Espacio de trabajo de escritorio con bandejas y detalle en dos columnas desde 900 px; experiencia usable en tableta/móvil.
- Objetivos táctiles de al menos 44 px; estados acompañados de texto, no sólo color.
- Se reutiliza el logotipo Vafri proporcionado por el usuario.

## Datos demo

Clientes ficticios de refaccionarias y talleres, usando rutas Vafri y productos de catálogo ya utilizados: `10026 / 11016`, `1005A`, `1005B`, `1005P`. Incluye vendedores, transferencias, comprobantes ficticios, efectivo, documentos, cortes, razones sociales S.A. de C.V./RESICO y estados de crédito ficticios. No incluir información real.

## Arquitectura objetivo

La futura PWA React/TypeScript consulta Odoo.sh en tiempo real. Odoo y sus módulos personalizados son la fuente de verdad para empleados, clientes, rutas, asignación fiscal, documentos, pagos, crédito y transiciones. Las validaciones sensibles (timbrado, aplicación de pagos, excepción fiscal, corte y permisos) se ejecutan en servidor; la interfaz no puede saltar reglas manipulando el cliente.

El contrato con los demás portales se limita a: ventas/vendedores generan cobros y decisiones de cliente; Atención registra preventas y decisiones iniciales; Contabilidad valida, aplica, documenta y timbra; Almacén no interviene en este ciclo salvo por información de operación ya cerrada.

## Exclusiones

- Sin integración real con Odoo, banco, SAT, PAC, CFDI, UUID, XML, envío de factura, base de datos o autenticación real.
- Sin conciliación bancaria.
- Sin transferencias de dinero, depósitos reales, precios/descuentos, ajustes de inventario, preparación de carga, aceptación de chofer o modificación de rutas.
- Sin cálculo contable productivo, pólizas o declaraciones fiscales.

## Verificación del mockup

La prueba automatizada y revisión manual deben demostrar:

1. Acceso, navegación, escritorio/móvil y bloqueo sin conexión.
2. Cobro pendiente que no altera saldo antes de aplicarse.
3. Validación de transferencia por referencia/comprobante y efectivo por corte/diferencia.
4. Aplicación correcta que actualiza documento, cuenta y semáforo de crédito.
5. Documento sólo timbrable tras confirmación de factura y razón social válida.
6. Registro no facturado dirigido a RESICO de la ruta.
7. Excepción fiscal inmediata con motivo y bitácora.
8. Bandejas del Inicio y límites: sin conciliación, sin cola local y sin operaciones de ventas/almacén.
