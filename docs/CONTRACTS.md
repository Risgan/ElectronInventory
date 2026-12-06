# Contratos Técnicos Congelados — Incremento 1 (`01-electron`)

**Proyecto activo:** `01-electron` (Electron + React 19 + TypeScript `strict` + Tailwind CSS + `better-sqlite3` vía IPC + `decimal.js` + `zod` + `exceljs` + PDF + `vitest`)  
**Rol autor:** TL (Tech Lead) — Incremento 1 / Gate 4 (Supervisores: `BA`, `UX/UI`, `SRE`)  
**Fuentes de verdad:** `AGENTS.md`, `especificaci_n_sistema_de_inventario_desktop.md`, `MER_sistema_inventario.md`, `STACK_TECNOLOGICO.md`, `01-electron/docs/01-reglas-negocio.md`, `01-electron/docs/02-plan-entrega.md`, `01-electron/docs/03-diseno-ux-ui.md`  
**Moneda por defecto:** `COP` (`$`), configurable en Módulo 7.  
**Regla crítica de anulación de entrada:** Revierte al costo de la entrada original validando stock suficiente en la bodega destino.  
**Principio de alcance:** Cero invención — estrictamente 7 módulos funcionales y 12 tablas SQLite (sin login/autenticación, sin servidor externo, sin borrado físico de movimientos ni maestros con historial).  
**Idioma obligatorio:** 100% español en UI, validaciones, mensajes de error y documentos exportados.

---

## 1. Estructura Exacta de Carpetas y Ownership (`01-electron/`)

Alineada estrictamente con la Matriz de Ownership de `02-plan-entrega.md` (Sección 4). Ningún bloque del Incremento 2 puede modificar archivos fuera de su ownership.

```text
01-electron/
├── package.json                                  # [TL] Dependencias y scripts congelados
├── electron.vite.config.ts                       # [TL] Configuración electron-vite (main/preload/renderer)
├── electron-builder.yml                          # [TL / SRE en Inc. 3] Empaquetado Windows NSIS (.exe)
├── tsconfig.json                                 # [TL] Base TypeScript strict
├── tsconfig.node.json                            # [TL] Main + Preload + Tests
├── tsconfig.web.json                             # [TL] Renderer (React 19)
├── tailwind.config.ts                            # [TL] Tokens de 03-diseno-ux-ui.md
├── postcss.config.js                             # [TL]
├── vitest.config.ts                              # [TL] Suite unitaria e integración
├── docs/
│   ├── 01-reglas-negocio.md                      # [BA] Gate 1
│   ├── 02-plan-entrega.md                        # [PM] Gate 2
│   ├── 03-diseno-ux-ui.md                        # [UX/UI] Gate 3
│   ├── CONTRACTS.md                              # [TL] Este documento (congelado)
│   ├── 04-informe-qa.md                          # [QA] Gate 5 (Inc. 3)
│   └── 05-release-sre.md                         # [SRE] Gate 6 (Inc. 3)
├── src/
│   ├── shared/                                   # [TL] Contratos compartidos (solo lectura para A/B/C)
│   │   ├── constants/
│   │   │   ├── canales-ipc.ts                    # Constantes de todos los canales IPC (domain:action)
│   │   │   ├── enums.ts                          # Tipos/subtipos de movimiento, estados, tipos de tercero
│   │   │   └── defaults.ts                       # Defaults COP ($), prefijos, decimales
│   │   ├── types/
│   │   │   ├── ipc.types.ts                      # IpcResult<T>, AppError, AppErrorCode, ElectronAPI
│   │   │   ├── maestros.types.ts                 # DTOs Módulo 2
│   │   │   ├── operaciones.types.ts              # DTOs Módulo 3
│   │   │   ├── kardex.types.ts                   # DTOs Módulo 4
│   │   │   ├── toma-fisica.types.ts              # DTOs Módulo 5
│   │   │   ├── dashboard.types.ts                # DTOs Módulo 1
│   │   │   ├── reportes.types.ts                 # DTOs Módulo 6
│   │   │   ├── exportacion.types.ts              # DTOs Motor Exportación
│   │   │   └── configuracion.types.ts            # DTOs Módulo 7 y Backup/Restore
│   │   └── schemas/
│   │       ├── common.schema.ts                  # Validadores Zod: decimalString, idPositivo, isoDate
│   │       ├── maestros.schema.ts                # Esquemas Zod Módulo 2
│   │       ├── operaciones.schema.ts             # Esquemas Zod Módulo 3
│   │       ├── kardex.schema.ts                  # Esquemas Zod Módulo 4
│   │       ├── toma-fisica.schema.ts             # Esquemas Zod Módulo 5
│   │       ├── dashboard.schema.ts               # Esquemas Zod Módulo 1
│   │       ├── reportes.schema.ts                # Esquemas Zod Módulo 6
│   │       ├── exportacion.schema.ts             # Esquemas Zod Exportación
│   │       └── configuracion.schema.ts           # Esquemas Zod Módulo 7
│   ├── preload/
│   │   ├── index.ts                              # [TL] contextBridge.exposeInMainWorld('api', ...)
│   │   └── index.d.ts                            # [TL] Declaración global window.api: ElectronAPI
│   ├── main/
│   │   ├── index.ts                              # [TL] Ciclo de vida Electron, protocolo app-media://, backup al cerrar
│   │   ├── db/                                   # [TL] Capa SQLite
│   │   │   ├── paths.ts                          # Rutas locales bajo app.getPath('userData')
│   │   │   ├── connection.ts                     # Singleton better-sqlite3, PRAGMAs, close/reopen para restore
│   │   │   ├── migrations.ts                     # DDL 12 tablas + índices versionado con PRAGMA user_version
│   │   │   └── seed.ts                           # Seed idempotente (unidades, bodega principal, config, consecutivos)
│   │   ├── core/                                 # [TL] Motor Contable ACID (solo lectura para A/B/C)
│   │   │   ├── decimal.ts                        # Instancia decimal.js (ROUND_HALF_UP) y helpers
│   │   │   ├── errors.ts                         # DomainError y traductor mapToIpcError() en español
│   │   │   ├── cpp.ts                            # Fórmulas puras de Costo Promedio Ponderado
│   │   │   ├── consecutivos.ts                   # Generación atómica de consecutivos en transacción
│   │   │   └── movimientos-engine.ts             # MotorContable: Entrada, Salida, Ajuste, Traslado, Anulación, Conciliación
│   │   ├── infra/
│   │   │   └── logger.ts                         # [SRE] Logging estructurado local (Inc. 3)
│   │   ├── ipc/
│   │   │   ├── ipc-helper.ts                     # [TL] Envoltorio handleIpc(canal, schema, handler)
│   │   │   ├── register-handlers.ts              # [TL] Integrador que registra los 8 archivos *.ipc.ts
│   │   │   ├── maestros.ipc.ts                   # [Bloque A]
│   │   │   ├── configuracion.ipc.ts              # [Bloque A]
│   │   │   ├── operaciones.ipc.ts                # [Bloque B]
│   │   │   ├── kardex.ipc.ts                     # [Bloque B]
│   │   │   ├── toma-fisica.ipc.ts                # [Bloque B]
│   │   │   ├── dashboard.ipc.ts                  # [Bloque C]
│   │   │   ├── reportes.ipc.ts                   # [Bloque C]
│   │   │   └── exportacion.ipc.ts                # [Bloque C]
│   │   └── modules/
│   │       ├── maestros/                         # [Bloque A] productos, categorias, unidades, terceros, bodegas
│   │       ├── configuracion/                    # [Bloque A] perfil, parametros, backup-restore.service.ts
│   │       ├── operaciones/                      # [Bloque B] consultas historial/detalle + puente a MotorContable
│   │       ├── kardex/                           # [Bloque B] consulta cronológica por bodega y consolidado
│   │       ├── toma-fisica/                      # [Bloque B] creación, captura de conteo, puente a conciliación
│   │       ├── dashboard/                        # [Bloque C] KPIs, alertas, top 5 rotación, sin movimiento
│   │       ├── reportes/                         # [Bloque C] inventario valorizado, reabastecimiento, histórico
│   │       └── exportacion/                      # [Bloque C] exportacion.service.ts, pdf-builder.ts, excel-csv-builder.ts
│   └── renderer/
│       ├── index.html                            # [TL]
│       ├── main.tsx                              # [TL]
│       ├── App.tsx                               # [TL] Enrutamiento interno de los 7 módulos + navegación contextual
│       ├── styles/
│       │   └── globals.css                       # [TL] Tailwind + fuentes Windows
│       ├── context/
│       │   └── ConfigContext.tsx                 # [TL] Estado global de configuración, moneda y formato
│       ├── lib/
│       │   └── formatters.ts                     # [TL] Formateo es-CO de moneda, cantidades y fechas
│       ├── layouts/
│       │   └── AppShell.tsx                      # [TL] Sidebar 240px + barra superior contextual 56px
│       ├── components/
│       │   └── ui/                               # [TL] Button, Input, Select, Modal, ConfirmDialog, StatusBadge, Toast, TableSkeleton, EmptyState
│       └── features/
│           ├── maestros/                         # [Bloque A] Módulo 2 (Productos, Categorías/Unidades, Terceros, Bodegas)
│           ├── configuracion/                    # [Bloque A] Módulo 7 (Perfil, Parámetros, Copias de Seguridad)
│           ├── operaciones/                      # [Bloque B] Módulo 3 (Entradas, Salidas, Ajustes, Traslados, Historial)
│           ├── kardex/                           # [Bloque B] Módulo 4 (Filtros, Tabla cronológica, Exportar)
│           ├── toma-fisica/                      # [Bloque B] Módulo 5 (Lista, Captura rápida, Conciliación)
│           ├── dashboard/                        # [Bloque C] Módulo 1 (Accesos directos, KPIs, Semáforo, Rotación)
│           └── reportes/                         # [Bloque C] Módulo 6 (Valorizado, Reabastecimiento, Histórico)
└── tests/
    ├── core/                                     # [TL] Pruebas unitarias Vitest (SQLite :memory:)
    └── integration/                              # [QA] Pruebas de integración Gate 5 (Inc. 3)
```

