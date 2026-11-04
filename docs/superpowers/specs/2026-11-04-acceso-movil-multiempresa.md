# Acceso móvil multiempresa — vendedores

Fecha: 2026-11-04. Diseño funcional aprobado en chat. Estado: especificación técnica para revisión; no implementada ni desplegada.

## Objetivo y límites

Una identidad y un ID/NIP por vendedor permiten seleccionar únicamente sus ámbitos operativos concedidos en Vafri, MEF y Fricciones Valladolid. Francisco: Centro; Cristian: Costa–Bajío; Néstor: Morelia. Empresa laboral Vafri. No duplicar empleados ni inferir que las tres empresas pueden vender cualquier producto.

Primera entrega: descubrimiento y selección autenticada del ámbito empresa/recorrido/carga, aislamiento local y cambio seguro. No crea cargas, recorridos, existencias, documentos interempresa, clientes o permisos productivos. Las rutas físicas en preparación no se convierten en recorridos operativos; si no hay asignaciones válidas se muestra «Sin recorridos operativos asignados».

La carga física común, el cierre coordinado, la titularidad del inventario y la automatización de compraventas quedan fuera. Se conservan solicitudes separadas por líneas, documentos y cobros separados conforme a docs/integration/2026-11-03-modelo-comercial-tres-empresas.md. Seleccionar empresa no sustituye esas reglas ni autoriza ventas por sí mismo.

## Situación comprobada

En tmp/mef-session-config/vafri_employee_access/models/account.py, _account_scope filtra empresa laboral y exige un único actor; _start exige exactamente una carga. En employee.py las empresas adicionales sólo se permiten a roles de portal. La app tmp/mef-app-android usa EmployeeSession con companyId, route y device, y una base cifrada route.db; existen fences, revocación, refresh y outbox que deben preservarse.

Antes de implementar, cotejar esta copia con tmp/testflight-eas y el checkout móvil mantenido para elegir la fuente vigente sin perder cambios publicados. No editar varias copias independientes de la app ni usar datos reales en fixtures.

## Autenticación y selección en Odoo

Agregar contrato versionado separado del login existente. Credenciales se verifican mediante el mecanismo vigente (errores genéricos y bloqueo por intentos). Respuesta de descubrimiento: ticket opaco, breve (cinco minutos como máximo), sin facultad de operar, y opciones saneadas. Guardar sólo hash del ticket; no conservar NIP. La selección utiliza ticket y clave opaca de opción; nunca acepta companyId/loadId arbitrarios como autorización.

Una opción representa una concesión actor/carga vigente vinculada explícitamente a un recorrido semanal y ruta base de la empresa. El vínculo de ruta física debe existir, estar habilitado para operación y tener al empleado como vendedor. Filtrar empresa laboral o membresía operativa explícita, rol seller habilitado, identidad activa, cuenta técnica activa con empresa permitida, vigencia, pertenencia de carga y coherencia del recorrido. Una carga sin esos vínculos no es opción nueva. Mantener login antiguo para asignaciones heredadas sin forzar una migración.

No deducir equivalencia de recorridos por nombre, semana o fecha: agrupar visualmente sólo por ruta física existente y mostrar empresa, recorrido y carga por opción. No afirmar que existe una salida común multicompañía todavía.

Al seleccionar, revalidar todas las condiciones bajo los fences y locks existentes antes de emitir la sesión actual de una empresa/carga. El ticket se consume de forma atómica. Reintento de una selección ya consumida devuelve error recuperable y obliga a autenticación nueva; no duplicar una operación comercial. Ticket vencido, revocado o ajeno falla cerrado. Revocación del empleado, NIP, empresa o concesión invalida tickets además de las sesiones; nunca ampliar vigencias al autenticar.

La extensión de membresía para seller sólo habilita elegibilidad empresarial explícita; siguen siendo obligatorios actor, carga y vínculo operativo. Documentación y los demás roles mantienen sus contratos actuales. No modificar silenciosamente la selección histórica de Almacén.

## App y almacenamiento

Entrada con ID/NIP → opciones autorizadas → selección explícita → descarga y validación de snapshot → activación de sesión. Con una opción mostrarla igualmente antes de entrar. Con cero opciones no fabricar snapshot vacío ni desbloquear operaciones. Mantener compatibilidad del contrato antiguo mediante capacidad explícita del servidor; un error de autorización nunca provoca un fallback que omita controles.

Primera entrega conserva una sola sesión operativa activa y route.db. Cambiar ámbito exige conexión y no tener operaciones sin confirmar, reservas locales activas ni impresiones pendientes. No borrar pendientes para permitir un cambio. Mientras existan pendientes, conservar el ámbito original y explicar qué impide cambiar; una revocación conserva datos para recuperación administrativa sin enviarlos bajo otra empresa.

Detener sincronización y bloquear nuevas escrituras durante el cambio. Confirmar estado bajo el mismo mecanismo de exclusión utilizado por operaciones/outbox. Preparar sesión/snapshot en almacenamiento transaccional de relevo; sustituir los activos sólo cuando ambos estén persistidos y validados. Si falla red o almacenamiento, no activar el nuevo ámbito ni mezclarlo con la sesión anterior; recuperar de forma determinista al reiniciar. No descargar dos empresas sobre el mismo repositorio activo.

Cada operación conserva empresa, vendedor, actor, recorrido y carga de origen; no reasignarlos al cambiar sesión. Las respuestas en vuelo del ámbito anterior se descartan. La selección y los tickets no se persisten como autoridad offline. El uso offline de la sesión seleccionada conserva las restricciones y vigencia actuales.

Mostrar empresa y recorrido activos en la app. Las opciones describen alcance autorizado, no anuncian cargas aceptadas ni ventas habilitadas. Portales sólo requieren regresión de consultas, sin nuevas facultades en este bloque.

## Aceptación en entorno aislado

- Identidad sintética empleada por Vafri, con membresías en tres empresas y concesiones explícitas, ve sólo sus opciones válidas.
- Centro, Costa–Bajío y Morelia no permiten acceso cruzado entre vendedores; rutas preparatorias y cero concesiones producen lista vacía.
- Empresa ajena, actor de otro vendedor, carga incoherente, vínculo inexistente, cuenta técnica sin empresa, vigencia vencida y ticket manipulado se rechazan.
- Cambio o retiro de membresía, NIP o rol invalida ticket y sesión; selección concurrente no reutiliza ticket.
- Contrato antiguo, refresh, revocación, Almacén y roles de portal mantienen sus pruebas.
- App selecciona cada una de tres opciones sintéticas y muestra la empresa correcta; rechaza snapshot de otra empresa/carga.
- Cambio con outbox, reserva o impresión pendiente bloqueado sin pérdida de datos; respuestas tardías, fallo de red, fallo de almacenamiento y reinicio no mezclan ámbitos.
- Android: ingreso, lista, selección, vista de clientes/productos/precios según fixtures y cambio seguro. Sin aceptar cargas ni ejecutar inventario real.

No llamar completado al bloque por mostrar sólo un selector: verificar navegador/API cuando aplique, Odoo, persistencia y emulador. Publicación y concesiones reales se preparan después de las pruebas; esta aprobación funcional no crea accesos productivos.
