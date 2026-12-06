import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import AdmZip from 'adm-zip';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({
  app: {
    getPath: () => os.tmpdir(),
    getVersion: () => '1.0.0'
  },
  dialog: {
    showOpenDialog: vi.fn(),
    showSaveDialog: vi.fn()
  },
  BrowserWindow: {
    getFocusedWindow: () => null
  }
}));

import { TABLAS_ESPERADAS_MER } from '../../src/shared/constants/defaults';
import { DomainError } from '../../src/main/core/errors';
import { closeDb, getDb, initDatabase } from '../../src/main/db/connection';
import { ensureAppDirectories, getAppPaths, setAppBaseDir } from '../../src/main/db/paths';
import { createLogger, type LogEntry } from '../../src/main/infra/logger';
import {
  crearBackup,
  crearBackupAutomaticoSiAplica,
  restaurarBackup,
  validarArchivoBackup
} from '../../src/main/modules/configuracion/backup-restore.service';
import { crearCategoria } from '../../src/main/modules/maestros/categorias.service';
import { crearProducto, listarProductos, obtenerProducto } from '../../src/main/modules/maestros/productos.service';
import { crearTercero } from '../../src/main/modules/maestros/terceros.service';
import { listarBodegas } from '../../src/main/modules/maestros/bodegas.service';
import { listarUnidades } from '../../src/main/modules/maestros/unidades.service';
import { listarMovimientos, registrarEntrada } from '../../src/main/modules/operaciones/operaciones.service';

