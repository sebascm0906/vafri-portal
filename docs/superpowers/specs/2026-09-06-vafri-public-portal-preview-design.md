# Preview público de portales Vafri

## Objetivo

Publicar los mockups de los portales Vafri en un único proyecto público de Vercel para revisión de UX y flujos.

## Alcance

- Página de entrada Vafri que identifica cada portal y su estado de demo.
- Rutas estáticas para Almacén, Atención a Clientes, Contabilidad, Gerencia, Subgerencia y Ruta.
- Código HTML/CSS/JS existente como demos autocontenidos.
- Sin APIs, datos reales, credenciales, Odoo.sh, formularios enviados ni mecanismos de autenticación.

## Arquitectura

Se creará una salida estática mínima dentro de `portal-preview/`. El índice enlazará a copias versionadas de los mockups y Vercel la servirá desde un solo proyecto público. Cada despliegue se validará localmente antes de publicarse.

## Límites de seguridad

El sitio se etiqueta como **preview de demostración**. La futura PWA conectada a Odoo.sh vive en `vafri-portal`; este preview no será el frontend productivo ni incorporará secretos o acceso de empleados.

## Verificación

- Confirmar que las seis rutas responden desde la salida estática.
- Revisar que el índice no ofrece acciones operativas ni afirma integración real.
- Ejecutar el chequeo de archivos públicos antes de publicar.
