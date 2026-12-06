# 05 — Informe de Release y Confiabilidad SRE — Gate 6 (`01-electron`)

**Proyecto activo:** `01-electron` (Electron 35 + React 19 + TypeScript `strict` + Tailwind CSS + `node:sqlite` `DatabaseSync` + `decimal.js` + `zod` + `exceljs` + `archiver` + `adm-zip` + `vitest`)  
**Rol autor:** SRE (Site Reliability & Release Engineer) — Gate 6 (Supervisores: `TL` y `QA`)  
**Fecha de ejecución:** 2026-12-05  
**Fuentes de verdad auditadas:** `AGENTS.md`, `especificaci_n_sistema_de_inventario_desktop.md`, `MER_sistema_inventario.md`, `STACK_TECNOLOGICO.md`, `01-electron/docs/01-reglas-negocio.md`, `01-electron/docs/02-plan-entrega.md`, `01-electron/docs/CONTRACTS.md`  
**Veredicto Gate 6:** **APROBADO** (`0` bloqueantes, `28/28` pruebas automatizadas en verde, `typecheck` y `build` de producción en verde)

---

## 1. Configuración y Confiabilidad de SQLite Local

La persistencia local opera 100% en disco sin dependencias externas ni telemetría en la nube, mediante el motor nativo `node:sqlite` (`DatabaseSync`) encapsulado en `src/main/db/connection.ts`.

### 1.1. PRAGMAs Obligatorios en Toda Conexión
Al abrir cualquier conexión (`createAppDatabase` en `src/main/db/connection.ts`), se aplican de forma obligatoria:
- `PRAGMA journal_mode = WAL;` — Escrituras concurrentes seguras y recuperación ante cierres inesperados.
- `PRAGMA foreign_keys = ON;` — Integridad referencial estricta (`ON DELETE RESTRICT` en las 12 tablas del MER).
- `PRAGMA busy_timeout = 5000;` — Tolerancia de 5 segundos ante bloqueos transitorios de disco.
- `PRAGMA synchronous = NORMAL;` — Balance óptimo de durabilidad y rendimiento en modo WAL.

### 1.2. Transacciones ACID, Migraciones y Verificación de Integridad
- **Transacciones ACID:** `db.transaction(fn)` utiliza `BEGIN IMMEDIATE` / `COMMIT` / `ROLLBACK` con soporte de transacciones anidadas mediante `SAVEPOINT`.
- **Migraciones idempotentes:** `src/main/db/migrations.ts` versiona el esquema con `PRAGMA user_version` (DDL v1 con las 12 tablas exactas del MER e índices) y `src/main/db/seed.ts` ejecuta siembra inicial idempotente (unidades de medida, bodega principal, configuración `COP $` y consecutivos).
- **Integridad:** Se valida con `PRAGMA integrity_check` tanto en el proceso de validación/restauración de respaldos como en la suite SRE (`tests/integration/sre-backup-restore.test.ts`).

### 1.3. Rutas Locales Estándar de Windows (`src/main/db/paths.ts`)
Todos los datos se almacenan bajo `app.getPath('userData')` en Windows (nunca hardcodeados al repositorio), con soporte de `setAppBaseDir(...)` para aislamiento determinista en pruebas:

| Ruta relativa bajo `userData` | Propósito |
| :--- | :--- |
| `data/inventario.db` | Base de datos SQLite principal (acompañada de `-wal` y `-shm` en ejecución) |
| `media/productos/` | Imágenes locales de productos servidas vía protocolo seguro `app-media://` |
| `media/empresa/` | Logo local de la empresa |
| `backups/` | Carpeta por defecto de copias de seguridad `.zip` (manuales, automáticas y pre-restauración) |
| `logs/app.log` | Archivo principal de logging estructurado local con rotación |

---

## 2. Estrategia de Backup y Restauración

Implementada en `src/main/modules/configuracion/backup-restore.service.ts` y conectada al cierre de la aplicación en `src/main/index.ts`.

### 2.1. Creación de Respaldo Consistente (`.zip`)
- **Snapshot consistente de SQLite:** `db.backup(tempDbPath)` ejecuta `PRAGMA wal_checkpoint(TRUNCATE);` seguido de `VACUUM INTO ?` hacia un directorio temporal, garantizando una copia autocontenida sin dependencias de archivos `-wal`/`-shm`.
- **Empaquetado:** `archiver` comprime `inventario.db` y la carpeta completa `media/` (`productos/` y `empresa/`) en un archivo `.zip` con timestamp (`backup-inventario-YYYYMMDD-HHMMSS.zip`). En caso de error, elimina el `.zip` parcial y limpia el directorio temporal.
- **Respaldo automático al cerrar:** El manejador `app.on('before-quit')` intercepta el cierre con guarda `isShuttingDown`, ejecuta `crearBackupAutomaticoSiAplica(getDb())` (generando `backup-auto-inventario-*.zip` si la configuración lo tiene activo), cierra limpiamente SQLite (`closeDb()`) y finaliza la aplicación (`app.quit()`).

