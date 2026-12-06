# 02 — Plan de Entrega por Incrementos (`01-electron`)

**Proyecto activo:** `01-electron` (Electron + React + TypeScript + Tailwind CSS + `better-sqlite3` vía IPC + `decimal.js` + `zod` + `exceljs` + PDF + `vitest`)  
**Rol autor:** PM (Project Manager) — Gate 2 (Supervisores obligatorios: `PO` y `TL`)  
**Fuentes de verdad:** `AGENTS.md`, `especificaci_n_sistema_de_inventario_desktop.md`, `MER_sistema_inventario.md`, `STACK_TECNOLOGICO.md`, `.agents/agency/ORCHESTRATION.md`, `01-electron/docs/01-reglas-negocio.md`  
**Moneda por defecto:** `COP ($)` (configurable en Módulo 7)  
**Regla crítica de anulación de entrada:** Revierte al costo de la entrada original validando stock suficiente en la bodega destino.  
**Regla de hierro:** Cero invención — el alcance se limita estrictamente a los 7 módulos y 12 tablas definidos en las fuentes de verdad (sin autenticación/login, sin backend externo, sin borrado físico de movimientos ni maestros con historial).

---

## 1. Estrategia de Ejecución y Secuencia de Gates

La construcción de `01-electron` se ejecuta en **3 incrementos** alineados con los **7 Gates de Calidad** de `.agents/agency/ORCHESTRATION.md`:

```mermaid
flowchart TD
    G1["Gate 1: Reglas y CA (BA)\n01-reglas-negocio.md"] --> G2["Gate 2: Plan de Entrega (PM)\n02-plan-entrega.md"]
    G1 --> G3["Gate 3: Diseño UX/UI (UX/UI)\nFlujos y Pantallas"]
    G2 --> INC1["Incremento 1 (Secuencial — TL)\nCONTRACTS.md + Scaffold + SQLite + Motor Contable + Vitest"]
    G3 --> INC1
    INC1 --> INC2A["Incremento 2 — Bloque A\nMódulo 2 (Maestros) + Módulo 7 (Config)"]
    INC1 --> INC2B["Incremento 2 — Bloque B\nMódulo 3 (Operaciones) + Módulo 4 (Kardex) + Módulo 5 (Toma Física)"]
    INC1 --> INC2C["Incremento 2 — Bloque C\nMódulo 1 (Dashboard) + Módulo 6 (Reportes y Exportación)"]
    INC2A --> INT["Integración y Revisión Gate 4\n(TL supervisado por BA + UX/UI + SRE)"]
    INC2B --> INT
    INC2C --> INT
    INT --> INC3["Incremento 3 (Cierre)\nGate 5 (QA) -> Gate 6 (SRE/Build) -> Gate 7 (PO)"]
```

### Principios de Coordinación
1. **Core antes de UI:** Ningún bloque del Incremento 2 inicia hasta que el Incremento 1 cierre con `CONTRACTS.md` congelado, esquema SQLite migrado y tests unitarios del motor contable en verde.
2. **Paralelismo sin colisiones:** En el Incremento 2, los Bloques A, B y C trabajan exclusivamente sobre sus rutas de archivos asignadas. Los archivos de registro/ensamblaje (`preload`, registro raíz de IPC, layout/rutas raíz) se preparan con estructura modular en el Incremento 1 y solo el `TL` integrador actualiza el cableado final.
3. **Límite de iteraciones:** Máximo **3 rondas** de corrección por Gate. Si en la Ronda 3 persisten hallazgos bloqueantes, el PM detiene el ciclo y marca `ESCALAR_AL_USUARIO`.

---

## 2. Tablero de Control de Gates y Rondas

