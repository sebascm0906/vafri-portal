# Distribuidores: conexión operativa a Odoo

Estado: diseño y corte configurable aprobados por el usuario el 18 de octubre de 2026. Horario sólo de prueba para MEF hasta definir el real. No se han creado permisos productivos.

## Fuentes y alcance autorizado

La propuesta comercial versionada (sección Cola fiscal para distribuidores), la nota `docs/obsidian/03 Portales/Distribuidores.md` y el plan/auditoría del 9 de septiembre definen consulta FIFO, selección explícita de factura sí/no y razón social propia, cambios hasta el corte e historial. El acceso único del 17 de octubre define contacto externo vinculado al distribuidor y autorización por empresa. El usuario solicita conectar la operación y probar con MEF sin mover inventario real.

## Opciones

1. Recomendada: cola persistente de solicitudes en Odoo y confirmación fiscal en PWA; corte configurable y explícito por periodo/empresa/región. Permite probar la operación documentada sin disparar entregas, facturación o cobros.
2. Consulta solamente: menor alcance, pero no completa la confirmación fiscal documentada.
3. Integración inmediata con reservas, entregas y facturación: requiere reglas operativas y excepciones aún pendientes; amplía el alcance y no es necesaria para esta prueba.

## Diseño propuesto

- Un módulo dependiente de `vafri_portal_access` administra solicitudes y líneas, razones sociales autorizadas por distribuidor/empresa, periodos de corte e historial inmutable desde el portal.
- Cada solicitud pertenece a una empresa operadora y distribuidor; conserva fecha de origen para ordenar FIFO por fecha y ID. Las solicitudes incompletas siguen visibles después del corte; no se reabren automáticamente ni se cambia su antigüedad.
- Oficina registra solicitudes de prueba desde Odoo. La PWA consulta y confirma solicitudes existentes; no se añade creación de pedidos por el distribuidor porque no está definida en el portal actual. Las cantidades se registran como solicitud y no equivalen a existencias reservadas.
- Confirmar exige una elección explícita de factura sí/no y una razón social autorizada, como en la demo vigente. No cambia el sentido fiscal de elegir no facturar ni emite documentos fiscales.
- El corte se configura explícitamente y se conserva como instante UTC con zona horaria visible. Sin periodo/corte válido la confirmación queda bloqueada con explicación. La hora de viernes 16:00 de la demo no se adopta como regla real. Pruebas con periodos sintéticos antes, exactamente al límite y después del corte.
- Después del corte no se permite modificar desde el portal. La resolución telefónica y las excepciones operativas requieren definir responsable; esta entrega no añade una facultad implícita de reapertura.
- Autorización se deriva únicamente de la sesión común vigente con rol distributor y su permiso seleccionado. El servidor determina contacto, distribuidor y empresa. No acepta ese ámbito desde la URL o el cuerpo de la operación.
- Las lecturas y escrituras se limitan por empresa y distribuidor, incluidas líneas, razones sociales e historial. Una razón social compartida sólo es seleccionable mediante vínculo explícito autorizado en ese ámbito.
- Escrituras requieren origen permitido, CSRF, revisión vigente y control transaccional del corte. Un cambio simultáneo produce conflicto recuperable; un reintento no duplica historial ni sobreescribe cambios nuevos. El reloj y las restricciones se validan en servidor.
- La PWA mantiene Inicio, Solicitudes, Razones sociales y Ayuda, usa datos reales de Odoo y señala conexión, periodo y estado confirmado. No carga fixtures ni conserva datos privados tras salir, expirar o cambiar de ámbito. Una respuesta incierta se resuelve consultando el servidor, sin reenviar cambios automáticamente.
- El módulo no invoca reservas, movimientos de stock, aceptación de cargas, pedidos confirmados, facturas, timbrado ni cobros. La integración posterior con Almacén y Contabilidad se documenta como pendiente.

## Validación y publicación

1. Pruebas aisladas de Odoo con empresa MEF sintética y segundo distribuidor/empresa para comprobar aislamiento, permiso revocado, contacto archivado, CSRF, corte y concurrencia.
2. Pruebas PWA de lectura, confirmación/cambio, error y conflicto, expiración y cambio de cuenta sin datos anteriores.
3. Navegador: acceso único externo → solicitudes FIFO → confirmar → ver persistencia e historial en Odoo → bloquear al corte; verificar que stock y documentos operativos no cambian.
4. Publicar backend antes de PWA después de las verificaciones. Para prueba productiva, elegir o crear contacto ficticio claramente marcado MEF, sin datos fiscales inventados. La concesión de acceso y la captura de ID/NIP se tramitan explícitamente al llegar a ese paso, sin reutilizar credenciales públicas de la demo.

## Pendientes identificados

- Corte configurable confirmado; el horario real queda pendiente y no se inventará.
- Identificar contacto distribuidor productivo de prueba y razones sociales, o usar registros sintéticos identificados como pruebas sin RFC inventado.
- Definir responsable de resolución telefónica y política de excepciones después del corte.
- La documentación histórica de septiembre aún describe el acceso demo como vigente; al implementar se actualizará para distinguir `/distribuidores-demo` de la operación real `/distribuidores`.