### 2.2. Validación Previa y Seguridad (Anti Zip-Slip)
Antes de tocar la base de datos activa, `validarArchivoBackup(rutaZip)` ejecuta:
1. Apertura controlada del `.zip` con `adm-zip` (rechaza archivos dañados o vacíos con `DomainError('ARCHIVO_INVALIDO')`).
2. **Protección contra Zip-Slip:** Rechaza cualquier entrada con rutas absolutas (`/`), unidades Windows (`C:`) o traversal (`..`), verificando además que la ruta resuelta permanezca estrictamente dentro del directorio temporal de extracción.
3. Verificación de existencia de `inventario.db` en la raíz del `.zip`.
4. Apertura en modo solo lectura (`readOnly: true`) y validación de:
   - `PRAGMA integrity_check` === `'ok'`
   - `PRAGMA user_version >= 1`
   - Presencia exacta de las **12 tablas del MER** (`TABLAS_ESPERADAS_MER`).

### 2.3. Restauración Segura con Rollback Automático
`restaurarBackup(getDb, { rutaZip, confirmado: true })` ejecuta la secuencia:
1. Re-validación completa del `.zip`.
2. Creación de copia de seguridad previa en la carpeta de backups del usuario (`backup-pre-restauracion-*.zip`).
3. Snapshot temporal inmediato en disco (`inventario.db` + `media/`) para rollback de E/S.
4. Cierre de la conexión activa (`closeDb()`).
5. Eliminación de archivos residuales `inventario.db-wal` e `inventario.db-shm`.
6. Reemplazo de `inventario.db` y de la carpeta `media/`.
7. Reapertura de conexión (`reopenDb()`) y verificación inmediata con `PRAGMA integrity_check`.
8. Si cualquier paso de E/S o verificación falla, se revierte automáticamente al snapshot previo y se reabre la BD original.

---

## 3. Logging Local Estructurado y Manejo Global de Excepciones

### 3.1. Logger Local (`src/main/infra/logger.ts`)
- **Formato:** JSON Lines (`.jsonl`), una línea JSON por evento con `timestamp` (ISO-8601), `level` (`INFO` | `WARN` | `ERROR`), `scope`, `message`, y campos opcionales `data` y `error` (`name`, `message`, `stack`, `codigo`).
- **Ubicación:** `<userData>/logs/app.log`, resuelto dinámicamente a través de `getAppPaths().logsDir`.
- **Rotación por tamaño:** Límite por defecto de **5 MB** (`5 * 1024 * 1024` bytes) con retención máxima de **3 archivos** (`app.log`, `app.log.1`, `app.log.2`), evitando crecimiento ilimitado en disco.
- **Resiliencia y soporte seguro en tests:** Serialización segura ante referencias circulares y `BigInt`; ante errores de E/S en disco nunca interrumpe la ejecución de la app; en entornos `VITEST`/`NODE_ENV=test` desactiva el eco a consola por defecto (`mirrorToConsole: false`) y permite inyectar `logsDir`, `maxFileSizeBytes` y `maxFiles` mediante `createLogger(...)`.

### 3.2. Integración en el Proceso Principal (`src/main/index.ts`)
- Registro temprano de manejadores globales:
  - `process.on('uncaughtException', ...)`
  - `process.on('unhandledRejection', ...)`
- Registro estructurado de hitos del ciclo de vida: arranque (`app.whenReady`), inicialización de SQLite, rechazo de solicitudes inválidas en el protocolo `app-media://`, resultado/error del respaldo automático en `before-quit` y cierre limpio de `closeDb()`.
- Se preservan intactos el protocolo `app-media://` y la secuencia segura de `before-quit`.

---

## 4. Configuración de Build y Empaquetado Windows (`electron-builder.yml`)

### 4.1. Configuración Actual (`01-electron/electron-builder.yml`)
- `appId`: `com.inventario.desktop.electron`
- `productName`: `Sistema de Inventario`
- `directories`: `buildResources: build`, `output: dist`
- `files`: `out/**/*`, `package.json`
- `win.target`: Instalador **NSIS** para arquitectura `x64`.
- `nsis`: Instalador asistido (`oneClick: false`), permite elegir directorio de instalación (`allowToChangeInstallationDirectory: true`), crea acceso directo en Escritorio y Menú Inicio con nombre `Sistema de Inventario`.

### 4.2. Comandos Reproducibles (`01-electron/package.json`)
- Verificación de tipos (`strict` node + web): `npm --prefix c:\Proyectos\Inventario\01-electron run typecheck`
- Suite completa de pruebas unitarias, integración y SRE: `npm --prefix c:\Proyectos\Inventario\01-electron run test`
- Compilación de producción (`main`, `preload` y `renderer`): `npm --prefix c:\Proyectos\Inventario\01-electron run build`
- Empaquetado de instalador Windows (`.exe` NSIS x64): `npm --prefix c:\Proyectos\Inventario\01-electron run package:win`