### Regla de Ensamblaje de IPC y Preload (Cero Conflictos)
- En el Incremento 1, el `TL` deja definida la firma exportada de cada registrador IPC usando un proveedor dinámico de conexión (nunca capturando por valor la instancia inicial de `better-sqlite3`, para garantizar compatibilidad con `close/reopen` en `configuracion:restaurarBackup`):
  ```ts
  export type IpcRegistrar = (getDb: () => Database.Database) => void;
  ```
- Cada handler invoca `getDb()` al ejecutarse para obtener siempre la conexión activa (incluyendo al instanciar `new MotorContable(getDb())`).
- Cada bloque implementa y exporta exactamente una función de registro en su archivo asignado (`registerMaestrosIpc`, `registerConfiguracionIpc`, `registerOperacionesIpc`, `registerKardexIpc`, `registerTomaFisicaIpc`, `registerDashboardIpc`, `registerReportesIpc`, `registerExportacionIpc`).
- `src/main/ipc/register-handlers.ts` y `src/preload/index.ts` son propiedad exclusiva del `TL`.

---

## 2. Esquema SQLite Definitivo (12 Tablas + Índices + PRAGMAs + Seed)

### 2.1. PRAGMAs Obligatorios al Abrir la Conexión

Se ejecutan inmediatamente en `src/main/db/connection.ts` sobre toda conexión (archivo local y `:memory:` en pruebas):

```sql
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;
PRAGMA synchronous = NORMAL;
```

- **Versionamiento de migraciones:** Se gestiona mediante `PRAGMA user_version` (nativo de SQLite, `user_version = 1` para el esquema inicial). **No se crea ninguna tabla adicional de migraciones**, manteniendo exactamente las **12 tablas** de `MER_sistema_inventario.md`.
- **Almacenamiento de decimales (`TEXT`):** Todas las columnas `decimal` del MER se almacenan como `TEXT` con representación decimal exacta (ej. `'0'`, `'12500.50'`, `'10.2500'`). Esto elimina cualquier pérdida de precisión IEEE 754 al leer/escribir con `decimal.js` y garantiza compatibilidad futura con EF Core + `Microsoft.Data.Sqlite` en Fases 2–4. Las validaciones `CHECK` de rango en SQLite usan `CAST(col AS REAL)` únicamente como barrera defensiva de integridad; todo cálculo contable ocurre en `decimal.js`.
- **Fechas (`TEXT`):** Se almacenan en formato ISO-8601 (`YYYY-MM-DDTHH:mm:ss.sssZ` o `YYYY-MM-DDTHH:mm:ss` local según entrada, normalizado a ISO-8601 ordenable lexicográficamente).

### 2.2. DDL Definitivo (Migración v1 — 12 Tablas Exactas)

