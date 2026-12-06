import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { TABLAS_ESPERADAS_MER } from '../../src/shared/constants/defaults';
import { type AppDatabase, createMemoryDatabase, initDatabase, closeDb } from '../../src/main/db/connection';
import { getSchemaVersion, runMigrations } from '../../src/main/db/migrations';
import { runSeed } from '../../src/main/db/seed';

describe('Base de datos: migraciones, PRAGMAs y seed idempotente', () => {
  const dbsAbiertas: AppDatabase[] = [];

  afterEach(() => {
    for (const db of dbsAbiertas) {
      if (db.isOpen) {
        db.close();
      }
    }
    dbsAbiertas.length = 0;
    closeDb();
  });

  it('crea exactamente las 12 tablas del MER, PRAGMAs obligatorios y user_version = 1', () => {
    const db = createMemoryDatabase();
    dbsAbiertas.push(db);

    const fkRows = db.pragma<{ foreign_keys: number }>('foreign_keys');
    expect(fkRows[0]?.foreign_keys).toBe(1);

    expect(getSchemaVersion(db)).toBe(1);

    const tablas = db
      .prepare(
        `SELECT name FROM sqlite_master
         WHERE type = 'table' AND name NOT LIKE 'sqlite_%'
         ORDER BY name ASC`
      )
      .all<{ name: string }>()
      .map((r) => r.name);

    const esperadas = [...TABLAS_ESPERADAS_MER].sort();
    expect(tablas).toEqual(esperadas);
    expect(tablas).toHaveLength(12);

    const indices = db
      .prepare(
        `SELECT name FROM sqlite_master
         WHERE type = 'index' AND name NOT LIKE 'sqlite_%'`
      )
      .all<{ name: string }>()
      .map((r) => r.name);

    expect(indices).toContain('uq_categorias_nombre_raiz');
    expect(indices).toContain('idx_movimientos_fecha');
    expect(indices).toContain('idx_movimientos_tipo_estado');
    expect(indices).toContain('idx_detalle_producto_bodega');
    expect(indices).toContain('idx_productos_busqueda');
  });

  it('ejecuta migraciones y seed de forma idempotente sin duplicar registros', () => {
    const db = createMemoryDatabase();
    dbsAbiertas.push(db);

    // Re-ejecutar migraciones y seed múltiples veces
    runMigrations(db);
    runSeed(db);
    runSeed(db);

    const unidades = db.prepare('SELECT COUNT(*) AS total FROM unidades_medida').get<{ total: number }>();
    expect(unidades?.total).toBe(6);

    const bodegas = db.prepare('SELECT * FROM bodegas').all<{ nombre: string; es_principal: number }>();
    expect(bodegas).toHaveLength(1);
    expect(bodegas[0]?.nombre).toBe('Bodega Principal');
    expect(bodegas[0]?.es_principal).toBe(1);

    const config = db
      .prepare('SELECT * FROM configuracion WHERE id = 1')
      .get<{ moneda_codigo: string; moneda_simbolo: string; permitir_stock_negativo: number }>();
    expect(config?.moneda_codigo).toBe('COP');
    expect(config?.moneda_simbolo).toBe('$');
    expect(config?.permitir_stock_negativo).toBe(0);

    const consecutivos = db
      .prepare('SELECT tipo, ultimo_numero FROM consecutivos ORDER BY tipo ASC')
      .all<{ tipo: string; ultimo_numero: number }>();
    expect(consecutivos).toHaveLength(6);
    expect(consecutivos.every((c) => c.ultimo_numero === 0)).toBe(true);
  });

  it('garantiza unicidad de categorías raíz mediante uq_categorias_nombre_raiz', () => {
    const db = createMemoryDatabase();
    dbsAbiertas.push(db);

    db.prepare('INSERT INTO categorias (nombre, id_padre) VALUES (?, NULL)').run('Electrónica');

    expect(() => {
      db.prepare('INSERT INTO categorias (nombre, id_padre) VALUES (?, NULL)').run('Electrónica');
    }).toThrow(/UNIQUE constraint failed/);
  });

  it('activa WAL en archivo físico y genera backup íntegro con VACUUM INTO', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'inv-db-test-'));
    const dbPath = path.join(tmpDir, 'inventario.db');
    const backupPath = path.join(tmpDir, 'backup.db');

    try {
      const db = initDatabase(dbPath);
      dbsAbiertas.push(db);

      const jm = db.pragma<{ journal_mode: string }>('journal_mode');
      expect(jm[0]?.journal_mode.toLowerCase()).toBe('wal');

      db.backup(backupPath);
      expect(fs.existsSync(backupPath)).toBe(true);

      const backupDb = initDatabase(backupPath);
      // Verificar sobre la instancia recién abierta tras cerrar la principal
      backupDb.close();
      closeDb();

      const reopened = initDatabase(backupPath);
      dbsAbiertas.push(reopened);
      const integrity = reopened.pragma<{ integrity_check: string }>('integrity_check');
      expect(integrity[0]?.integrity_check).toBe('ok');
    } finally {
      closeDb();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
