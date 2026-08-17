# Vafri — Bóveda de contexto para Obsidian

**Fecha:** 2026-08-14
**Estado:** Aprobado para documentación; pendiente de revisión

## Objetivo

Crear una bóveda Markdown portable en `docs/obsidian/` para mantener el contexto vigente de Vafri sin duplicar las fuentes de trabajo. Debe ofrecer dos mapas enlazados:

1. **Mapa ejecutivo:** alcance, cotización, fases, roles, decisiones, riesgos y pendientes.
2. **Mapa técnico:** arquitectura Odoo.sh, dominios funcionales, permisos, flujos, portales y referencias de implementación.

La bóveda se abrirá directamente como vault en Obsidian y vivirá dentro del repositorio para que sus cambios sean trazables junto al proyecto.

## Fuentes de verdad

- `99 Fuentes/propuesta_vafri_odoo.tex`: copia versionada de la cotización y alcance comercial/técnico vigente, preservada desde el archivo fuente local.
- `docs/superpowers/specs/*`: decisiones UX y reglas aprobadas por portal.
- `docs/superpowers/plans/*`: desglose técnico de cada mockup.
- `mockups/*.html`: referencia navegable de los portales diseñados.

Las notas de la bóveda resumen y enlazan; no sustituyen ni copian de forma exhaustiva las fuentes. La excepción es la cotización original, que se preserva como copia canónica versionada dentro de `99 Fuentes/` para evitar enlaces rotos al compartir el repositorio.

## Estructura

```text
docs/obsidian/
├── Inicio.md
├── 01 Mapa ejecutivo.md
├── 02 Mapa técnico.md
├── 03 Portales/
│   ├── Ruta y vendedor.md
│   ├── Almacén.md
│   ├── Atención a clientes.md
│   ├── Contabilidad.md
│   ├── Gerencia.md
│   ├── Subgerencia.md
│   └── Distribuidores.md
├── 04 Flujos y reglas/
│   ├── Ventas, crédito y cobranza.md
│   ├── Inventario, almacenes y cargas.md
│   ├── Fiscal y multiempresa.md
│   ├── Autorizaciones y auditoría.md
│   └── Conectividad y aplicaciones.md
├── 05 Proyecto comercial/
│   ├── Cotización y pagos.md
│   ├── Fases y entregables.md
│   ├── Alcance, supuestos y exclusiones.md
│   └── Riesgos y pendientes.md
├── 06 Decisiones/
│   └── Registro de decisiones.md
└── 99 Fuentes/
    ├── Índice de fuentes.md
    └── propuesta_vafri_odoo.tex
```

Los nombres llevan prefijos numéricos sólo para ordenar la barra lateral; los enlaces internos usan nombres legibles. Las carpetas y notas no requieren plugin de Obsidian.

## Contenido del mapa ejecutivo

`01 Mapa ejecutivo.md` contendrá un Mermaid de navegación y un resumen operativo de:

- inversión de honorarios: $178,000 MXN, 190 horas, 90 días;
- pagos 40% / 30% / 30%;
- costos externos identificados: Odoo.sh y timbrado Finkok;
- roles/portales y estado de sus mockups;
- fases de implementación y prioridades;
- riesgos, supuestos y decisiones pendientes.

Sus enlaces llevarán al detalle de cotización, fases, riesgos, decisiones, flujos y portales.

## Contenido del mapa técnico

`02 Mapa técnico.md` contendrá un Mermaid que conecte Odoo Enterprise/Odoo.sh, módulos estándar/personalizados, multiempresa, almacenes, ventas/cobranza, fiscal, portales web progresivos, portal de distribuidores y app Android de ruta.

Incluirá estos principios explícitos:

- Odoo.sh y módulos personalizados son la fuente de verdad; las PWA consultan en línea.
- Los almacenes usan una entidad operativa técnica neutral (company-less) para la infraestructura de control; la implementación debe conservar el modelo estándar de Odoo y no eliminar la compañía de `stock.warehouse`. La asignación fiscal/documental se mantiene separada.
- 3 S.A. de C.V. y 6 RESICO permanecen como alcance a confirmar/configurar.
- Portal Ruta/Chofer puede utilizar cola local ante desconexión; los portales internos PWA documentados son en línea y sin cola local.
- Los reportes/exportaciones de Gerencia y Subgerencia son demostrativos en los mockups, no integración de archivos/red.