```sql
-- ============================================================================
-- MIGRACIÓN v1: Sistema de Inventario Desktop (12 tablas exactas del MER)
-- ============================================================================

-- 1. categorias (máx. 2 niveles: raíz -> subcategoría)
CREATE TABLE IF NOT EXISTS categorias (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL CHECK (length(trim(nombre)) > 0),
  id_padre INTEGER NULL REFERENCES categorias(id) ON DELETE RESTRICT,
  activa INTEGER NOT NULL DEFAULT 1 CHECK (activa IN (0, 1)),
  creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (nombre, id_padre),
  CHECK (id_padre IS NULL OR id_padre != id)
);

-- Garantiza unicidad de nombre también en categorías raíz (donde id_padre IS NULL)
CREATE UNIQUE INDEX IF NOT EXISTS uq_categorias_nombre_raiz
  ON categorias(nombre)
  WHERE id_padre IS NULL;

-- 2. unidades_medida
CREATE TABLE IF NOT EXISTS unidades_medida (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL UNIQUE CHECK (length(trim(nombre)) > 0),
  abreviatura TEXT NOT NULL UNIQUE CHECK (length(trim(abreviatura)) > 0),
  permite_decimales INTEGER NOT NULL DEFAULT 0 CHECK (permite_decimales IN (0, 1)),
  activa INTEGER NOT NULL DEFAULT 1 CHECK (activa IN (0, 1))
);

-- 3. productos
CREATE TABLE IF NOT EXISTS productos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sku TEXT NOT NULL UNIQUE CHECK (length(trim(sku)) > 0),
  codigo_barras TEXT NULL UNIQUE CHECK (codigo_barras IS NULL OR length(trim(codigo_barras)) > 0),
  nombre TEXT NOT NULL CHECK (length(trim(nombre)) > 0),
  descripcion TEXT NULL,
  marca TEXT NULL,
  imagen_path TEXT NULL,
  id_categoria INTEGER NOT NULL REFERENCES categorias(id) ON DELETE RESTRICT,
  id_unidad INTEGER NOT NULL REFERENCES unidades_medida(id) ON DELETE RESTRICT,
  stock_min TEXT NOT NULL DEFAULT '0' CHECK (CAST(stock_min AS REAL) >= 0),
  stock_max TEXT NOT NULL DEFAULT '0' CHECK (
    CAST(stock_max AS REAL) >= 0
    AND (CAST(stock_max AS REAL) = 0 OR CAST(stock_max AS REAL) >= CAST(stock_min AS REAL))
  ),
  costo_promedio TEXT NOT NULL DEFAULT '0' CHECK (CAST(costo_promedio AS REAL) >= 0),
  precio_venta TEXT NOT NULL DEFAULT '0' CHECK (CAST(precio_venta AS REAL) >= 0),
  activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
  creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  actualizado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- 4. bodegas
CREATE TABLE IF NOT EXISTS bodegas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL UNIQUE CHECK (length(trim(nombre)) > 0),
  ubicacion TEXT NULL,
  descripcion TEXT NULL,
  es_principal INTEGER NOT NULL DEFAULT 0 CHECK (es_principal IN (0, 1)),
  activa INTEGER NOT NULL DEFAULT 1 CHECK (activa IN (0, 1)),
  creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- 5. stock_bodega
CREATE TABLE IF NOT EXISTS stock_bodega (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  id_producto INTEGER NOT NULL REFERENCES productos(id) ON DELETE RESTRICT,
  id_bodega INTEGER NOT NULL REFERENCES bodegas(id) ON DELETE RESTRICT,
  cantidad_actual TEXT NOT NULL DEFAULT '0',
  actualizado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (id_producto, id_bodega)
);

-- 6. terceros (Proveedores y Clientes)
CREATE TABLE IF NOT EXISTS terceros (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tipo TEXT NOT NULL CHECK (tipo IN ('PROVEEDOR', 'CLIENTE', 'AMBOS')),
  documento TEXT NOT NULL UNIQUE CHECK (length(trim(documento)) > 0),
  nombre TEXT NOT NULL CHECK (length(trim(nombre)) > 0),
  telefono TEXT NULL,
  email TEXT NULL,
  direccion TEXT NULL,
  activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
  creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- 7. movimientos (Encabezado de documento transaccional)
CREATE TABLE IF NOT EXISTS movimientos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  consecutivo TEXT NOT NULL UNIQUE CHECK (length(trim(consecutivo)) > 0),
  tipo TEXT NOT NULL CHECK (
    tipo IN ('ENTRADA', 'SALIDA', 'AJUSTE_ENTRADA', 'AJUSTE_SALIDA', 'TRASLADO', 'ANULACION')
  ),
  subtipo TEXT NULL CHECK (
    subtipo IS NULL OR subtipo IN (
      'VENTA', 'CONSUMO_INTERNO', 'MUESTRA',
      'MERMA', 'DANO', 'ROBO', 'VENCIMIENTO', 'SOBRANTE', 'TOMA_FISICA'
    )
  ),
  fecha TEXT NOT NULL CHECK (length(trim(fecha)) > 0),
  numero_referencia TEXT NULL,
  id_tercero INTEGER NULL REFERENCES terceros(id) ON DELETE RESTRICT,
  id_bodega_origen INTEGER NULL REFERENCES bodegas(id) ON DELETE RESTRICT,
  id_bodega_destino INTEGER NULL REFERENCES bodegas(id) ON DELETE RESTRICT,
  observacion TEXT NULL,
  estado TEXT NOT NULL DEFAULT 'ACTIVO' CHECK (estado IN ('ACTIVO', 'ANULADO')),
  id_movimiento_anulado INTEGER NULL UNIQUE REFERENCES movimientos(id) ON DELETE RESTRICT,
  creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- 8. movimientos_detalle (Líneas + Snapshot congelado de Kardex)
CREATE TABLE IF NOT EXISTS movimientos_detalle (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  id_movimiento INTEGER NOT NULL REFERENCES movimientos(id) ON DELETE RESTRICT,
  id_producto INTEGER NOT NULL REFERENCES productos(id) ON DELETE RESTRICT,
  id_bodega INTEGER NOT NULL REFERENCES bodegas(id) ON DELETE RESTRICT,
  direccion TEXT NOT NULL CHECK (direccion IN ('ENTRADA', 'SALIDA')),
  cantidad TEXT NOT NULL CHECK (CAST(cantidad AS REAL) > 0),
  costo_unitario TEXT NOT NULL CHECK (CAST(costo_unitario AS REAL) >= 0),
  precio_unitario TEXT NULL CHECK (precio_unitario IS NULL OR CAST(precio_unitario AS REAL) >= 0),
  valor_total TEXT NOT NULL CHECK (CAST(valor_total AS REAL) >= 0),
  saldo_anterior_bodega TEXT NOT NULL,
  saldo_posterior_bodega TEXT NOT NULL,
  saldo_anterior_global TEXT NOT NULL,
  saldo_posterior_global TEXT NOT NULL,
  costo_promedio_momento TEXT NOT NULL CHECK (CAST(costo_promedio_momento AS REAL) >= 0)
);

-- 9. tomas_fisicas
CREATE TABLE IF NOT EXISTS tomas_fisicas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  consecutivo TEXT NOT NULL UNIQUE CHECK (length(trim(consecutivo)) > 0),
  id_bodega INTEGER NOT NULL REFERENCES bodegas(id) ON DELETE RESTRICT,
  id_categoria INTEGER NULL REFERENCES categorias(id) ON DELETE RESTRICT,
  fecha_inicio TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  fecha_cierre TEXT NULL,
  estado TEXT NOT NULL DEFAULT 'EN_PROGRESO' CHECK (estado IN ('EN_PROGRESO', 'CONCILIADA', 'CANCELADA')),
  ocultar_stock_teorico INTEGER NOT NULL DEFAULT 0 CHECK (ocultar_stock_teorico IN (0, 1)),
  observacion TEXT NULL,
  id_movimiento_ajuste_entrada INTEGER NULL REFERENCES movimientos(id) ON DELETE RESTRICT,
  id_movimiento_ajuste_salida INTEGER NULL REFERENCES movimientos(id) ON DELETE RESTRICT
);

-- 10. tomas_fisicas_detalle
CREATE TABLE IF NOT EXISTS tomas_fisicas_detalle (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  id_toma_fisica INTEGER NOT NULL REFERENCES tomas_fisicas(id) ON DELETE RESTRICT,
  id_producto INTEGER NOT NULL REFERENCES productos(id) ON DELETE RESTRICT,
  stock_teorico TEXT NOT NULL,
  stock_fisico TEXT NULL CHECK (stock_fisico IS NULL OR CAST(stock_fisico AS REAL) >= 0),
  diferencia TEXT NULL,
  costo_unitario_momento TEXT NOT NULL CHECK (CAST(costo_unitario_momento AS REAL) >= 0),
  valor_diferencia TEXT NULL,
  aprobado INTEGER NOT NULL DEFAULT 0 CHECK (aprobado IN (0, 1)),
  UNIQUE (id_toma_fisica, id_producto)
);

-- 11. configuracion (Registro único id = 1)
CREATE TABLE IF NOT EXISTS configuracion (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  empresa_nombre TEXT NOT NULL DEFAULT 'Mi Empresa' CHECK (length(trim(empresa_nombre)) > 0),
  empresa_nit TEXT NULL,
  empresa_direccion TEXT NULL,
  empresa_telefono TEXT NULL,
  empresa_logo_path TEXT NULL,
  moneda_codigo TEXT NOT NULL DEFAULT 'COP' CHECK (length(trim(moneda_codigo)) > 0),
  moneda_simbolo TEXT NOT NULL DEFAULT '$' CHECK (length(trim(moneda_simbolo)) > 0),
  decimales_cantidad INTEGER NOT NULL DEFAULT 2 CHECK (decimales_cantidad BETWEEN 0 AND 4),
  decimales_moneda INTEGER NOT NULL DEFAULT 2 CHECK (decimales_moneda BETWEEN 0 AND 4),
  permitir_stock_negativo INTEGER NOT NULL DEFAULT 0 CHECK (permitir_stock_negativo IN (0, 1)),
  prefijo_entrada TEXT NOT NULL DEFAULT 'ENT-' CHECK (length(trim(prefijo_entrada)) > 0),
  prefijo_salida TEXT NOT NULL DEFAULT 'SAL-' CHECK (length(trim(prefijo_salida)) > 0),
  prefijo_ajuste TEXT NOT NULL DEFAULT 'AJU-' CHECK (length(trim(prefijo_ajuste)) > 0),
  prefijo_traslado TEXT NOT NULL DEFAULT 'TRA-' CHECK (length(trim(prefijo_traslado)) > 0),
  prefijo_toma_fisica TEXT NOT NULL DEFAULT 'TF-' CHECK (length(trim(prefijo_toma_fisica)) > 0),
  backup_automatico_al_cerrar INTEGER NOT NULL DEFAULT 1 CHECK (backup_automatico_al_cerrar IN (0, 1)),
  ruta_backups TEXT NULL
);

-- 12. consecutivos (Numeración atómica por tipo de documento)
CREATE TABLE IF NOT EXISTS consecutivos (
  tipo TEXT PRIMARY KEY CHECK (
    tipo IN ('ENTRADA', 'SALIDA', 'AJUSTE', 'TRASLADO', 'ANULACION', 'TOMA_FISICA')
  ),
  ultimo_numero INTEGER NOT NULL DEFAULT 0 CHECK (ultimo_numero >= 0)
);

-- ============================================================================
-- 4 ÍNDICES RECOMENDADOS DEL MER
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_movimientos_fecha
  ON movimientos(fecha);

CREATE INDEX IF NOT EXISTS idx_movimientos_tipo_estado
  ON movimientos(tipo, estado);

CREATE INDEX IF NOT EXISTS idx_detalle_producto_bodega
  ON movimientos_detalle(id_producto, id_bodega, id);

CREATE INDEX IF NOT EXISTS idx_productos_busqueda
  ON productos(nombre, sku, codigo_barras);
```

### 2.3. Seed Idempotente (`src/main/db/seed.ts`)

