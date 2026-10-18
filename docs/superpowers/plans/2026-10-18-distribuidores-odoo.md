# Distribuidores Odoo Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement task-by-task with spec and quality review.

**Goal:** Conectar la operación documentada de Distribuidores con Odoo y probarla con MEF sin inventario ni documentos operativos.
**Architecture:** Nuevo addon `vafri_distributor_portal` depende de `vafri_portal_access`; sesión matriz sin cookie adicional; API HTTP aislada por empresa/distribuidor. Cliente real separado de demo y protegido por PortalGuard.
**Tech Stack:** Odoo 19/PostgreSQL, Next 16/React/TypeScript/Vitest.

Diseño aprobado: `docs/superpowers/specs/2026-10-18-distribuidores-odoo-propuesta.md`. Usuario confirmó corte configurable por empresa/región, horario sólo de prueba MEF. Worktrees existentes: backend `tmp/mef-session-config` limpio, PWA `.worktrees/vafri-portales-pwa/portal` con cambios previos que deben preservarse.

## Contrato compartido

`GET /distributor/workspace` y `POST /distributor/requests/<int:request_id>/confirmation`. Autenticación cookie `vafri_portal`, mismo origen y CSRF `X-Vafri-CSRF` para POST. POST cuerpo exacto `{revision: number, requiresInvoice: boolean, entityId: string}`. Identidad/empresa/distribuidor derivan de sesión y permiso seleccionado, nunca del cuerpo. Retorna workspace completo tras guardar.

Workspace JSON: `{scope:{identityId,accessId,companyId}, account:{id,name}, serverNow: ISO, entities:[{id,name}], requests:[{id,name,createdAt,region,revision,cutoff: ISO|null,timeZone,cutoffReached:boolean,lines:[{code,description,quantity}],confirmation:null|{requiresInvoice,entityId},audit:[{id,actorName,timestamp,previous:null|{requiresInvoice,entityId},next:{requiresInvoice,entityId}}]}]}`. IDs cadenas; revision entero positivo; fechas UTC ISO. Orden solicitudes por fecha origen, ID. Histórico orden fecha/ID. Errores `{code}`: unauthenticated401, forbidden403, not_found404, invalid_request422, cutoff_reached409, revision_conflict409. No respuestas con campos fiscales privados innecesarios. Razones sociales desde relación explícita empresa/distribuidor/contacto fiscal, no inferidas por nombre o parentesco.

### 1. Backend y pruebas
Files crear `tmp/mef-session-config/vafri_distributor_portal/{__init__.py,__manifest__.py,models/{__init__.py,queue.py,service.py},controllers/{__init__.py,api.py},security/{ir.model.access.csv,rules.xml},views/queue.xml,tests/{__init__.py,test_distributor.py},README.md}`. Mantener addon separado; heredar `_wire` de sesión para available distributor sólo si addon instalado.
- [ ] Pruebas rojas de persistencia/FIFO, elección obligatoria, cruce empresa/distribuidor/razón social, corte exacto/ausente, historial, revisión concurrente, sesión revocada y ausencia de efectos stock.
- [ ] Modelos: periodo corte por empresa/región con fecha explícita y zona; solicitudes/líneas con fecha origen; vínculos fiscales explícitos; auditoría. Vista Odoo para configurar y capturar solicitudes. ACL sólo grupo administrador existente para esta entrega; reglas multiempresa. Evitar RPC públicas que eludan autorización, auditoría o corte.
- [ ] Servicio privado: autenticar sesión matriz; resolver permiso distributor actual; leer dominio explícito; validar POST estricto; serializar bajo bloqueos ordenados y revalidar corte después de obtenerlos. Conflicto devuelve estado consultable, sin escrituras parciales ni reintento ciego. Elegibilidad fiscal y cambios de periodo deben ser consistentes durante confirmación.
- [ ] API HTTP pública con autoridad propia explícita y misma sesión; validar idioma activo antes de traducibles; no atrapar errores SQL reintentables. Origen y CSRF; no-store en toda respuesta. No invocar modelos de stock/ventas/facturación salvo lectura de comprobación en tests.
- [ ] Ejecutar harness adaptado de `artifacts/unified-portal-test.sh` en Docker red interna/DB sintética; guardar RED/GREEN. Instalar dependencias y nuevo addon; tests tagged distributor. Revisar spec/seguridad antes de commit.

### 2. PWA real
Files crear `portal/src/domains/distribuidores/{real-api.ts,DistributorReal.tsx}` y tests `portal/tests/unit/distribuidores/{real-api.test.ts,real-portal.test.tsx}`; modificar `src/app/(portals)/distribuidores/page.tsx`, `next.config.ts` y exclusión SW si hace falta. No alterar demo existente.
- [ ] Tests rojos de ámbito DTO, éxito de confirmación persistida, conflicto/corte, sesión expirada, respuesta tardía tras cambio de ámbito, fallo de red e incertidumbre de POST sin reenvío automático.
- [ ] Cliente GET workspace y POST confirmación usando sesión común para CSRF y comprobación identidad/permiso/empresa. Validar DTO y no admitir datos de otro ámbito. Renderizar en línea, no caché persistente.
- [ ] Pantalla Inicio/Solicitudes/Razones sociales/Ayuda consistente con demo pero sin login propio, reloj simulado ni fixtures. Mostrar corte por solicitud/estado; elección explícita factura y entidad; historial. Bloquear hasta respuesta o reconciliación después de operación incierta. Abort/invalidation al salir/cambiar ámbito.
- [ ] Rewrite `/distributor/:path*` a Odoo usando mismo patrón Next instalado. SW excluye nueva API. `node node_modules/vitest/vitest.mjs run`, `node node_modules/typescript/bin/tsc --noEmit`, build y lint enfocado. Revisar spec y calidad.

### 3. Integración y publicación
- [ ] Fixture sintético MEF con distribuidor/contacto y segundo ámbito adversario, periodos abiertos/cerrados, solicitudes antiguas/nuevas y entidades autorizadas. IDs/NIP sintéticos privados, nunca demo pública en producción.
- [ ] Verificar navegador login único, consulta, confirmar/cambiar, persistencia e historial Odoo, corte; stocks antes/después iguales. Sin operaciones fiscales/comerciales reales.
- [ ] Publicar backend validado y luego PWA al proyecto existente. Provisionar acceso productivo sólo tras definir contacto y autorización correspondiente; si aún falta, dejar prueba productiva explícitamente pendiente sin conceder acceso implícito.
- [ ] Documentar resultados y pendientes reales, actualizar notas históricas obsoletas, capturas sin credenciales. Limpiar sólo servidores/containers creados para esta tarea.
