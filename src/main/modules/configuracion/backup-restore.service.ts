import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import AdmZip from 'adm-zip';
import archiver from 'archiver';
import { dialog } from 'electron';
import { TABLAS_ESPERADAS_MER } from '../../../shared/constants/defaults';
import type {
  BackupResultDTO,
  RestaurarBackupInput,
  RestaurarBackupResult,
  ValidacionBackupDTO
} from '../../../shared/types/configuracion.types';
import { DomainError } from '../../core/errors';
import { closeDb, reopenDb, type AppDatabase } from '../../db/connection';
import { ensureAppDirectories, getAppPaths } from '../../db/paths';
import { obtenerConfiguracion } from './configuracion.service';

interface CrearBackupOptions {
  prefijoNombre?: string;
  destinoDir?: string;
}

function formatTimestampParaArchivo(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
    '-',
    pad(date.getHours()),
    pad(date.getMinutes()),
    pad(date.getSeconds())
  ].join('');
}

function removeDirSilent(dirPath: string): void {
  try {
    if (fs.existsSync(dirPath)) {
      fs.rmSync(dirPath, { recursive: true, force: true });
    }
  } catch {
    // Limpieza best-effort de directorios temporales
  }
}

function copyDirRecursive(srcDir: string, destDir: string): void {
  if (!fs.existsSync(srcDir)) {
    return;
  }
  fs.mkdirSync(destDir, { recursive: true });
  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function extraerZipSeguro(rutaZip: string, destDir: string): { incluyeMedia: boolean } {
  let zip: AdmZip;
  try {
    zip = new AdmZip(rutaZip);
  } catch {
    throw new DomainError(
      'ARCHIVO_INVALIDO',
      'El archivo seleccionado no es un paquete .zip válido o está dañado.'
    );
  }

  const resolvedDest = path.resolve(destDir);
  const destPrefix = resolvedDest.endsWith(path.sep) ? resolvedDest : `${resolvedDest}${path.sep}`;
  const entries = zip.getEntries();

  if (entries.length === 0) {
    throw new DomainError('ARCHIVO_INVALIDO', 'El archivo .zip seleccionado está vacío.');
  }

  let incluyeMedia = false;

  for (const entry of entries) {
    const normalizedName = entry.entryName.replace(/\\/g, '/');

    // Protección contra Zip-Slip: rechazar rutas absolutas, unidades Windows o traversal (..)
    if (
      normalizedName.startsWith('/') ||
      /^[a-zA-Z]:/.test(normalizedName) ||
      normalizedName.split('/').includes('..')
    ) {
      throw new DomainError(
        'ARCHIVO_INVALIDO',
        'El archivo de respaldo contiene rutas no seguras y fue rechazado.'
      );
    }

    const targetPath = path.resolve(resolvedDest, normalizedName);
    if (targetPath !== resolvedDest && !targetPath.startsWith(destPrefix)) {
      throw new DomainError(
        'ARCHIVO_INVALIDO',
        'El archivo de respaldo contiene rutas fuera del directorio permitido (Zip-Slip).'
      );
    }

    if (normalizedName === 'media/' || normalizedName.startsWith('media/')) {
      if (!entry.isDirectory) {
        incluyeMedia = true;
      }
    }

    if (entry.isDirectory) {
      fs.mkdirSync(targetPath, { recursive: true });
    } else {
      fs.mkdirSync(path.dirname(targetPath), { recursive: true });
      fs.writeFileSync(targetPath, entry.getData());
    }
  }

  return { incluyeMedia };
}

export async function crearBackup(
  db: AppDatabase,
  options: CrearBackupOptions = {}
): Promise<BackupResultDTO> {
  const config = obtenerConfiguracion(db);
  const paths = getAppPaths();
  ensureAppDirectories(paths);

  const destinoDir = options.destinoDir ?? config.rutaBackupsEfectiva;
  if (!fs.existsSync(destinoDir)) {
    fs.mkdirSync(destinoDir, { recursive: true });
  }

  const now = new Date();
  const prefijo = options.prefijoNombre ?? 'backup-inventario';
  const nombreArchivo = `${prefijo}-${formatTimestampParaArchivo(now)}.zip`;
  const rutaArchivo = path.join(destinoDir, nombreArchivo);

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'inventario-backup-'));
  const tempDbPath = path.join(tempDir, 'inventario.db');

  try {
    // Copia consistente de la base de datos SQLite (WAL checkpoint + VACUUM INTO)
    db.backup(tempDbPath);

    await new Promise<void>((resolve, reject) => {
      const output = fs.createWriteStream(rutaArchivo);
      const archive = archiver('zip', { zlib: { level: 9 } });

      output.on('close', () => resolve());
      output.on('error', (err) => reject(err));
      archive.on('error', (err) => reject(err));

      archive.pipe(output);
      archive.file(tempDbPath, { name: 'inventario.db' });

      if (fs.existsSync(paths.mediaDir)) {
        archive.directory(paths.mediaDir, 'media');
      }

      void archive.finalize();
    });

    const stats = fs.statSync(rutaArchivo);
    return {
      rutaArchivo,
      nombreArchivo,
      tamanoBytes: stats.size,
      creadoEn: now.toISOString()
    };
  } catch (err) {
    // Limpiar zip parcial si falló
    try {
      if (fs.existsSync(rutaArchivo)) {
        fs.unlinkSync(rutaArchivo);
      }
    } catch {
      // Ignorar error secundario
    }
    throw err;
  } finally {
    removeDirSilent(tempDir);
  }
}