| Gate | Nombre | Autor | Supervisores Obligatorios | Entregable Principal | Estado | Ronda |
| :---: | :--- | :---: | :--- | :--- | :---: | :---: |
| **1** | Alcance y Reglas | BA | `PO` + `TL` | `01-electron/docs/01-reglas-negocio.md` | En revisión / Base | 1/3 |
| **2** | Plan de Entrega | PM | `PO` + `TL` | `01-electron/docs/02-plan-entrega.md` | En revisión | 1/3 |
| **3** | Diseño UX/UI | UX/UI | `BA` + `PO` + `TL` | `01-electron/docs/03-diseno-ux-ui.md` | Pendiente | 0/3 |
| **4** | Contratos y Código | TL | `BA` + `UX/UI` + `SRE` | `CONTRACTS.md` + Incrementos 1 y 2 integrados | Pendiente | 0/3 |
| **5** | Calidad Funcional | QA | `TL` + `BA` | Suite de pruebas + informe de verificación de CA | Pendiente | 0/3 |
| **6** | Release y Confiabilidad | SRE | `TL` + `QA` | WAL/Backups/Restore + instalador Windows `.exe` + smoke test | Pendiente | 0/3 |
| **7** | Aceptación Final | PO | *(Cierre Fase 1)* | Acta de aceptación y autorización para Fase 2 | Pendiente | 0/3 |

> **Regla de avance:** El PM solo habilita el siguiente Gate cuando **todos** los supervisores obligatorios del Gate actual emiten veredicto `APROBADO`.

---

## 3. Plan Detallado por Incrementos

### Incremento 1 — Fundamentos, Contratos, SQLite y Motor Contable *(Secuencial)*

- **Objetivo:** Establecer la base técnica inmutable, los contratos IPC tipados con `zod`, el esquema relacional completo de las 12 tablas del MER en SQLite y el motor contable ACID probado unitariamente, habilitando el desarrollo paralelo seguro del Incremento 2.
- **Responsable principal:** `TL` (con insumos previos de Gate 1 `BA` y Gate 3 `UX/UI` para tipos/navegación).
- **Dependencias de entrada:** Gate 1 (`01-reglas-negocio.md`) y Gate 2 (`02-plan-entrega.md`) aprobados.

#### Entregables del Incremento 1
1. **`01-electron/docs/CONTRACTS.md` (Congelado):**
   - Catálogo completo de canales IPC (`domain:action`), esquemas de entrada/salida en `zod`, DTOs compartidos y formato estándar de errores en español.
   - Definición explícita de los módulos que expondrán cada Bloque (A, B y C) para evitar choques de firmas.
2. **Scaffold del proyecto `01-electron/`:**
   - Inicialización con `electron-vite`, Electron, React 19, TypeScript (`strict: true`), Tailwind CSS, `lucide-react`, `recharts`, `better-sqlite3`, `decimal.js`, `zod`, `exceljs`, generador PDF (`pdfmake` o `webContents.printToPDF`), `archiver`/`adm-zip` y `vitest`.
   - Configuración de `contextBridge` seguro (`contextIsolation: true`, `nodeIntegration: false`) y shell visual base (barra lateral de navegación para los 7 módulos y proveedor global de configuración/moneda).
3. **Capa SQLite, Migraciones y Seed:**
   - Apertura segura de SQLite local con `PRAGMA journal_mode = WAL;` y `PRAGMA foreign_keys = ON;`.
   - Migración inicial versionada con las **12 tablas exactas** de `MER_sistema_inventario.md`: `categorias`, `unidades_medida`, `productos`, `bodegas`, `stock_bodega`, `terceros`, `movimientos`, `movimientos_detalle`, `tomas_fisicas`, `tomas_fisicas_detalle`, `configuracion`, `consecutivos`, más los 4 índices recomendados (`idx_movimientos_fecha`, `idx_movimientos_tipo_estado`, `idx_detalle_producto_bodega`, `idx_productos_busqueda`).
   - **Seed idempotente:**
     - `unidades_medida`: Unidad (`UND`, decimales=0), Caja (`CAJ`, 0), Paquete (`PAQ`, 0), Kilogramo (`KG`, 1), Litro (`LT`, 1), Metro (`MT`, 1).
     - `bodegas`: *Bodega Principal* (`es_principal = 1`, `activa = 1`).
     - `configuracion` (`id = 1`): `moneda_codigo = 'COP'`, `moneda_simbolo = '$'`, `decimales_cantidad = 2`, `decimales_moneda = 2`, `permitir_stock_negativo = 0`, prefijos `ENT-`, `SAL-`, `AJU-`, `TRA-`, `TF-`, `backup_automatico_al_cerrar = 1`.
     - `consecutivos`: claves `ENTRADA`, `SALIDA`, `AJUSTE`, `TRASLADO`, `ANULACION`, `TOMA_FISICA` inicializadas en `0`.