Se ejecuta en una transacción al inicializar la aplicación. Puede correr múltiples veces sin duplicar ni sobrescribir configuraciones del usuario:

```sql
-- 1. Unidades de medida base
INSERT OR IGNORE INTO unidades_medida (nombre, abreviatura, permite_decimales, activa) VALUES
  ('Unidad', 'UND', 0, 1),
  ('Caja', 'CAJ', 0, 1),
  ('Paquete', 'PAQ', 0, 1),
  ('Kilogramo', 'KG', 1, 1),
  ('Litro', 'LT', 1, 1),
  ('Metro', 'MT', 1, 1);

-- 2. Bodega principal (solo si no existe ninguna bodega aún)
INSERT INTO bodegas (nombre, ubicacion, descripcion, es_principal, activa)
SELECT 'Bodega Principal', 'Sede Principal', 'Bodega predeterminada del sistema', 1, 1
WHERE NOT EXISTS (SELECT 1 FROM bodegas);

-- 3. Configuración inicial (registro único id = 1, moneda COP $)
INSERT OR IGNORE INTO configuracion (
  id, empresa_nombre, moneda_codigo, moneda_simbolo,
  decimales_cantidad, decimales_moneda, permitir_stock_negativo,
  prefijo_entrada, prefijo_salida, prefijo_ajuste, prefijo_traslado, prefijo_toma_fisica,
  backup_automatico_al_cerrar
) VALUES (
  1, 'Mi Empresa', 'COP', '$',
  2, 2, 0,
  'ENT-', 'SAL-', 'AJU-', 'TRA-', 'TF-',
  1
);

-- 4. Consecutivos iniciales en 0
INSERT OR IGNORE INTO consecutivos (tipo, ultimo_numero) VALUES
  ('ENTRADA', 0),
  ('SALIDA', 0),
  ('AJUSTE', 0),
  ('TRASLADO', 0),
  ('ANULACION', 0),
  ('TOMA_FISICA', 0);
```

---

## 3. Catálogo Completo de Canales IPC, DTOs y Validaciones Zod

### 3.1. Tipo Estándar de Respuesta IPC (`src/shared/types/ipc.types.ts`)

Todos los canales IPC retornan `Promise<IpcResult<T>>`. Ningún handler lanza excepciones no capturadas al Renderer.

```ts
export type AppErrorCode =
  | 'VALIDACION'
  | 'NO_ENCONTRADO'
  | 'DUPLICADO'
  | 'STOCK_INSUFICIENTE'
  | 'REGLA_NEGOCIO'
  | 'INTEGRIDAD_REFERENCIAL'
  | 'ESTADO_INVALIDO'
  | 'ARCHIVO_INVALIDO'
  | 'CANCELADO_USUARIO'
  | 'ERROR_INTERNO';

export interface AppErrorDetail {
  campo?: string;
  mensaje: string;
}

export interface AppError {
  codigo: AppErrorCode;
  mensaje: string;
  detalles?: AppErrorDetail[];
}

export type IpcResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: AppError };
```

### 3.2. Tipos y Validadores Zod Comunes (`src/shared/schemas/common.schema.ts`)

```ts
// Cadena decimal exacta (sin notación científica, hasta 6 decimales en transporte)
export const decimalStringSchema = z
  .string()
  .trim()
  .regex(/^-?\d+(\.\d{1,6})?$/, 'Debe ingresar un valor numérico válido.');

export const decimalNoNegativoSchema = decimalStringSchema.refine(
  (v) => !v.startsWith('-'),
  'El valor debe ser mayor o igual a cero.'
);

export const decimalPositivoSchema = decimalNoNegativoSchema.refine(
  (v) => Number(v) > 0, // Validación fina reforzada con Decimal.gt(0) en el motor
  'El valor debe ser mayor a cero.'
);

export const idPositivoSchema = z.number().int().positive('Identificador inválido.');
export const isoFechaSchema = z.string().trim().min(10, 'Fecha inválida.');
export const textoRequeridoSchema = z.string().trim().min(1, 'Este campo es obligatorio.');
export const textoOpcionalSchema = z
  .string()
  .trim()
  .transform((v) => (v.length === 0 ? null : v))
  .nullable()
  .optional();
```

### 3.3. Enums Compartidos (`src/shared/constants/enums.ts`)

```ts
export const TIPOS_TERCERO = ['PROVEEDOR', 'CLIENTE', 'AMBOS'] as const;
export type TipoTercero = (typeof TIPOS_TERCERO)[number];

export const TIPOS_MOVIMIENTO = [
  'ENTRADA',
  'SALIDA',
  'AJUSTE_ENTRADA',
  'AJUSTE_SALIDA',
  'TRASLADO',
  'ANULACION'
] as const;
export type TipoMovimiento = (typeof TIPOS_MOVIMIENTO)[number];

export const SUBTIPOS_SALIDA = ['VENTA', 'CONSUMO_INTERNO', 'MUESTRA'] as const;
export type SubtipoSalida = (typeof SUBTIPOS_SALIDA)[number];

export const SUBTIPOS_AJUSTE = [
  'MERMA',
  'DANO',
  'ROBO',
  'VENCIMIENTO',
  'SOBRANTE',
  'TOMA_FISICA'
] as const;
export type SubtipoAjuste = (typeof SUBTIPOS_AJUSTE)[number];

export const SUBTIPOS_AJUSTE_MANUAL = [
  'MERMA',
  'DANO',
  'ROBO',
  'VENCIMIENTO',
  'SOBRANTE'
] as const;
export type SubtipoAjusteManual = (typeof SUBTIPOS_AJUSTE_MANUAL)[number];

export const ESTADOS_MOVIMIENTO = ['ACTIVO', 'ANULADO'] as const;
export type EstadoMovimiento = (typeof ESTADOS_MOVIMIENTO)[number];

export const DIRECCIONES_DETALLE = ['ENTRADA', 'SALIDA'] as const;
export type DireccionDetalle = (typeof DIRECCIONES_DETALLE)[number];

export const ESTADOS_TOMA_FISICA = ['EN_PROGRESO', 'CONCILIADA', 'CANCELADA'] as const;
export type EstadoTomaFisica = (typeof ESTADOS_TOMA_FISICA)[number];

export const TIPOS_CONSECUTIVO = [
  'ENTRADA',
  'SALIDA',
  'AJUSTE',
  'TRASLADO',
  'ANULACION',
  'TOMA_FISICA'
] as const;
export type TipoConsecutivo = (typeof TIPOS_CONSECUTIVO)[number];

export const FORMATOS_EXPORTACION = ['PDF', 'XLSX', 'CSV'] as const;
export type FormatoExportacion = (typeof FORMATOS_EXPORTACION)[number];
```

---

### 3.4. Módulo `maestros` (Dueño: Bloque A — `src/main/ipc/maestros.ipc.ts`)