export async function crearBackupAutomaticoSiAplica(
  db: AppDatabase
): Promise<BackupResultDTO | null> {
  try {
    const config = obtenerConfiguracion(db);
    if (!config.backupAutomaticoAlCerrar) {
      return null;
    }
    return await crearBackup(db, { prefijoNombre: 'backup-auto-inventario' });
  } catch (err) {
    console.error('[BackupAutomatico] No se pudo completar el respaldo automático al cerrar:', err);
    return null;
  }
}

export function validarArchivoBackup(rutaZip: string): ValidacionBackupDTO {
  if (!fs.existsSync(rutaZip)) {
    throw new DomainError('NO_ENCONTRADO', 'El archivo de respaldo seleccionado no existe.');
  }

  const stats = fs.statSync(rutaZip);
  const tempExtractDir = fs.mkdtempSync(path.join(os.tmpdir(), 'inventario-validate-'));

  try {
    const { incluyeMedia } = extraerZipSeguro(rutaZip, tempExtractDir);
    const extractedDbPath = path.join(tempExtractDir, 'inventario.db');

    if (!fs.existsSync(extractedDbPath)) {
      throw new DomainError(
        'ARCHIVO_INVALIDO',
        'El paquete .zip no contiene el archivo inventario.db en su raíz.'
      );
    }

    let testDb: DatabaseSync | null = null;
    try {
      testDb = new DatabaseSync(extractedDbPath, { readOnly: true });

      const integrityRows = testDb.prepare('PRAGMA integrity_check;').all() as Array<{
        integrity_check: string;
      }>;
      const integridadOk =
        integrityRows.length > 0 &&
        integrityRows.every((r) => r.integrity_check?.toLowerCase() === 'ok');

      if (!integridadOk) {
        throw new DomainError(
          'ARCHIVO_INVALIDO',
          'La base de datos dentro del respaldo falló la verificación de integridad (PRAGMA integrity_check).'
        );
      }

      const versionRows = testDb.prepare('PRAGMA user_version;').all() as Array<{
        user_version: number;
      }>;
      const schemaVersion = Number(versionRows[0]?.user_version ?? 0);
      if (schemaVersion < 1) {
        throw new DomainError(
          'ARCHIVO_INVALIDO',
          'La base de datos del respaldo no tiene una versión de esquema válida.'
        );
      }

      const tableRows = testDb
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
        .all() as Array<{ name: string }>;
      const tableNames = new Set(tableRows.map((t) => t.name));

      const faltantes = TABLAS_ESPERADAS_MER.filter((t) => !tableNames.has(t));
      if (faltantes.length > 0) {
        throw new DomainError(
          'ARCHIVO_INVALIDO',
          `El respaldo está incompleto. Faltan las tablas: ${faltantes.join(', ')}.`
        );
      }

      const prodRow = testDb.prepare('SELECT COUNT(*) AS total FROM productos').get() as
        | { total: number | bigint }
        | undefined;
      const movRow = testDb.prepare('SELECT COUNT(*) AS total FROM movimientos').get() as
        | { total: number | bigint }
        | undefined;

      return {
        rutaZip,
        nombreArchivo: path.basename(rutaZip),
        tamanoBytes: stats.size,
        schemaVersion,
        totalTablas: TABLAS_ESPERADAS_MER.length,
        incluyeMedia,
        totalProductos: Number(prodRow?.total ?? 0),
        totalMovimientos: Number(movRow?.total ?? 0)
      };
    } catch (err) {
      if (err instanceof DomainError) {
        throw err;
      }
      throw new DomainError(
        'ARCHIVO_INVALIDO',
        'El archivo inventario.db dentro del respaldo está corrupto o no es una base de datos SQLite válida.'
      );
    } finally {
      if (testDb) {
        try {
          testDb.close();
        } catch {
          // Ignorar error de cierre temporal
        }
      }
    }
  } finally {
    removeDirSilent(tempExtractDir);
  }
}