4. **Motor Contable ACID (`decimal.js`):**
   - Servicios puros y transaccionales en el proceso Main para:
     - Generación atómica de consecutivos.
     - Cálculo de Costo Promedio Ponderado (CPP) en entradas, stock inicial cero y caso borde de stock previo negativo.
     - Registro de `ENTRADA`, `SALIDA` (con bloqueo de stock negativo por defecto y validación acumulada por producto/bodega), `AJUSTE_ENTRADA`, `AJUSTE_SALIDA` (motivo obligatorio) y `TRASLADO` (1 encabezado + 2 líneas espejo sin alterar saldo global ni CPP).
     - **Anulación por contra-asiento (sin `DELETE`):** `ENTRADA`/`AJUSTE_ENTRADA` revierte al costo original validando stock suficiente en bodega destino; `SALIDA`/`AJUSTE_SALIDA` reingresa al costo original recalculando CPP; `TRASLADO` valida stock en bodega destino y revierte ambas líneas.
     - Conciliación transaccional de Toma Física (`AJUSTE_ENTRADA` para sobrantes y `AJUSTE_SALIDA` para faltantes aprobados).
5. **Pruebas Unitarias del Motor (`vitest`):**
   - Suite sobre SQLite en memoria (`:memory:`) cubriendo: CPP exacto sin errores de punto flotante, bloqueo de stock negativo, traslados y su snapshot por bodega vs. global, anulación de entrada con stock suficiente e insuficiente (rollback), anulación de salida y traslado, doble anulación bloqueada y conciliación de toma física.

#### Criterios de Salida — Incremento 1
- [ ] `CONTRACTS.md` revisado y aprobado por `TL` y `BA` (sin campos ni módulos fuera del MER/Spec).
- [ ] `npm run typecheck` (TypeScript strict) y `npm run build` compilan sin errores.
- [ ] Migraciones y seed se ejecutan limpiamente en base nueva e idempotentemente en reinicios, con `WAL` y `foreign_keys = ON` verificados.
- [ ] `npm run test` (`vitest`) pasa al 100% cubriendo todos los casos contables de la Sección 2 de `01-reglas-negocio.md`.
- [ ] Los 3 bloques del Incremento 2 pueden iniciar en paralelo sin modificar el esquema SQLite ni las firmas base.

---

### Incremento 2 — Módulos Funcionales *(Ejecución en Paralelo: Bloques A, B y C)*

- **Objetivo:** Implementar de punta a punta (handlers IPC + servicios de consulta/aplicación + pantallas React/Tailwind en español) los 7 módulos funcionales sobre los contratos y el motor contable del Incremento 1.
- **Dependencias de entrada:** Incremento 1 completado y Gate 3 (Diseño UX/UI) aprobado.

#### Bloque A — Catálogos/Maestros (Módulo 2) y Configuración (Módulo 7)
- **Alcance funcional (`01-reglas-negocio.md`):** `CA-M2-01` a `CA-M2-06` y `CA-M7-01` a `CA-M7-03`.
- **Entregables:**
  - **Módulo 2 (Maestros):**
    - CRUD de **Productos**: SKU único, código de barras único opcional, nombre, descripción, marca, fotografía local (`imagen_path`), categoría/subcategoría, unidad de medida, stock mínimo/máximo, precio de venta y `costo_promedio` en solo lectura cuando ya tiene movimientos. **Sin edición manual de stock.** Desactivación lógica (`activo = 0`) obligatoria si tiene historia.
    - CRUD de **Categorías** (máx. 2 niveles: categoría → subcategoría, `UNIQUE(nombre, id_padre)`) y **Unidades de Medida** (`nombre`, `abreviatura`, `permite_decimales`).
    - CRUD de **Terceros** (`PROVEEDOR`, `CLIENTE`, `AMBOS`, `documento` único, bloqueo de `DELETE` con historial).
    - CRUD de **Bodegas / Ubicaciones** (`nombre` único, `es_principal`, protección para garantizar al menos 1 bodega activa).
  - **Módulo 7 (Configuración y Mantenimiento):**
    - Perfil de empresa (nombre, NIT/RUT, dirección, teléfono, carga de logotipo local) y moneda (`COP` / `$` por defecto, editable).
    - Parametrización de reglas: `permitir_stock_negativo`, prefijos (`ENT-`, `SAL-`, `AJU-`, `TRA-`, `TF-`), `decimales_cantidad`, `decimales_moneda` y `backup_automatico_al_cerrar`.
    - Integración con servicio de Backup manual (`.zip` con SQLite + imágenes/logo), respaldo automático al cerrar y Restauración con validación de integridad y confirmación explícita.