| Canal IPC | Input (Zod) | Output (`data` en `IpcResult<T>`) | Reglas Clave |
| :--- | :--- | :--- | :--- |
| `maestros:categorias:listar` | `{ soloActivas?: boolean }` | `CategoriaDTO[]` | Incluye `nombrePadre` para renderizar árbol de 2 niveles. |
| `maestros:categorias:crear` | `CrearCategoriaInput` | `CategoriaDTO` | `idPadre` solo puede apuntar a categoría raíz (`id_padre IS NULL`). |
| `maestros:categorias:actualizar` | `ActualizarCategoriaInput` | `CategoriaDTO` | Impide `idPadre === id` o crear 3.er nivel. |
| `maestros:categorias:cambiarEstado` | `{ id: number; activa: boolean }` | `CategoriaDTO` | Desactivación lógica. |
| `maestros:categorias:eliminar` | `{ id: number }` | `{ eliminado: true }` | Solo si no tiene productos, subcategorías ni `tomas_fisicas`. |
| `maestros:unidades:listar` | `{ soloActivas?: boolean }` | `UnidadMedidaDTO[]` | — |
| `maestros:unidades:crear` | `CrearUnidadInput` | `UnidadMedidaDTO` | `nombre` y `abreviatura` únicos. |
| `maestros:unidades:actualizar` | `ActualizarUnidadInput` | `UnidadMedidaDTO` | `nombre` y `abreviatura` únicos. |
| `maestros:unidades:cambiarEstado` | `{ id: number; activa: boolean }` | `UnidadMedidaDTO` | Desactivación lógica. |
| `maestros:unidades:eliminar` | `{ id: number }` | `{ eliminado: true }` | Solo si no tiene productos asociados. |
| `maestros:productos:listar` | `ListarProductosFiltro` | `ProductoListadoDTO[]` | Incluye `stockGlobal` (solo lectura), `tieneMovimientos`, nombres de categoría y unidad. |
| `maestros:productos:obtener` | `{ id: number }` | `ProductoDetalleDTO` | Incluye desglose `stockPorBodega[]` y `tieneMovimientos: boolean`. |
| `maestros:productos:buscarRapido` | `{ termino: string; idBodega?: number }` | `ProductoBusquedaRapidaDTO[]` | Solo `activo = 1`. Prioriza coincidencia exacta por `codigo_barras` o `sku` para lector HID. |
| `maestros:productos:crear` | `CrearProductoInput` | `ProductoListadoDTO` | Sin campo de stock. Valida `stockMax === 0 \|\| stockMax >= stockMin`. |
| `maestros:productos:actualizar` | `ActualizarProductoInput` | `ProductoListadoDTO` | Sin campo de stock. Si `tieneMovimientos`, ignora/rechaza cambios a `costoPromedio`. |
| `maestros:productos:cambiarEstado` | `{ id: number; activo: boolean }` | `ProductoListadoDTO` | Desactivación lógica (`activo = 0`). |
| `maestros:productos:eliminar` | `{ id: number }` | `{ eliminado: true }` | Bloqueado si tiene filas en `movimientos_detalle`, `tomas_fisicas_detalle` o stock != 0. |
| `maestros:productos:seleccionarImagen` | `void` | `{ rutaRelativa: string } \| null` | Abre diálogo nativo (`.png`, `.jpg`, `.jpeg`, `.webp`), copia a `<userData>/media/productos/`. |
| `maestros:terceros:listar` | `ListarTercerosFiltro` | `TerceroDTO[]` | Filtros: `busqueda?`, `tipo?`, `soloActivos?`. |
| `maestros:terceros:crear` | `CrearTerceroInput` | `TerceroDTO` | `documento` único, `email` válido si no nulo. |
| `maestros:terceros:actualizar` | `ActualizarTerceroInput` | `TerceroDTO` | `documento` único. |
| `maestros:terceros:cambiarEstado` | `{ id: number; activo: boolean }` | `TerceroDTO` | Desactivación lógica. |
| `maestros:terceros:eliminar` | `{ id: number }` | `{ eliminado: true }` | Bloqueado si tiene filas en `movimientos`. |
| `maestros:bodegas:listar` | `{ soloActivas?: boolean }` | `BodegaDTO[]` | — |
| `maestros:bodegas:crear` | `CrearBodegaInput` | `BodegaDTO` | Si `esPrincipal = true`, desmarca las demás en la misma transacción. |
| `maestros:bodegas:actualizar` | `ActualizarBodegaInput` | `BodegaDTO` | `nombre` único; gestiona unicidad de `esPrincipal`. |
| `maestros:bodegas:cambiarEstado` | `{ id: number; activa: boolean }` | `BodegaDTO` | Bloquea desactivar si es la única bodega activa restante. |
| `maestros:bodegas:eliminar` | `{ id: number }` | `{ eliminado: true }` | Bloqueado si tiene movimientos, detalle, tomas físicas, stock != 0 o es la única activa. |

**DTOs clave de `maestros` (`src/shared/types/maestros.types.ts`):**
```ts
export interface CategoriaDTO {
  id: number;
  nombre: string;
  idPadre: number | null;
  nombrePadre: string | null;
  activa: boolean;
  creadoEn: string;
}

export interface UnidadMedidaDTO {
  id: number;
  nombre: string;
  abreviatura: string;
  permiteDecimales: boolean;
  activa: boolean;
}

export interface ProductoListadoDTO {
  id: number;
  sku: string;
  codigoBarras: string | null;
  nombre: string;
  descripcion: string | null;
  marca: string | null;
  imagenPath: string | null;
  idCategoria: number;
  categoriaNombre: string;
  idUnidad: number;
  unidadNombre: string;
  unidadAbreviatura: string;
  permiteDecimales: boolean;
  stockMin: string;
  stockMax: string;
  costoPromedio: string;
  precioVenta: string;
  stockGlobal: string;
  tieneMovimientos: boolean;
  activo: boolean;
  creadoEn: string;
  actualizadoEn: string;
}

export interface ProductoDetalleDTO extends ProductoListadoDTO {
  stockPorBodega: Array<{
    idBodega: number;
    bodegaNombre: string;
    cantidadActual: string;
  }>;
}

export interface ProductoBusquedaRapidaDTO {
  id: number;
  sku: string;
  codigoBarras: string | null;
  nombre: string;
  unidadAbreviatura: string;
  permiteDecimales: boolean;
  costoPromedio: string;
  precioVenta: string;
  stockDisponible: string; // En idBodega si se especificó, o global
  coincidenciaExacta: boolean;
}

export interface TerceroDTO {
  id: number;
  tipo: TipoTercero;
  documento: string;
  nombre: string;
  telefono: string | null;
  email: string | null;
  direccion: string | null;
  activo: boolean;
  tieneMovimientos: boolean;
  creadoEn: string;
}

export interface BodegaDTO {
  id: number;
  nombre: string;
  ubicacion: string | null;
  descripcion: string | null;
  esPrincipal: boolean;
  activa: boolean;
  creadoEn: string;
}
```

---

### 3.5. Módulo `operaciones` (Dueño: Bloque B — `src/main/ipc/operaciones.ipc.ts`)

| Canal IPC | Input (Zod) | Output (`data` en `IpcResult<T>`) | Reglas Clave |
| :--- | :--- | :--- | :--- |
| `operaciones:registrarEntrada` | `RegistrarEntradaInput` | `MovimientoRegistradoResult` | Delega en `MotorContable.registrarEntrada()`. Proveedor obligatorio (`PROVEEDOR`/`AMBOS`). |
| `operaciones:registrarSalida` | `RegistrarSalidaInput` | `MovimientoRegistradoResult` | Delega en `MotorContable.registrarSalida()`. Cliente obligatorio si `subtipo === 'VENTA'`. |
| `operaciones:registrarAjuste` | `RegistrarAjusteInput` | `MovimientoRegistradoResult` | Delega en `MotorContable.registrarAjuste()`. `observacion` obligatoria. |
| `operaciones:registrarTraslado` | `RegistrarTrasladoInput` | `MovimientoRegistradoResult` | Delega en `MotorContable.registrarTraslado()`. `idBodegaOrigen !== idBodegaDestino`. |
| `operaciones:anular` | `AnularMovimientoInput` | `AnulacionRegistradaResult` | Delega en `MotorContable.anularMovimiento()`. `observacion` obligatoria; nunca `DELETE`. |
| `operaciones:listar` | `ListarMovimientosFiltro` | `MovimientoResumenDTO[]` | Filtros: `fechaDesde?`, `fechaHasta?`, `tipo?`, `estado?`, `idTercero?`, `busqueda?`. |
| `operaciones:obtenerDetalle` | `{ id: number }` | `MovimientoDetalleCompletoDTO` | Encabezado + líneas + enlace a documento anulado / contra-asiento si existe. |
| `operaciones:consultarStockBodega` | `{ idBodega: number; idsProductos: number[] }` | `Record<number, string>` | Mapa `idProducto -> cantidadActual` para validación en tiempo real en formularios. |