export async function seleccionarYValidarBackup(): Promise<ValidacionBackupDTO | null> {
  const result = await dialog.showOpenDialog({
    title: 'Seleccionar copia de seguridad (.zip)',
    properties: ['openFile'],
    filters: [
      {
        name: 'Copias de seguridad (.zip)',
        extensions: ['zip']
      }
    ]
  });

  if (result.canceled || result.filePaths.length === 0) {
    return null;
  }

  return validarArchivoBackup(result.filePaths[0]);
}

function limpiarArchivosWalShm(dbPath: string): void {
  for (const suffix of ['-wal', '-shm']) {
    const file = `${dbPath}${suffix}`;
    if (fs.existsSync(file)) {
      fs.unlinkSync(file);
    }
  }
}

function reemplazarMediaDir(mediaDir: string, sourceMediaDir: string): void {
  removeDirSilent(mediaDir);
  fs.mkdirSync(path.join(mediaDir, 'productos'), { recursive: true });
  fs.mkdirSync(path.join(mediaDir, 'empresa'), { recursive: true });

  if (fs.existsSync(sourceMediaDir)) {
    copyDirRecursive(sourceMediaDir, mediaDir);
  }
}

export async function restaurarBackup(
  getDb: () => AppDatabase,
  input: RestaurarBackupInput
): Promise<RestaurarBackupResult> {
  // 1. Re-validar íntegramente el paquete .zip antes de tocar la BD activa
  validarArchivoBackup(input.rutaZip);

  const paths = getAppPaths();
  ensureAppDirectories(paths);

  const tempExtractDir = fs.mkdtempSync(path.join(os.tmpdir(), 'inventario-restore-'));
  const rollbackDir = fs.mkdtempSync(path.join(os.tmpdir(), 'inventario-rollback-'));

  try {
    extraerZipSeguro(input.rutaZip, tempExtractDir);
    const extractedDbPath = path.join(tempExtractDir, 'inventario.db');
    const extractedMediaDir = path.join(tempExtractDir, 'media');

    // 2. Crear copia de seguridad previa en carpeta de backups del usuario
    const backupSeguridad = await crearBackup(getDb(), {
      prefijoNombre: 'backup-pre-restauracion'
    });

    // 3. Guardar snapshot inmediato de disco para rollback en caso de fallo de E/S
    const rollbackDbPath = path.join(rollbackDir, 'inventario.db');
    const rollbackMediaDir = path.join(rollbackDir, 'media');
    getDb().backup(rollbackDbPath);
    if (fs.existsSync(paths.mediaDir)) {
      copyDirRecursive(paths.mediaDir, rollbackMediaDir);
    }

    // 4. Cerrar BD activa, limpiar WAL/SHM, reemplazar archivos y reabrir
    closeDb();

    try {
      limpiarArchivosWalShm(paths.dbPath);
      fs.copyFileSync(extractedDbPath, paths.dbPath);
      reemplazarMediaDir(paths.mediaDir, extractedMediaDir);

      const reopened = reopenDb();
      const checkRows = reopened.pragma<{ integrity_check: string }>('integrity_check');
      const ok =
        checkRows.length > 0 &&
        checkRows.every((r) => r.integrity_check?.toLowerCase() === 'ok');

      if (!ok) {
        throw new Error('La base de datos restaurada falló la verificación al reabrirse.');
      }

      return {
        restaurado: true,
        backupSeguridadPath: backupSeguridad.rutaArchivo
      };
    } catch (restoreErr) {
      // Rollback automático al estado previo
      try {
        closeDb();
        limpiarArchivosWalShm(paths.dbPath);
        if (fs.existsSync(rollbackDbPath)) {
          fs.copyFileSync(rollbackDbPath, paths.dbPath);
        }
        reemplazarMediaDir(paths.mediaDir, rollbackMediaDir);
        reopenDb();
      } catch (rollbackErr) {
        console.error('[RestaurarBackup] Error crítico durante el rollback:', rollbackErr);
      }

      throw new DomainError(
        'ERROR_INTERNO',
        restoreErr instanceof Error
          ? `No se pudo completar la restauración y se revirtió al estado anterior: ${restoreErr.message}`
          : 'No se pudo completar la restauración y se revirtió al estado anterior.'
      );
    }
  } finally {
    removeDirSilent(tempExtractDir);
    removeDirSilent(rollbackDir);
  }
}
