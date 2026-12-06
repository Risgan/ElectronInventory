import type { AppDatabase } from './connection';

const SEED_SQL = `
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
`;

export function runSeed(db: AppDatabase): void {
  const seedTx = db.transaction(() => {
    db.exec(SEED_SQL);
  });
  seedTx();
}