**DTOs y Validaciones Zod de `operaciones` (`src/shared/types/operaciones.types.ts`):**
```ts
export interface RegistrarEntradaInput {
  idTercero: number; // PROVEEDOR o AMBOS activo
  idBodegaDestino: number; // Bodega activa
  fecha: string; // ISO-8601
  numeroReferencia?: string | null;
  observacion?: string | null;
  items: Array<{
    idProducto: number;
    cantidad: string; // > 0
    costoUnitario: string; // >= 0
  }>; // min(1)
}

export interface RegistrarSalidaInput {
  subtipo: SubtipoSalida; // 'VENTA' | 'CONSUMO_INTERNO' | 'MUESTRA'
  idTercero?: number | null; // Obligatorio si subtipo === 'VENTA' (CLIENTE o AMBOS activo)
  idBodegaOrigen: number;
  fecha: string;
  numeroReferencia?: string | null;
  observacion?: string | null;
  items: Array<{
    idProducto: number;
    cantidad: string; // > 0
    precioUnitario?: string | null; // >= 0
  }>; // min(1)
}

export interface RegistrarAjusteInput {
  tipo: 'AJUSTE_ENTRADA' | 'AJUSTE_SALIDA';
  subtipo: SubtipoAjusteManual; // 'MERMA' | 'DANO' | 'ROBO' | 'VENCIMIENTO' | 'SOBRANTE'
  idBodega: number;
  fecha: string;
  observacion: string; // Obligatorio (trim min 1)
  items: Array<{
    idProducto: number;
    cantidad: string; // > 0
    costoUnitario?: string | null; // Opcional en AJUSTE_ENTRADA (default costo_promedio); ignorado en AJUSTE_SALIDA
  }>; // min(1)
}

export interface RegistrarTrasladoInput {
  idBodegaOrigen: number;
  idBodegaDestino: number; // != idBodegaOrigen
  fecha: string;
  observacion?: string | null;
  items: Array<{
    idProducto: number;
    cantidad: string; // > 0
  }>; // min(1)
}

export interface AnularMovimientoInput {
  idMovimiento: number;
  observacion: string; // Motivo obligatorio (trim min 1)
  fecha?: string; // Default fecha/hora actual ISO-8601
}

export interface MovimientoRegistradoResult {
  id: number;
  consecutivo: string;
  tipo: TipoMovimiento;
  valorTotal: string;
}

export interface AnulacionRegistradaResult {
  idMovimientoOriginal: number;
  consecutivoOriginal: string;
  idMovimientoAnulacion: number;
  consecutivoAnulacion: string;
}
```

---

### 3.6. Módulo `kardex` (Dueño: Bloque B — `src/main/ipc/kardex.ipc.ts`)

| Canal IPC | Input (Zod) | Output (`data` en `IpcResult<T>`) | Reglas Clave |
| :--- | :--- | :--- | :--- |
| `kardex:consultar` | `KardexFiltroDTO` | `KardexConsultaDTO` | Lee snapshots congelados de `movimientos_detalle` en orden `m.fecha ASC, md.id ASC`. En vista consolidada (`idBodega == null`), cada `TRASLADO` se agrupa en 1 sola fila informativa sin alterar saldo global ni CPP. |

```ts
export interface KardexFiltroDTO {
  idProducto: number;
  idBodega?: number | null; // null/undefined = Consolidado (todas las bodegas)
  fechaDesde?: string | null;
  fechaHasta?: string | null;
}

export interface KardexFilaDTO {
  idDetalle: number;
  idMovimiento: number;
  fecha: string;
  tipo: TipoMovimiento;
  subtipo: string | null;
  consecutivo: string;
  estadoMovimiento: EstadoMovimiento;
  detalleTercero: string; // Nombre tercero, o "Traslado interno (Bodega A → Bodega B)", o "Anula ENT-0001"
  esTrasladoInternoConsolidado: boolean;
  entradaCantidad: string | null;
  entradaCostoUnitario: string | null;
  entradaValorTotal: string | null;
  salidaCantidad: string | null;
  salidaCostoUnitario: string | null;
  salidaValorTotal: string | null;
  saldoCantidad: string;
  saldoCostoPromedio: string;
  saldoValorTotal: string;
}

export interface KardexConsultaDTO {
  producto: {
    id: number;
    sku: string;
    nombre: string;
    categoriaNombre: string;
    unidadAbreviatura: string;
    permiteDecimales: boolean;
    stockActualVista: string;
    costoPromedioVigente: string;
    valorizacionActual: string;
  };
  bodegaNombre: string; // "Consolidado (Todas las bodegas)" o nombre de bodega
  filas: KardexFilaDTO[];
}
```

---

### 3.7. Módulo `toma-fisica` (Dueño: Bloque B — `src/main/ipc/toma-fisica.ipc.ts`)

| Canal IPC | Input (Zod) | Output (`data` en `IpcResult<T>`) | Reglas Clave |
| :--- | :--- | :--- | :--- |
| `toma-fisica:listar` | `{ estado?: EstadoTomaFisica }` | `TomaFisicaResumenDTO[]` | Orden descendente por `fecha_inicio`. |
| `toma-fisica:obtener` | `{ id: number }` | `TomaFisicaDetalleDTO` | Incluye cabecera, ítems y totales de sobrantes/faltantes calculados con `decimal.js`. |
| `toma-fisica:crear` | `CrearTomaFisicaInput` | `TomaFisicaDetalleDTO` | Genera consecutivo `TF-XXXX`, congela `stock_teorico` y `costo_unitario_momento` de productos activos del alcance. |
| `toma-fisica:actualizarConteo` | `ActualizarConteoTomaInput` | `TomaFisicaDetalleDTO` | Solo en estado `EN_PROGRESO`. Valida `permite_decimales` y `stockFisico >= 0`; recalcula `diferencia` y `valor_diferencia`. |
| `toma-fisica:actualizarOcultarTeorico` | `{ idTomaFisica: number; ocultarStockTeorico: boolean }` | `{ ocultarStockTeorico: boolean }` | Solo en estado `EN_PROGRESO`. |
| `toma-fisica:conciliar` | `{ idTomaFisica: number; observacion?: string \| null }` | `ConciliacionTomaResult` | Delega en `MotorContable.conciliarTomaFisica()`. Transacción ACID única. |
| `toma-fisica:cancelar` | `{ idTomaFisica: number; observacion?: string \| null }` | `TomaFisicaResumenDTO` | Solo desde `EN_PROGRESO` -> `CANCELADA`, registra `fecha_cierre`. |

---

### 3.8. Módulo `dashboard` (Dueño: Bloque C — `src/main/ipc/dashboard.ipc.ts`)

| Canal IPC | Input (Zod) | Output (`data` en `IpcResult<T>`) | Reglas Clave |
| :--- | :--- | :--- | :--- |
| `dashboard:obtenerResumen` | `{ diasSinMovimiento?: 60 \| 90 }` | `DashboardResumenDTO` | Default `60`. Solo productos `activo = 1` y bodegas `activa = 1`. Excluye anulados y traslados del Top 5 de salida del mes vigente. |

```ts
export interface DashboardResumenDTO {
  kpis: {
    totalReferenciasActivas: number;
    totalUnidadesFisicas: string;
    valorTotalCosto: string;
    valorPotencialVenta: string;
  };
  agotados: Array<{
    idProducto: number;
    sku: string;
    nombre: string;
    unidadAbreviatura: string;
    stockActual: string;
    stockMin: string;
  }>;
  puntoReorden: Array<{
    idProducto: number;
    sku: string;
    nombre: string;
    unidadAbreviatura: string;
    stockActual: string;
    stockMin: string;
  }>;
  topRotacionMes: Array<{
    idProducto: number;
    sku: string;
    nombre: string;
    unidadAbreviatura: string;
    cantidadSalidaMes: string;
    valorSalidaMes: string;
  }>;
  sinMovimiento: Array<{
    idProducto: number;
    sku: string;
    nombre: string;
    unidadAbreviatura: string;
    stockActual: string;
    ultimoMovimientoFecha: string | null;
  }>;
  diasSinMovimiento: 60 | 90;
}
```

---

### 3.9. Módulo `reportes` (Dueño: Bloque C — `src/main/ipc/reportes.ipc.ts`)

| Canal IPC | Input (Zod) | Output (`data` en `IpcResult<T>`) | Reglas Clave |
| :--- | :--- | :--- | :--- |
| `reportes:inventarioValorizado` | `{ idBodega?: number \| null; idCategoria?: number \| null }` | `ReporteInventarioValorizadoDTO` | Solo `activo = 1`. Calcula `costoTotal`, `valorVenta` y `utilidadProyectada` con `decimal.js`. |
| `reportes:reabastecimiento` | `{ idBodega?: number \| null; idCategoria?: number \| null }` | `ReporteReabastecimientoDTO` | Solo productos activos con `stockActual < stockMin`; `cantidadSugerida = max(0, stockMax - stockActual)`. |
| `reportes:historicoMovimientos` | `{ fechaDesde: string; fechaHasta: string; agruparPor: 'FECHA' \| 'CATEGORIA' \| 'PROVEEDOR' }` | `ReporteHistoricoMovimientosDTO` | Excluye documentos `estado = 'ANULADO'` y traslados internos del balance entradas vs. salidas. |

---