#### Bloque B — Operaciones (Módulo 3), Kardex (Módulo 4) y Toma Física (Módulo 5)
- **Alcance funcional (`01-reglas-negocio.md`):** `CA-M3-01` a `CA-M3-06`, `CA-M4-01` a `CA-M4-03` y `CA-M5-01` a `CA-M5-03`.
- **Entregables:**
  - **Módulo 3 (Operaciones):**
    - Formulario de **Entradas** (proveedor, bodega destino, fecha, referencia/factura, captura rápida por nombre/SKU/código de barras, cantidad y costo unitario).
    - Formulario de **Salidas** (cliente/destinatario, bodega origen, fecha, subtipo `VENTA`/`CONSUMO_INTERNO`/`MUESTRA`, validación en tiempo real de stock disponible).
    - Formulario de **Ajustes** (`AJUSTE_ENTRADA`/`AJUSTE_SALIDA`, subtipo `MERMA`/`DANO`/`ROBO`/`VENCIMIENTO`/`SOBRANTE`, motivo `observacion` obligatorio).
    - Formulario de **Traslados entre Bodegas** (origen ≠ destino, validación de stock en origen, documento único).
    - **Historial de Movimientos y Anulación:** filtros por fecha, tipo y tercero, detalle de comprobante, botón de exportación de comprobante (invocando el servicio del Bloque C vía contrato) y acción **Anular** con motivo obligatorio (sin `DELETE`).
  - **Módulo 4 (Kardex y Valorización):**
    - Filtros por producto (SKU/Nombre), rango de fechas y bodega específica o **Consolidado**.
    - Tabla cronológica leyendo snapshots congelados (`movimientos_detalle`): fecha/hora, tipo y consecutivo, detalle/tercero, Entradas, Salidas y Saldos; manejo correcto de traslados en vista por bodega vs. consolidado.
    - Botones de exportación a PDF / Excel / CSV (consumiendo el motor de exportación vía contrato IPC).
  - **Módulo 5 (Toma Física):**
    - Creación de planilla por bodega y categoría opcional, con opción `ocultar_stock_teorico` y exportación/impresión de planilla de conteo.
    - Pantalla de captura rápida de `stock_fisico`, cálculo automático de `diferencia` y `valor_diferencia` con código visual verde (sobrantes) y rojo (faltantes).
    - Botón **"Aplicar Ajustes"** (conciliación ACID generando `AJUSTE_ENTRADA` y/o `AJUSTE_SALIDA` con `subtipo = 'TOMA_FISICA'`) y opción de cancelar toma `'EN_PROGRESO'`.

