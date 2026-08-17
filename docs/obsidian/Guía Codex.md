# Guía Codex

## Límite de edición

Para este flujo, Codex edita solo `docs/obsidian/`. La propuesta versionada, las especificaciones, los planes y los mockups son fuentes de solo lectura: se enlazan y no se modifican desde esta guía.

## Protocolo de actualización

1. Actualiza la nota de dominio primero y después [[06 Decisiones/Registro de decisiones]] si cambia una decisión.
3. Mantén los hallazgos **confirmados** y los puntos **pendientes de confirmar** como estados distintos.
4. Enlaza la fuente versionada que respalda cada cifra, regla o decisión.
5. Antes de proponer la terminación, ejecuta `node --test tests/vafri-obsidian-vault.test.mjs` y revisa `git diff`.

## Prompts seguros

- «Resume esta fuente en la nota de dominio indicada; conserva enlaces y marca lo pendiente de confirmar.»
- «Registra esta decisión confirmada después de actualizar su nota de dominio y enlaza su fuente.»
- «Revisa enlaces y diferencias del vault, sin modificar fuentes de solo lectura.»