### 3.10. Módulo `exportacion` (Dueño: Bloque C — `src/main/ipc/exportacion.ipc.ts`)

| Canal IPC | Input (Zod) | Output (`data` en `IpcResult<T>`) | Consumidores |
| :--- | :--- | :--- | :--- |
| `exportacion:comprobanteMovimiento` | `{ idMovimiento: number; formato: FormatoExportacion }` | `ExportacionResult` | Bloque B (Operaciones) |
| `exportacion:kardex` | `{ filtro: KardexFiltroDTO; formato: FormatoExportacion }` | `ExportacionResult` | Bloque B (Kardex) |
| `exportacion:planillaTomaFisica` | `{ idTomaFisica: number; formato: FormatoExportacion }` | `ExportacionResult` | Bloque B (Toma Física) |
| `exportacion:inventarioValorizado` | `{ filtro: ReporteInventarioValorizadoFiltroDTO; formato: FormatoExportacion }` | `ExportacionResult` | Bloque C (Reportes) |
| `exportacion:reabastecimiento` | `{ filtro: ReporteReabastecimientoFiltroDTO; formato: FormatoExportacion }` | `ExportacionResult` | Bloque C (Reportes) |
| `exportacion:historicoMovimientos` | `{ filtro: ReporteHistoricoFiltroDTO; formato: FormatoExportacion }` | `ExportacionResult` | Bloque C (Reportes) |

```ts
export interface ExportacionResult {
  cancelado: boolean;
  rutaArchivo?: string;
}
```

---

### 3.11. Módulo `configuracion` (Dueño: Bloque A — `src/main/ipc/configuracion.ipc.ts`)

| Canal IPC | Input (Zod) | Output (`data` en `IpcResult<T>`) | Reglas Clave |
| :--- | :--- | :--- | :--- |
| `configuracion:obtener` | `void` | `ConfiguracionDTO` | Lee `configuracion` (`id = 1`) + `rutaBackupsEfectiva`. |
| `configuracion:actualizarPerfil` | `ActualizarPerfilEmpresaInput` | `ConfiguracionDTO` | Actualiza empresa, NIT, dirección, teléfono, logo, moneda (`codigo`, `simbolo`). |
| `configuracion:actualizarParametros` | `ActualizarParametrosInput` | `ConfiguracionDTO` | Actualiza `permitirStockNegativo`, decimales (`0..4`), prefijos, `backupAutomaticoAlCerrar`, `rutaBackups`. |
| `configuracion:seleccionarLogo` | `void` | `{ rutaRelativa: string } \| null` | Diálogo nativo de imagen, copia a `<userData>/media/empresa/`. |
| `configuracion:seleccionarCarpetaBackups` | `void` | `{ ruta: string } \| null` | Diálogo nativo `openDirectory`. |
| `configuracion:crearBackup` | `void` | `BackupResultDTO` | Ejecuta `PRAGMA wal_checkpoint(TRUNCATE)`, copia BD con API nativa `db.backup()` y empaqueta `.zip` con BD + `media/`. |
| `configuracion:validarBackup` | `void` | `ValidacionBackupDTO \| null` | Abre diálogo `.zip`; valida contra *zip-slip* (rechaza entradas con `..`, rutas absolutas o fuera de `inventario.db` y `media/`); verifica `PRAGMA integrity_check` (`ok`), versión de esquema (`PRAGMA user_version >= 1` y `<=` versión actual) y existencia de las 12 tablas esperadas del MER antes de confirmar. |
| `configuracion:restaurarBackup` | `{ rutaZip: string; confirmado: true }` | `{ restaurado: true; backupSeguridadPath: string }` | Requiere `confirmado: true`. Revalida el `.zip` (*zip-slip*, `PRAGMA integrity_check`, `PRAGMA user_version` y 12 tablas). Protocolo obligatorio: (1) crea un backup de seguridad previo (punto de rollback) antes de sobrescribir `inventario.db` y `media/`; (2) ejecuta `PRAGMA wal_checkpoint(TRUNCATE)` y cierra la conexión activa; (3) elimina explícitamente los archivos residuales `inventario.db-wal` e `inventario.db-shm` antes de copiar el `inventario.db` restaurado y reemplazar `media/`; (4) reabre la conexión aplicando PRAGMAs y migraciones (si falla, restaura automáticamente el punto de rollback). |

---

## 4. Firmas Exactas del Motor Contable y del Motor de Exportación

### 4.1. Motor Contable (`src/main/core/*` — Propiedad del TL)

Los Bloques A, B y C **nunca** modifican `stock_bodega` ni `productos.costo_promedio` directamente por SQL; toda mutación contable pasa exclusivamente por `MotorContable`.

#### `src/main/core/cpp.ts` (Funciones Puras)
```ts
import type Decimal from 'decimal.js';

export function calcularCppEntrada(params: {
  stockGlobalActual: Decimal;
  costoActual: Decimal;
  cantidadEntrada: Decimal;
  costoEntrada: Decimal;
}): Decimal;

export function calcularCppAnulacionEntrada(params: {
  stockGlobalActual: Decimal;
  costoActual: Decimal;
  cantidadOriginal: Decimal;
  costoOriginal: Decimal;
}): Decimal;

export function calcularValorTotal(cantidad: Decimal, costoUnitario: Decimal, decimalesMoneda: number): Decimal;
```

#### `src/main/core/consecutivos.ts`
```ts
import type Database from 'better-sqlite3';
import type { TipoConsecutivo } from '../../shared/constants/enums';

/**
 * Debe invocarse únicamente dentro de una transacción ACID activa.
 * Incrementa consecutivos.ultimo_numero + 1 y retorna el prefijo + correlativo (mín. 4 dígitos).
 * Prefijos: configuracion.prefijo_* para ENTRADA, SALIDA, AJUSTE, TRASLADO, TOMA_FISICA;
 * y prefijo fijo 'ANU-' para ANULACION.
 */
export function generarConsecutivoTx(db: Database.Database, tipo: TipoConsecutivo): string;
```

#### `src/main/core/movimientos-engine.ts`
```ts
import type Database from 'better-sqlite3';
import type {
  AnulacionRegistradaResult,
  AnularMovimientoInput,
  MovimientoRegistradoResult,
  RegistrarAjusteInput,
  RegistrarEntradaInput,
  RegistrarSalidaInput,
  RegistrarTrasladoInput
} from '../../shared/types/operaciones.types';
import type { ConciliacionTomaResult } from '../../shared/types/toma-fisica.types';

export interface ConciliarTomaFisicaInput {
  idTomaFisica: number;
  observacion?: string | null;
}

export class MotorContable {
  constructor(private readonly db: Database.Database) {}

  registrarEntrada(input: RegistrarEntradaInput): MovimientoRegistradoResult;
  registrarSalida(input: RegistrarSalidaInput): MovimientoRegistradoResult;
  registrarAjuste(input: RegistrarAjusteInput): MovimientoRegistradoResult;
  registrarTraslado(input: RegistrarTrasladoInput): MovimientoRegistradoResult;
  anularMovimiento(input: AnularMovimientoInput): AnulacionRegistradaResult;
  conciliarTomaFisica(input: ConciliarTomaFisicaInput): ConciliacionTomaResult;
}
```

**Garantías ACID de `MotorContable`:**
1. Cada método público envuelve toda su lógica en `this.db.transaction(...)`. Ante cualquier `DomainError` o fallo SQLite se ejecuta rollback completo.
2. Valida que productos, bodegas y terceros existan y estén activos (`activo = 1` / `activa = 1`).
3. Valida `unidades_medida.permite_decimales` y `configuracion.decimales_cantidad` para cada línea.
4. En `SALIDA`, `AJUSTE_SALIDA` y `TRASLADO`, evalúa la **suma acumulada por producto en la bodega origen** cuando `permitir_stock_negativo = 0`.
5. En `anularMovimiento`:
   - Bloquea anular movimientos con `estado = 'ANULADO'` o `tipo = 'ANULACION'`.
   - En `ENTRADA` / `AJUSTE_ENTRADA`: **siempre** valida `stock_bodega >= cantidad_original` en la bodega destino (incluso si `permitir_stock_negativo = 1`), revierte al `costo_unitario` original y recalcula CPP con `calcularCppAnulacionEntrada`.
   - En `TRASLADO`: **siempre** valida `stock_bodega >= cantidad_original` en la bodega destino original y genera las 2 líneas espejo inversas sin alterar saldo global ni CPP.
   - En `SALIDA` / `AJUSTE_SALIDA`: reingresa al `costo_unitario` original recalculando CPP.