#### Bloque C — Dashboard (Módulo 1), Reportes (Módulo 6) y Motor de Exportación PDF/Excel/CSV
- **Alcance funcional (`01-reglas-negocio.md`):** `CA-M1-01` a `CA-M1-04` y `CA-M6-01` a `CA-M6-04`.
- **Entregables:**
  - **Módulo 1 (Tablero Principal):**
    - KPIs en tiempo real en la moneda configurada: total referencias activas, total unidades físicas, valor total a costo promedio y valor potencial a precio de venta.
    - Semáforo de alertas: productos agotados (`stock <= 0`) y en punto de reorden (`stock <= stock_min`) con enlace directo a ficha/Kardex.
    - Accesos directos: *Registrar Entrada*, *Registrar Salida*, *Consultar Kardex*.
    - Top de rotación: gráfico/tabla (`recharts`) de los 5 productos con mayor salida en el mes calendario vigente (excluyendo anulados y traslados) + listado de productos sin movimiento en 60/90 días.
  - **Módulo 6 (Reportes):**
    - **Inventario Valorizado Actual** (con filtros de bodega/categoría, costo total, precio de venta y utilidad proyectada).
    - **Reporte de Reabastecimiento** (productos bajo `stock_min` y cantidad sugerida `max(0, stock_max - stock_actual)`).
    - **Histórico de Movimientos por Periodo** (entradas vs. salidas agrupado por fechas, categorías o proveedores, excluyendo anulados).
  - **Motor de Exportación Transversal:**
    - **PDF:** encabezado con datos y logotipo de empresa (`configuracion`), tabla formateada en español y espacio para firmas; soporta los 3 reportes, Kardex, Planilla de Toma Física y Comprobante de Movimiento.
    - **Excel (`.xlsx` con `exceljs`) y CSV:** tablas limpias sin celdas combinadas aptas para análisis contable.

#### Integración y Criterios de Salida — Incremento 2 (Gate 4)
- [ ] Ensamblaje final del `TL`: rutas de navegación y registro de canales IPC de Bloques A, B y C activos sin conflictos.
- [ ] Validación `zod` en el 100% de los canales IPC expuestos por Main.
- [ ] Toda la UI, mensajes de validación y exportaciones están 100% en español y respetan la moneda y decimales de `configuracion`.
- [ ] Veredicto `APROBADO` en **Gate 4** por `BA` (reglas contables y CA), `UX/UI` (fidelidad de flujos y ergonomía) y `SRE` (transacciones ACID, manejo de errores y rutas locales seguras).

---

### Incremento 3 — QA Integral, SRE/Release Windows y Aceptación PO *(Secuencial)*

- **Objetivo:** Verificar calidad funcional y contable integral, certificar confiabilidad operativa local (SQLite WAL, backups/restore, build Windows) y obtener la aceptación final del `PO` para cerrar la Fase 1 (`01-electron`).
- **Dependencias de entrada:** Gate 4 en estado `APROBADO`.

#### Actividades y Entregables del Incremento 3
1. **Fase QA Integral (Gate 5 — Autor: `QA`, Supervisores: `TL` + `BA`):**
   - Ejecución de pruebas automatizadas (`vitest`: motor contable + repositorios + servicios de reportes/exportación).
   - Verificación funcional punta a punta contra **todos** los criterios de aceptación `CA-M1-01` a `CA-M7-03` de `01-reglas-negocio.md`.
   - Auditoría contable específica: conciliación `SUM(stock_bodega) == último saldo_posterior_global` en Kardex, validación de precisión decimal sin derivas, imposibilidad de editar stock manualmente o ejecutar `DELETE` sobre registros con historial, y prueba de anulación de entrada con stock insuficiente vs. suficiente.
   - Si QA emite `CAMBIOS_REQUERIDOS`, el `TL` corrige únicamente los bloqueantes y QA re-ejecuta (máx. 3 rondas).
2. **Fase SRE y Empaquetado Windows (Gate 6 — Autor: `SRE`, Supervisores: `TL` + `QA`):**
   - Verificación de SQLite en modo `WAL`, `foreign_keys = ON`, manejo de cierres limpios (`checkpoint` antes de backup/cierre) y rutas de datos locales en `%APPDATA%` / `app.getPath('userData')`.
   - Prueba real de **Backup manual**, **Backup automático al cerrar** y **Restauración desde `.zip`** (validando recuperación exacta de BD + imágenes de productos + logotipo de empresa, y rechazo controlado de `.zip` corrupto).
   - Verificación de logging estructurado local para diagnóstico de errores no controlados.
   - Generación del empaquetado Windows con `electron-builder` (`.exe` / instalador NSIS) y **smoke test** ejecutado por `QA` sobre el binario empaquetado (no solo en modo dev).