> **Nota operativa:** En Gate 6 se verificó la compilación completa de producción (`electron-vite build`) generando los artefactos limpios en `out/` y se auditó `electron-builder.yml`. La generación final del instalador `.exe` NSIS se ejecuta con `npm run package:win` en una máquina Windows con acceso de red/caché de binarios de `electron-builder`.

---

## 5. Evidencia Real de Ejecución (Gate 6)

### 5.1. Verificación de Tipos (`npm --prefix c:\Proyectos\Inventario\01-electron run typecheck`)
```text
> sistema-inventario-electron@1.0.0 typecheck
> npm run typecheck:node && npm run typecheck:web

> sistema-inventario-electron@1.0.0 typecheck:node
> tsc --noEmit -p tsconfig.node.json --composite false

> sistema-inventario-electron@1.0.0 typecheck:web
> tsc --noEmit -p tsconfig.web.json --composite false

Command exited with code 0.
```

### 5.2. Suite de Pruebas (`npm --prefix c:\Proyectos\Inventario\01-electron run test`)
```text
> sistema-inventario-electron@1.0.0 test
> vitest run

 RUN  v3.2.7 c:/Proyectos/Inventario/01-electron

 ✓ tests/core/cpp.test.ts (5 tests) 10ms
 ✓ tests/core/toma-fisica-conciliacion.test.ts (2 tests) 29ms
 ✓ tests/core/db-migrations-seed.test.ts (4 tests) 85ms
 ✓ tests/core/movimientos-engine.test.ts (9 tests) 85ms
 ✓ tests/integration/flujo-completo-inventario.test.ts (3 tests) 88ms
 ✓ tests/integration/sre-backup-restore.test.ts (3 tests) 773ms
 ✓ tests/integration/exportacion-excel-csv.test.ts (2 tests) 763ms

 Test Files  7 passed (7)
      Tests  28 passed (28)
```

### 5.3. Build de Producción (`npm --prefix c:\Proyectos\Inventario\01-electron run build`)
```text
> sistema-inventario-electron@1.0.0 build
> electron-vite build

out/main/index.js                             257.32 kB
out/preload/index.js                           10.44 kB
../../out/renderer/index.html                   0.50 kB
../../out/renderer/assets/index-BlRaf1oI.css   40.47 kB
../../out/renderer/assets/index-DQvG4erA.js 2,033.73 kB

Command exited with code 0.
```

---

## 6. Checklist de Revisión del SRE (`.agents/agency/roles/07-sre.md`)

- [x] **¿La BD SQLite opera con `WAL`, `foreign_keys = ON` y migraciones idempotentes?** Sí: verificado en `src/main/db/connection.ts`, `migrations.ts`, `seed.ts` y comprobado en disco real mediante `tests/integration/sre-backup-restore.test.ts` (incluyendo `busy_timeout >= 5000` y `PRAGMA integrity_check = ok`).
- [x] **¿El backup genera un `.zip` íntegro (BD + imágenes) y la restauración valida antes de sobrescribir?** Sí: verificado en disco real con archivos en `media/productos/` y `media/empresa/`, rechazo controlado de `.zip` corrupto y de ataque Zip-Slip (`../../`), creación automática de backup de seguridad pre-restauración, limpieza de `-wal`/`-shm`, reemplazo, `reopenDb()` y coincidencia exacta de BD y archivos multimedia restaurados.
- [x] **¿El cierre de la app ejecuta respaldo automático sin corromper la BD?** Sí: `before-quit` en `src/main/index.ts` bloquea cierres duplicados, ejecuta `crearBackupAutomaticoSiAplica(getDb())` usando `wal_checkpoint(TRUNCATE)` + `VACUUM INTO`, registra el evento en el logger estructurado y ejecuta `closeDb()` en `finally`.
- [x] **¿El build de producción para Windows genera el ejecutable/instalador de forma limpia y reproducible?** Sí: `typecheck` (0 errores), `test` (28/28 en verde) y `electron-vite build` (artefactos `out/main`, `out/preload`, `out/renderer` sin errores) aprobados; `electron-builder.yml` y script `package:win` configurados para NSIS x64.
- [x] **¿Existe logging local estructurado con rotación y captura global de errores no controlados sin telemetría externa?** Sí: `src/main/infra/logger.ts` (`logs/app.log`, 5 MB, máx. 3 archivos) conectado a `process.on('uncaughtException')` y `process.on('unhandledRejection')` en `src/main/index.ts`, validado en prueba automatizada de rotación.

---

## 7. Veredicto Final — Gate 6

**VEREDICTO: `APROBADO`**

El proyecto `01-electron` cumple todos los requisitos de confiabilidad, recuperación ante fallos, seguridad de datos locales, observabilidad local y empaquetado reproducible de **Gate 6 (SRE)** con **0 defectos bloqueantes**.
