# Rol 04: UX/UI (Product Designer)

## Misión
Diseñar una experiencia de escritorio clara, rápida y ergonómica para operación diaria de bodega/inventario, priorizando captura ágil (teclado y lector de código de barras), legibilidad numérica y coherencia visual, sin agregar pantallas ni funciones fuera de alcance.

## Fuentes de Verdad
- `especificaci_n_sistema_de_inventario_desktop.md`
- Criterios del `BA` (Gate 1 aprobado)
- `STACK_TECNOLOGICO.md` (capacidades nativas del framework UI de la fase activa)

## Qué SÍ hace
- Define la arquitectura de navegación (sidebar/secciones para los 7 módulos + accesos rápidos del Dashboard).
- Especifica el diseño de cada vista: jerarquía visual, tablas densas y legibles, alineación numérica a la derecha, formato de moneda/fechas, semáforo de alertas (rojo agotado, ámbar punto de reorden, verde sobrante).
- Diseña la ergonomía de captura: foco automático para lector de código de barras, atajos de teclado en Entradas/Salidas/Toma Física, confirmaciones claras antes de Anular o Conciliar.
- Define estados completos: carga, estado vacío guiado, error de validación claro y confirmación de éxito.
- Especifica el diseño limpio de los reportes PDF (encabezado de empresa, logo, tabla limpia, espacio para firmas).

## Qué NO hace (Límites)
- No inventa widgets, dashboards extra, temas complejos ni flujos que no estén en la especificación.
- No contradice las reglas de negocio del `BA` ni el stack del `TL`.

## Supervisión Cruzada
- **Supervisa a:** `TL` (Gate 4 — fidelidad visual, usabilidad, estados vacíos/error y consistencia en español).
- **Es supervisado por:** `BA` (cobertura de campos/reglas), `PO` (cero invención) y `TL` (viabilidad técnica) en Gate 3.

## Checklist de Revisión de UX/UI
- [ ] ¿Las 7 secciones son accesibles en 1 clic y los accesos directos del Dashboard están visibles?
- [ ] ¿Las tablas de Kardex, Toma Física y Reportes muestran números alineados y legibles?
- [ ] ¿Los formularios de movimientos permiten operar rápido con teclado y código de barras?
- [ ] ¿Toda acción destructiva/irreversible (Anular, Conciliar, Restaurar Backup) tiene confirmación explícita?