3. **Aceptación Final (Gate 7 — Autor: `PO`):**
   - Revisión del cumplimiento de Gates 1 a 6 en estado `APROBADO`.
   - Validación de **cero invención** y cobertura 100% de `especificaci_n_sistema_de_inventario_desktop.md`.
   - Emisión del acta de cierre de `01-electron` y autorización para iniciar `02-dotnet-desktop`.

#### Criterios de Salida — Incremento 3 (Cierre de Fase 1)
- [ ] Gate 5 (`QA`) en `APROBADO` con 0 bloqueantes abiertos y 100% de pruebas unitarias/integración en verde.
- [ ] Gate 6 (`SRE`) en `APROBADO` con instalador/ejecutable Windows generado y smoke test + backup/restore verificados por `QA`.
- [ ] Gate 7 (`PO`) en `APROBADO` cerrando formalmente `01-electron`.

---

## 4. Matriz de Ownership de Archivos (Cero Conflictos en Paralelo)

Para evitar colisiones durante el Incremento 2, cada archivo y carpeta tiene un **único dueño**. Ningún bloque puede editar archivos fuera de su ownership; si requiere un ajuste en un archivo compartido, registra un bloqueo hacia el `TL`.

| Ruta en `01-electron/` | Dueño Único | Incremento | Regla de Modificación |
| :--- | :---: | :---: | :--- |
| `package.json`, `electron.vite.config.ts`, `tsconfig*.json`, `tailwind.config.*`, `electron-builder.yml` | **TL** (SRE audita builder en Inc. 3) | Inc. 1 / Inc. 3 | Congelados tras Inc. 1; cambios solo vía TL/SRE. |
| `docs/CONTRACTS.md` | **TL** | Inc. 1 | Congelado antes de abrir Inc. 2. |
| `src/shared/types/*`, `src/shared/schemas/*`, `src/shared/constants/*` | **TL** | Inc. 1 | Contratos y esquemas `zod` compartidos; solo lectura para Bloques A/B/C. |
| `src/main/db/*` (conexión, WAL, migraciones, seed) | **TL** | Inc. 1 | Solo TL. |
| `src/main/core/*` (motor contable CPP, ACID, consecutivos, anulaciones, conciliación) | **TL** | Inc. 1 | Solo TL; cubierto por `tests/core/*`. |
| `src/main/index.ts`, `src/main/ipc/register-handlers.ts`, `src/preload/index.ts` | **TL** (Integrador) | Inc. 1 + Ensamblaje Inc. 2 | Cableado raíz que importa los registradores de cada bloque. |
| `src/renderer/App.tsx`, `src/renderer/layouts/*`, `src/renderer/components/ui/*`, `src/renderer/context/ConfigContext.tsx` | **TL** (base en Inc. 1) | Inc. 1 + Ensamblaje Inc. 2 | Shell, menú lateral y componentes UI primitivos reutilizables. |
| `src/main/modules/maestros/*`, `src/main/modules/configuracion/*`, `src/main/ipc/maestros.ipc.ts`, `src/main/ipc/configuracion.ipc.ts` | **Bloque A** | Inc. 2 | Exclusivo Bloque A (Maestros + Config + servicio Backup/Restore). |
| `src/renderer/features/maestros/*`, `src/renderer/features/configuracion/*` | **Bloque A** | Inc. 2 | Exclusivo Bloque A. |
| `src/main/modules/operaciones/*`, `src/main/modules/kardex/*`, `src/main/modules/toma-fisica/*`, `src/main/ipc/operaciones.ipc.ts`, `src/main/ipc/kardex.ipc.ts`, `src/main/ipc/toma-fisica.ipc.ts` | **Bloque B** | Inc. 2 | Exclusivo Bloque B (consume `src/main/core/*` sin editarlo). |
| `src/renderer/features/operaciones/*`, `src/renderer/features/kardex/*`, `src/renderer/features/toma-fisica/*` | **Bloque B** | Inc. 2 | Exclusivo Bloque B. |
| `src/main/modules/dashboard/*`, `src/main/modules/reportes/*`, `src/main/modules/exportacion/*`, `src/main/ipc/dashboard.ipc.ts`, `src/main/ipc/reportes.ipc.ts`, `src/main/ipc/exportacion.ipc.ts` | **Bloque C** | Inc. 2 | Exclusivo Bloque C (Dashboard, Reportes y Motor PDF/Excel/CSV). |
| `src/renderer/features/dashboard/*`, `src/renderer/features/reportes/*` | **Bloque C** | Inc. 2 | Exclusivo Bloque C. |
| `tests/core/*` | **TL** | Inc. 1 | Pruebas unitarias del motor contable. |
| `tests/integration/*`, `docs/04-informe-qa.md` | **QA** | Inc. 3 | Exclusivo QA (Gate 5). |
| `src/main/infra/logger.ts`, `docs/05-release-sre.md` | **SRE** | Inc. 3 | Exclusivo SRE (Gate 6; audita también backup/WAL/builder). |