## Notas por portal

Cada nota de `03 Portales/` tendrá las secciones: propósito, usuario, acciones permitidas, reglas relevantes, conectividad, estado/mockup, especificación fuente y dependencias con otros portales.

Estado actual esperado:

| Portal | Estado |
| --- | --- |
| Ruta y vendedor | Mockup implementado; diseño aprobado por el usuario |
| Almacén | Mockup implementado; diseño aprobado por el usuario |
| Atención a clientes | Mockup implementado; diseño aprobado por el usuario |
| Contabilidad | Mockup implementado; diseño pendiente de revisión documental |
| Gerencia | Mockup implementado; diseño pendiente de revisión documental |
| Subgerencia | Mockup implementado; diseño aprobado para implementación, solo lectura |
| Distribuidores | Alcance comercial definido; mockup pendiente |

## Registro de decisiones

La única nota de decisiones mantendrá una tabla con fecha, decisión, impacto, estado y enlaces. Debe registrar, al menos:

- arquitectura Odoo.sh y módulos personalizados;
- entidad operativa de almacén neutral, sin alterar el modelo estándar de `stock.warehouse`;
- si el cliente solicita factura, usa la S.A. de C.V. asignada; si no, registra bajo la RESICO asignada por ruta. Contabilidad corrige excepciones con motivo y bitácora;
- doble 10% equivale a 19% y lo determina el vendedor;
- crédito bloqueado hasta la tercera compra y calculado por promedio si el cliente está al corriente;
- semáforo 0–29 verde, 30–59 amarillo, 60+ rojo/bloqueo;
- flujo de carga con aceptación/rechazo del chofer y reconteo de almacén;
- Subgerencia tiene visibilidad de Gerencia sin escritura, pero puede exportar/compartir demostraciones;
- reglas de conectividad por portal.

## Criterio de actualización

Cuando se apruebe un cambio, se actualiza primero la nota de dominio/portal afectada y el Registro de decisiones. Si afecta costo, alcance, fase o supuesto, también se actualiza `05 Proyecto comercial/`. Las fuentes se enlazan con rutas relativas y el índice registra fecha de última revisión.

## Configuración local de Obsidian y Codex

La bóveda se abre de forma independiente desde `docs/obsidian/`. La configuración debe funcionar sin plugins de terceros y contener:

- `00 Inbox/` para notas por clasificar;
- `98 Plantillas/` con plantillas de decisión y sesión;
- `99 Fuentes/Adjuntos/` como destino de adjuntos;
- `.obsidian/app.json` con enlaces Wiki como formato predeterminado, nuevos archivos en `00 Inbox/` y adjuntos en su carpeta dedicada;
- `.obsidian/templates.json` que habilita las plantillas desde `98 Plantillas/`;
- `.gitignore` de la bóveda que omite sólo layouts y cachés locales (`workspace*.json`, `.trash/`, `.DS_Store`) y conserva la configuración compartible;
- `Guía Codex.md` con instrucciones de mantenimiento: actualizar primero la nota afectada y Registro de decisiones, distinguir Confirmado/Pendiente, enlazar fuentes y ejecutar la prueba de la bóveda.

No se preconfiguran temas, sincronización de Obsidian, plugins comunitarios ni archivos de layout personal. Cada usuario puede activar esos elementos localmente sin afectar la documentación compartida.

## Exclusiones

- No sincronización automática con Obsidian Sync, GitHub, Odoo o una base de datos.
- No reemplazo de especificaciones, planes, código ni cotización legal/comercial.
- No reescritura de la propuesta LaTeX.
- Sin instalación ni dependencia de plugins de terceros, sincronización externa o acceso de Codex a Obsidian Sync.

## Verificación

1. Obsidian abre `docs/obsidian/` sin depender de plugins.
2. Los dos mapas tienen enlaces válidos a las notas de detalle.
3. Cada portal y flujo aprobado está representado.
4. Cotización, fases, decisiones y pendientes son consistentes con `propuesta_vafri_odoo.tex`.
5. El índice de fuentes enlaza todas las especificaciones, planes y mockups actuales.