---

### 4.2. Motor de Exportación (`src/main/modules/exportacion/*` — Contrato Congelado por TL, Implementado por Bloque C)

- **PDF:** Generado mediante `webContents.printToPDF()` sobre una `BrowserWindow` oculta (`show: false`, `webPreferences: { sandbox: true }`) cargando plantilla HTML/CSS limpia en español con:
  - Encabezado de empresa (`configuracion`: nombre, NIT, dirección, teléfono y logotipo opcional embebido como data-URI si existe `empresa_logo_path`).
  - Orientación `landscape: true` para **Kardex** (12 columnas) y `landscape: false` (Carta/A4 vertical) para Comprobantes, Planilla de Toma Física y Reportes.
  - Tabla limpia con números alineados a la derecha, totales y bloque de firmas (`Elaborado por`, `Revisado / Bodega`, `Recibido / Aprobado`) + pie con fecha/hora de generación y paginación.
- **Excel (`.xlsx`):** Generado con `exceljs`. Una sola hoja por archivo, fila 1 con encabezados limpios, **cero celdas combinadas**, cifras numéricas escritas como valores numéricos puros (`number`) con formato contable para fórmulas inmediatas.
- **CSV:** UTF-8 con BOM (`\uFEFF`), separador `,` (escape RFC 4180), sin celdas combinadas.
- **Diálogo de guardado:** Usa `dialog.showSaveDialog` nativo de Windows. Si el usuario cancela el diálogo, retorna `{ ok: true, data: { cancelado: true } }`.

```ts
// Firma obligatoria en src/main/modules/exportacion/exportacion.service.ts
export interface ExportacionService {
  exportarComprobanteMovimiento(idMovimiento: number, formato: FormatoExportacion): Promise<ExportacionResult>;
  exportarKardex(filtro: KardexFiltroDTO, formato: FormatoExportacion): Promise<ExportacionResult>;
  exportarPlanillaTomaFisica(idTomaFisica: number, formato: FormatoExportacion): Promise<ExportacionResult>;
  exportarInventarioValorizado(filtro: ReporteInventarioValorizadoFiltroDTO, formato: FormatoExportacion): Promise<ExportacionResult>;
  exportarReabastecimiento(filtro: ReporteReabastecimientoFiltroDTO, formato: FormatoExportacion): Promise<ExportacionResult>;
  exportarHistoricoMovimientos(filtro: ReporteHistoricoFiltroDTO, formato: FormatoExportacion): Promise<ExportacionResult>;
}
```

---

## 5. Precisión Decimal, Rutas Locales y Manejo Estándar de Errores

### 5.1. Convenciones de Precisión Decimal (`src/main/core/decimal.ts`)

```ts
import Decimal from 'decimal.js';

export const MoneyDecimal = Decimal.clone({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP
});
```

- **Prohibición absoluta:** Ningún cálculo de stock, CPP, valor total, utilidad proyectada o diferencia de toma física puede usar `+`, `-`, `*`, `/` nativos de JavaScript (`number`).
- **Escalas de persistencia en SQLite (`TEXT`):**
  - `costo_promedio`, `costo_unitario`, `costo_promedio_momento`, `costo_unitario_momento`: redondeo `ROUND_HALF_UP` a **4 decimales** internos (`toFixed(4)` normalizado sin ceros innecesarios o fijo a 4 decimales para preservar exactitud en múltiples entradas/salidas).
  - `cantidad`, `stock_min`, `stock_max`, `cantidad_actual`, `saldo_*`, `stock_teorico`, `stock_fisico`, `diferencia`: hasta `configuracion.decimales_cantidad` (0 si `permite_decimales = 0`).
  - `precio_venta`, `precio_unitario`, `valor_total`, `valor_diferencia`: redondeo `ROUND_HALF_UP` a `configuracion.decimales_moneda` (por defecto `2`).
- **Presentación en UI y PDF:** Locale `es-CO`, símbolo `configuracion.moneda_simbolo` (`$`) y decimales de `configuracion`. Ejemplo por defecto: `$ 1.250.000,00`.

### 5.2. Rutas Locales bajo `app.getPath('userData')` (`src/main/db/paths.ts`)

Toda persistencia local vive dentro de `app.getPath('userData')` (en Windows: `%APPDATA%\sistema-inventario-desktop\`):

| Recurso | Ruta Física en `userData` | Valor guardado en SQLite |
| :--- | :--- | :--- |
| Base de datos SQLite | `<userData>/data/inventario.db` (+ `-wal`, `-shm`) | N/A |
| Imágenes de productos | `<userData>/media/productos/<uuid>.<ext>` | Ruta relativa: `media/productos/<uuid>.<ext>` |
| Logotipo de empresa | `<userData>/media/empresa/logo-<timestamp>.<ext>` | Ruta relativa: `media/empresa/logo-<timestamp>.<ext>` |
| Backups `.zip` por defecto | `<userData>/backups/backup_inventario_YYYYMMDD_HHmmss.zip` | `configuracion.ruta_backups` (`NULL` = usa esta ruta) |
| Logs locales (SRE) | `<userData>/logs/app.log` | N/A |

- **Portabilidad de backups:** Guardar rutas relativas (`media/...`) en SQLite garantiza que restaurar un `.zip` en otro equipo o perfil de Windows reconstruya imágenes y logotipo sin rutas rotas.
- **Acceso seguro desde Renderer:** El proceso Main registra el protocolo personalizado `app-media://` que resuelve exclusivamente rutas dentro de `<userData>/media/` validando contra *path traversal* (`path.resolve` debe iniciar con `<userData>/media/`).

### 5.3. Manejo Estándar de Errores en Español (`src/main/core/errors.ts` + `src/main/ipc/ipc-helper.ts`)

1. Todo handler IPC usa el envoltorio `handleIpc(canal, schema, handler)`:
   - Valida el payload con `schema.safeParse(rawInput)`. Si falla, retorna `{ ok: false, error: { codigo: 'VALIDACION', mensaje: 'Revisa los datos ingresados.', detalles: [...] } }`.
   - Si el handler lanza `DomainError`, retorna `{ ok: false, error: { codigo, mensaje, detalles } }`.
   - Si SQLite lanza `SQLITE_CONSTRAINT_UNIQUE`, lo traduce a `codigo: 'DUPLICADO'` con mensaje específico por tabla/columna en español (ej. `"El SKU ya está registrado en otro producto."`, `"El documento del tercero ya está registrado."`).
   - Si SQLite lanza `SQLITE_CONSTRAINT_FOREIGNKEY`, lo traduce a `codigo: 'INTEGRIDAD_REFERENCIAL'` (`"No se puede eliminar este registro porque tiene movimientos o registros asociados. Desactívelo en su lugar."`).
   - Cualquier error inesperado se registra en el log local y retorna al usuario `{ ok: false, error: { codigo: 'ERROR_INTERNO', mensaje: 'Ocurrió un error inesperado al procesar la operación. Intente nuevamente.' } }` sin exponer trazas técnicas crudas.

---

## 6. Checklist de Congelación del TL (Incremento 1)

- [x] Estructura de carpetas alineada 100% con la Matriz de Ownership de `02-plan-entrega.md`.
- [x] DDL SQLite definitivo con las **12 tablas exactas** de `MER_sistema_inventario.md`, 4 índices del MER, índice parcial único para categorías raíz, `PRAGMA journal_mode = WAL`, `PRAGMA foreign_keys = ON`, `PRAGMA busy_timeout = 5000` y versionado por `PRAGMA user_version` (cero tablas inventadas).
- [x] Seed idempotente con 6 unidades de medida, Bodega Principal, `configuracion (id = 1)` en `COP ($)` y 6 claves de `consecutivos`.
- [x] Catálogo completo de canales IPC agrupado en los 8 dominios con `IpcResult<T>`, DTOs TypeScript y validaciones Zod.
- [x] Firmas exactas del `MotorContable` (`src/main/core/*`) y del `ExportacionService` (PDF con `webContents.printToPDF`, Excel con `exceljs`, CSV UTF-8 BOM).
- [x] Reglas de precisión decimal (`decimal.js`, `ROUND_HALF_UP`), rutas locales portables bajo `app.getPath('userData')` y traducción estándar de errores en español.
