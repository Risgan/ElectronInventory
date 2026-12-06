import { DEFAULTS_SISTEMA } from '../../shared/constants/defaults';
import type { AppDatabase } from './connection';

const DDL_V1 = `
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
`;

export function getSchemaVersion(db: AppDatabase): number {
  const rows = db.pragma<{ user_version: number }>('user_version');
  return rows[0]?.user_version ?? 0;
}

export function runMigrations(db: AppDatabase): void {
  const currentVersion = getSchemaVersion(db);

  if (currentVersion < DEFAULTS_SISTEMA.SCHEMA_VERSION_ACTUAL) {
    const migrateTx = db.transaction(() => {
      if (currentVersion < 1) {
        db.exec(DDL_V1);
        db.exec(`PRAGMA user_version = ${DEFAULTS_SISTEMA.SCHEMA_VERSION_ACTUAL};`);
      }
    });
    migrateTx();
  }
}