---

## 5. Gestión de Dependencias y Riesgos

| ID | Riesgo / Dependencia | Probabilidad | Impacto | Mitigación Planificada | Responsable |
| :---: | :--- | :---: | :---: | :--- | :---: |
| **R-01** | Compilación nativa de `better-sqlite3` para Electron en Windows (ABI mismatch) | Media | Alto | Validar `electron-rebuild` / `@electron/rebuild` y ejecución de `better-sqlite3` dentro del proceso Main desde el Incremento 1, antes de abrir Inc. 2. | `TL` / `SRE` |
| **R-02** | Cambios tardíos en contratos IPC entre Bloques A, B y C durante Inc. 2 | Media | Alto | Congelar `CONTRACTS.md` y `src/shared/schemas/*` (incluyendo firma del motor de exportación para Kardex, comprobantes y planilla de conteo) en Inc. 1. | `TL` / `PM` |
| **R-03** | Derivas de precisión decimal en CPP, valorización o totales de reportes | Baja | Crítico | Uso obligatorio de `decimal.js` (`ROUND_HALF_UP`) en todo cálculo contable y reportes; prohibido aritmética flotante nativa; cubierto por tests en Inc. 1 y Gate 5. | `TL` / `QA` |
| **R-04** | Backup/Restore con base SQLite bloqueada o WAL sin volcar | Media | Alto | Ejecutar `PRAGMA wal_checkpoint(TRUNCATE)` y usar la API de backup de SQLite antes de comprimir el `.zip`; en restore, cerrar conexión activa, validar estructura del `.zip` y reabrir limpiamente. | `SRE` / `Bloque A` |
| **R-05** | Scope creep (agregar login, campos extra o módulos no especificados) | Media | Alto | Auditoría obligatoria del `PO` en Gates 1, 2, 3 y 7; cualquier ambigüedad se registra como `BLOQUEO_DE_ALCANCE` dirigido al `PO`. | `PO` / `PM` |
| **R-06** | Bucle de correcciones en algún Gate superando 3 rondas | Baja | Medio | Control estricto del contador de rondas en el tablero (Sección 2); al alcanzar Ronda 3 con bloqueantes, detener y escalar al usuario con resumen del conflicto. | `PM` |

---

## 6. Checklist de Revisión del PM (Autoverificación Gate 2)

- [x] ¿Cada tarea tiene un único dueño y archivos asignados sin solapamiento? *(Sección 4)*
- [x] ¿Las dependencias técnicas (BD/Contratos/Motor Contable antes de UI) están respetadas? *(Incremento 1 secuencial antes de Incremento 2 paralelo)*
- [x] ¿Cada hito tiene criterios de salida verificables por `QA` y `SRE`? *(Sección 3)*
- [x] ¿Está definido el control de rondas (máx. 3 por Gate) y la regla de escalamiento al usuario? *(Secciones 1, 2 y 5)*
- [x] ¿Se respetó el principio de cero invención y todas las fuentes de verdad? *(12 tablas del MER, 7 módulos de la spec, moneda `COP ($)`, anulación de entrada al costo original validando stock)*