describe('SRE Gate 6 — Confiabilidad SQLite, Backup/Restore en disco y Logger local', () => {
  let tempUserDataDir: string;

  beforeEach(() => {
    closeDb();
    tempUserDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'inventario-sre-gate6-'));
    setAppBaseDir(tempUserDataDir);
    ensureAppDirectories(getAppPaths());
    initDatabase();
  });

  afterEach(() => {
    closeDb();
    setAppBaseDir(null);
    fs.rmSync(tempUserDataDir, { recursive: true, force: true });
  });

  it('Verifica PRAGMAs obligatorios en disco real (WAL, foreign_keys = ON, busy_timeout e integrity_check)', () => {
    const db = getDb();
    const paths = getAppPaths();

    expect(db.path).toBe(paths.dbPath);
    expect(fs.existsSync(paths.dbPath)).toBe(true);

    const journalRows = db.pragma<{ journal_mode: string }>('journal_mode');
    expect(journalRows[0]?.journal_mode?.toLowerCase()).toBe('wal');

    const fkRows = db.pragma<{ foreign_keys: number }>('foreign_keys');
    expect(Number(fkRows[0]?.foreign_keys)).toBe(1);

    const timeoutRows = db.pragma<{ timeout: number }>('busy_timeout');
    expect(Number(timeoutRows[0]?.timeout)).toBeGreaterThanOrEqual(5000);

    const integrityRows = db.pragma<{ integrity_check: string }>('integrity_check');
    expect(integrityRows.length).toBeGreaterThan(0);
    expect(integrityRows.every((r) => r.integrity_check.toLowerCase() === 'ok')).toBe(true);
  });

  it('Genera backup .zip consistente (BD + media/), lo valida, rechaza .zip corrupto y zip-slip, y restaura con closeDb -> limpieza WAL/SHM -> reopenDb', async () => {
    const db = getDb();
    const paths = getAppPaths();

    // 1. Poblar datos reales en BD + archivos reales en media/
    const cat = crearCategoria(db, { nombre: 'Ferretería Industrial' });
    const unidad = listarUnidades(db, { soloActivas: true })[0];
    const bodega = listarBodegas(db, { soloActivas: true })[0];
    const proveedor = crearTercero(db, {
      tipo: 'PROVEEDOR',
      documento: '900123456-7',
      nombre: 'Proveedor SRE S.A.S.'
    });

    const prodOriginal = crearProducto(db, {
      sku: 'SRE-001',
      nombre: 'Llave Dinamométrica 1/2',
      idCategoria: cat.id,
      idUnidad: unidad.id,
      stockMin: '3',
      stockMax: '20',
      precioVenta: '185000'
    });

    const entradaOriginal = registrarEntrada(db, {
      idTercero: proveedor.id,
      idBodegaDestino: bodega.id,
      fecha: new Date().toISOString(),
      numeroReferencia: 'FAC-SRE-001',
      items: [{ idProducto: prodOriginal.id, cantidad: '12', costoUnitario: '115000' }]
    });

    // Crear archivos multimedia reales dentro de media/productos y media/empresa
    const fotoProductoPath = path.join(paths.productosMediaDir, 'sre-001.png');
    const logoEmpresaPath = path.join(paths.empresaMediaDir, 'logo-empresa.png');
    const contenidoFotoOriginal = Buffer.from('PNG-FAKE-PRODUCTO-ORIGINAL-SRE');
    const contenidoLogoOriginal = Buffer.from('PNG-FAKE-LOGO-ORIGINAL-SRE');
    fs.writeFileSync(fotoProductoPath, contenidoFotoOriginal);
    fs.writeFileSync(logoEmpresaPath, contenidoLogoOriginal);

    // 2. Crear backup .zip y validarlo
    const backup = await crearBackup(db);
    expect(fs.existsSync(backup.rutaArchivo)).toBe(true);
    expect(backup.tamanoBytes).toBeGreaterThan(0);

    const validacion = validarArchivoBackup(backup.rutaArchivo);
    expect(validacion.incluyeMedia).toBe(true);
    expect(validacion.totalTablas).toBe(TABLAS_ESPERADAS_MER.length);
    expect(validacion.schemaVersion).toBeGreaterThanOrEqual(1);
    expect(validacion.totalProductos).toBe(1);
    expect(validacion.totalMovimientos).toBe(1);

    // Verificar respaldo automático al cerrar (configuración por defecto lo tiene habilitado)
    const backupAuto = await crearBackupAutomaticoSiAplica(db);
    expect(backupAuto).not.toBeNull();
    expect(backupAuto!.nombreArchivo.startsWith('backup-auto-inventario-')).toBe(true);
    expect(fs.existsSync(backupAuto!.rutaArchivo)).toBe(true);

    // 3. Rechazo controlado de .zip corrupto
    const zipCorruptoPath = path.join(tempUserDataDir, 'corrupto.zip');
    fs.writeFileSync(zipCorruptoPath, Buffer.from('esto no es un archivo zip valido'));
    expect(() => validarArchivoBackup(zipCorruptoPath)).toThrowError(DomainError);
    try {
      validarArchivoBackup(zipCorruptoPath);
    } catch (err) {
      expect(err).toBeInstanceOf(DomainError);
      expect((err as DomainError).codigo).toBe('ARCHIVO_INVALIDO');
    }

    // 4. Rechazo controlado de entrada con path traversal (Zip-Slip)
    const zipSlipPath = path.join(tempUserDataDir, 'zip-slip.zip');
    const maliciousZip = new AdmZip();
    maliciousZip.addFile('safe-placeholder.txt', Buffer.from('payload-malicioso'));
    maliciousZip.getEntries()[0].entryName = '../../escape-zip-slip.txt';
    maliciousZip.writeZip(zipSlipPath);

    expect(() => validarArchivoBackup(zipSlipPath)).toThrowError(DomainError);
    try {
      validarArchivoBackup(zipSlipPath);
    } catch (err) {
      expect(err).toBeInstanceOf(DomainError);
      expect((err as DomainError).codigo).toBe('ARCHIVO_INVALIDO');
      expect((err as DomainError).message).toMatch(/rutas no seguras|Zip-Slip/i);
    }

    // Confirmar que ningún archivo escapó fuera del directorio
    expect(fs.existsSync(path.resolve(tempUserDataDir, '..', 'escape-zip-slip.txt'))).toBe(false);

    // 5. Mutar el estado actual (BD + media/) después del backup para comprobar restauración real
    const prodExtra = crearProducto(db, {
      sku: 'SRE-EXTRA-999',
      nombre: 'Producto Posterior al Backup',
      idCategoria: cat.id,
      idUnidad: unidad.id,
      stockMin: '1',
      stockMax: '10',
      precioVenta: '50000'
    });
    registrarEntrada(db, {
      idTercero: proveedor.id,
      idBodegaDestino: bodega.id,
      fecha: new Date().toISOString(),
      numeroReferencia: 'FAC-SRE-POST',
      items: [{ idProducto: prodExtra.id, cantidad: '5', costoUnitario: '20000' }]
    });

    // Modificar y contaminar carpeta media/
    fs.unlinkSync(fotoProductoPath);
    fs.writeFileSync(logoEmpresaPath, Buffer.from('LOGO-SOBRESCRITO'));
    const archivoIntruso = path.join(paths.productosMediaDir, 'intruso.png');
    fs.writeFileSync(archivoIntruso, Buffer.from('INTRUSO'));

    expect(listarProductos(db, {})).toHaveLength(2);
    expect(listarMovimientos(db, {})).toHaveLength(2);

    // 6. Ejecutar restauración completa: closeDb() -> limpieza -wal/-shm -> reemplazo -> reopenDb()
    const resultadoRestore = await restaurarBackup(getDb, {
      rutaZip: backup.rutaArchivo,
      confirmado: true
    });
    expect(resultadoRestore.restaurado).toBe(true);
    expect(fs.existsSync(resultadoRestore.backupSeguridadPath)).toBe(true);

    // El backup de seguridad pre-restauración debe contener el estado previo (2 productos, 2 movimientos)
    const validacionSeguridad = validarArchivoBackup(resultadoRestore.backupSeguridadPath);
    expect(validacionSeguridad.totalProductos).toBe(2);
    expect(validacionSeguridad.totalMovimientos).toBe(2);

    // 7. Verificar que la BD reabierta tiene PRAGMAs intactos y datos exactamente restaurados
    const dbRestaurada = getDb();
    expect(dbRestaurada.isOpen).toBe(true);

    const integrityAfter = dbRestaurada.pragma<{ integrity_check: string }>('integrity_check');
    expect(integrityAfter.every((r) => r.integrity_check.toLowerCase() === 'ok')).toBe(true);
    expect(dbRestaurada.pragma<{ journal_mode: string }>('journal_mode')[0]?.journal_mode?.toLowerCase()).toBe('wal');
    expect(Number(dbRestaurada.pragma<{ foreign_keys: number }>('foreign_keys')[0]?.foreign_keys)).toBe(1);

    const productosRestaurados = listarProductos(dbRestaurada, {});
    expect(productosRestaurados).toHaveLength(1);
    expect(productosRestaurados[0].sku).toBe('SRE-001');

    const prodRestaurado = obtenerProducto(dbRestaurada, prodOriginal.id);
    expect(prodRestaurado.stockGlobal).toBe('12');
    expect(prodRestaurado.costoPromedio).toBe('115000');

    const movimientosRestaurados = listarMovimientos(dbRestaurada, {});
    expect(movimientosRestaurados).toHaveLength(1);
    expect(movimientosRestaurados[0].consecutivo).toBe(entradaOriginal.consecutivo);

    // Verificar restauración exacta de la carpeta media/
    expect(fs.existsSync(fotoProductoPath)).toBe(true);
    expect(fs.readFileSync(fotoProductoPath).equals(contenidoFotoOriginal)).toBe(true);
    expect(fs.existsSync(logoEmpresaPath)).toBe(true);
    expect(fs.readFileSync(logoEmpresaPath).equals(contenidoLogoOriginal)).toBe(true);
    expect(fs.existsSync(archivoIntruso)).toBe(false);
  });

  it('Escribe logs estructurados locales en logs/app.log y rota correctamente por tamaño reteniendo máximo 3 archivos', () => {
    const paths = getAppPaths();
    const testLogger = createLogger({
      logsDir: paths.logsDir,
      maxFileSizeBytes: 300,
      maxFiles: 3,
      mirrorToConsole: false
    });

    expect(testLogger.getLogFilePath()).toBe(path.join(paths.logsDir, 'app.log'));

    for (let i = 0; i < 12; i += 1) {
      testLogger.info('sre-test', `Evento estructurado de prueba #${i}`, {
        indice: i,
        payload: 'x'.repeat(80)
      });
    }
    testLogger.error('sre-test', 'Error controlado de prueba', new Error('Fallo simulado SRE'));

    const appLog = path.join(paths.logsDir, 'app.log');
    const appLog1 = path.join(paths.logsDir, 'app.log.1');
    const appLog2 = path.join(paths.logsDir, 'app.log.2');
    const appLog3 = path.join(paths.logsDir, 'app.log.3');

    expect(fs.existsSync(appLog)).toBe(true);
    expect(fs.existsSync(appLog1)).toBe(true);
    expect(fs.existsSync(appLog2)).toBe(true);
    expect(fs.existsSync(appLog3)).toBe(false);

    const lines = fs
      .readFileSync(appLog, 'utf8')
      .trim()
      .split('\n')
      .filter(Boolean);
    expect(lines.length).toBeGreaterThan(0);

    const lastEntry = JSON.parse(lines[lines.length - 1]) as LogEntry;
    expect(lastEntry.level).toBe('ERROR');
    expect(lastEntry.scope).toBe('sre-test');
    expect(lastEntry.message).toBe('Error controlado de prueba');
    expect(lastEntry.error?.message).toBe('Fallo simulado SRE');
    expect(typeof lastEntry.timestamp).toBe('string');
  });
});
