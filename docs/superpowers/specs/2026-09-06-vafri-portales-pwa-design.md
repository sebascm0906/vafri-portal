# Vafri — PWA interna de portales operativos

**Fecha:** 2026-09-06  
**Estado:** Aprobado para planificación

## Objetivo

Evolucionar los mockups navegables aprobados de Vafri hacia una sola PWA TypeScript desplegable en Vercel. La PWA incluirá Almacén, Atención a Clientes, Gerencia, Subgerencia y Contabilidad, conservará la UX y reglas validadas, y quedará lista para sustituir los fixtures por una API propia conectada posteriormente a Odoo.sh.

Ruta queda fuera de esta PWA: es la referencia funcional de la app React Native de choferes y vendedores.

## Auditoría de partida

- El repositorio contiene seis mockups HTML navegables, especificaciones, planes, una bóveda Obsidian y pruebas Node.
- No hay aplicación TypeScript, `package.json`, configuración PWA, README ni configuración Vercel versionada.
- La línea base ejecutada el 2026-09-06 es `node --test tests/*.test.mjs`: **215 pruebas aprobadas, 0 fallas**.
- Las pruebas heredadas y los mockups son la referencia de regresión. Se conservan intactos; los datos de clientes, empleados, productos, documentos y credenciales son fixtures demo.
- Existe un preview estático público temporal en `https://vafri-portales-preview.vercel.app`. La PWA lo reemplazará en ese mismo proyecto al alcanzar su primera entrega verificable.

## Arquitectura aprobada

### Aplicación única

Se creará una aplicación Next.js con App Router y TypeScript estricto en `portal/`. El repositorio raíz seguirá guardando mockups, documentación y pruebas heredadas; la nueva app no los borra ni los reescribe.

Rutas iniciales:

- `/almacen`
- `/atencion`
- `/gerencia`
- `/subgerencia`
- `/contabilidad`

La separación por rutas permite más adelante alojar los mismos módulos bajo subdominios por portal sin duplicar la aplicación. Se documentará la futura asignación de subdominios, sin crear DNS de producción.

### Capas y dependencias

La interfaz se organiza en componentes compartidos pequeños y módulos de dominio por portal:

- shell, navegación, tokens, estados visuales, login, conexión y diálogos compartidos;
- dominios aislados para inventario/recepciones, clientes/preventas, autorizaciones, cuenta por cobrar/fiscalidad;
- fixtures tipados identificados explícitamente como demo;
- contratos DTO y `PortalApi` separados de React;
- `MockPortalApi` funcional desde el primer incremento;
- frontera documentada para una futura API propia y `OdooPortalApi`.

No se conectará el navegador directamente a Odoo, XML-RPC administrativo ni secretos. La futura API deberá validar empleado, rol, compañía/contexto, CEDIS, almacén móvil/ruta, acción e idempotencia de mutaciones.

### Sesión y autorización

`MockAuthProvider` simulará el acceso por número de empleado y PIN, sin incluir credenciales productivas. La sesión expone identidad y rol, y se sustituirá posteriormente por la autenticación del backend.

Ocultar botones no se considera autorización. Cada flujo de mutación se protege desde el contrato/API y las pruebas de interfaz. Subgerencia recibirá exclusivamente una interfaz de consulta: no tendrá handler, hook ni cliente de mutación de autorizaciones.

### PWA, conectividad y accesibilidad

La aplicación tendrá manifest, iconos y un service worker limitado al shell y activos estáticos. No habrá cola local ni persistencia de operaciones para los cinco portales internos. Sin conexión se muestra el estado de forma persistente y se bloquean acciones mutables.

Se preservan los tokens visuales Vafri: fondo claro gris-azul, azul para contexto/proceso, rojo para acción principal o criticidad, y estados verde/ámbar/rojo acompañados siempre por texto o icono. Los controles aplicables tendrán mínimo 44 px, foco visible y navegación por teclado.

## Límites de rol que no se reinterpretan

| Portal | Permitido | Prohibido en esta PWA |
| --- | --- | --- |
| Almacén | Recepciones, inventario, FIFO, transferencias, cargas y reconteo. | Elegir o editar razón social/fecha fiscal; cola offline; ajustes de inventario libres. |
| Atención | Clientes, preventas, agenda, urgencias, alta de cliente y consulta de crédito. | Reservar/descontar stock, definir precio/descuento o decidir fiscalidad al crear preventa. |
| Gerencia | KPIs, filtros, evidencia, bitácora y decisión excepcional comentada. | Ejecutar ventas, movimientos físicos, cobros, timbrado o conciliación. |
| Subgerencia | La misma visibilidad de consulta, alertas, evidencia, bitácora y reportes. | Aprobar, rechazar, comentar o mutar solicitudes. |
| Contabilidad | Validar/aplicar cobros, consultas, timbrado demostrativo, cortes y corrección fiscal con motivo/bitácora. | Conciliación bancaria, banco/PAC/SAT/CFDI productivo, inventario, cargas, rutas o descuentos. |

Las reglas aprobadas de FIFO, diferencias/reconteo, fiscalidad por ruta, crédito, inmutabilidad de decisión, motivo/bitácora y operación online-only serán trasladadas sin cambio. Las integraciones de banco, PAC, SAT, CFDI, Carta Porte, DNS productivo y backend Odoo quedan fuera de esta iteración.

## Estrategia de pruebas

Las 215 pruebas existentes seguirán ejecutándose contra los mockups congelados. La app nueva tendrá pruebas unitarias y de integración propias para contratos, navegación, autenticación simulada, límites por rol, estado offline y flujos de paridad. Como mínimo cubrirá que Subgerencia no pueda mutar y que Almacén no pueda leer ni modificar fiscalidad.

Se añadirán pruebas de build y smoke/E2E si la infraestructura creada lo permite. La aceptación exige build reproducible, preview HTTPS, `.env.example`, README de ejecución/despliegue, endpoint o página de health/version cuando encaje, y `docs/api-contracts.md` con operaciones, rol, DTO mínimo, permiso y regla asociada.

## Entrega incremental

1. Foundation: Next, tokens, shell, rutas, PWA, fixtures, mock API y sesión.
2. Paridad UX: Almacén, Atención a Clientes, Gerencia, Subgerencia y Contabilidad, en ese orden.
3. Permisos, contratos, trazabilidad, estados de conexión y errores.
4. QA: regresión heredada, pruebas nuevas, accesibilidad, responsive y comparación visual.
5. Despliegue: producción/preview Vercel, documentación y lista de dependencias pendientes para Odoo.sh.

## Riesgos y dependencias externas

- La autenticación, matriz final de permisos y toda transición sensible dependen del backend acordado con Odoo.sh.
- Las definiciones finales de compañías, almacenes, documentos fiscales, evidencia y reportes permanecen abiertas; los fixtures no constituyen configuración productiva.
- La PWA no sustituye la app móvil Ruta ni introduce su cola offline.
