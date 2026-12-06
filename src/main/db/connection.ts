import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { runMigrations } from './migrations';
import { ensureAppDirectories, getAppPaths } from './paths';
import { runSeed } from './seed';

export type SqlParam = SQLInputValue | Record<string, SQLInputValue>;

export interface SqlRunResult {
  changes: number;
  lastInsertRowid: number;
}

export interface AppStatement {
  run: (...params: SqlParam[]) => SqlRunResult;
  get: <T = Record<string, unknown>>(...params: SqlParam[]) => T | undefined;
  all: <T = Record<string, unknown>>(...params: SqlParam[]) => T[];
}

export interface AppDatabase {
  readonly path: string;
  readonly isOpen: boolean;
  exec: (sql: string) => void;
  prepare: (sql: string) => AppStatement;
  pragma: <T = Record<string, unknown>>(pragmaSql: string) => T[];
  transaction: <T>(fn: () => T) => () => T;
  backup: (destPath: string) => void;
  close: () => void;
}

function createAppDatabase(dbPath: string): AppDatabase {
  const nativeDb = new DatabaseSync(dbPath);
  let open = true;
  let txDepth = 0;

  // PRAGMAs obligatorios al abrir toda conexión (archivo local y :memory:)
  nativeDb.exec('PRAGMA journal_mode = WAL;');
  nativeDb.exec('PRAGMA foreign_keys = ON;');
  nativeDb.exec('PRAGMA busy_timeout = 5000;');
  nativeDb.exec('PRAGMA synchronous = NORMAL;');

  const exec = (sql: string): void => {
    nativeDb.exec(sql);
  };

  const prepare = (sql: string): AppStatement => {
    const stmt = nativeDb.prepare(sql);
    return {
      run: (...params: SqlParam[]): SqlRunResult => {
        const res = (stmt.run as (...args: SqlParam[]) => {
          changes: number | bigint;
          lastInsertRowid: number | bigint;
        })(...params);
        return {
          changes: Number(res.changes),
          lastInsertRowid: Number(res.lastInsertRowid)
        };
      },
      get: <T = Record<string, unknown>>(...params: SqlParam[]): T | undefined => {
        const row = (stmt.get as (...args: SqlParam[]) => unknown)(...params);
        return row as T | undefined;
      },
      all: <T = Record<string, unknown>>(...params: SqlParam[]): T[] => {
        const rows = (stmt.all as (...args: SqlParam[]) => unknown[])(...params);
        return rows as T[];
      }
    };
  };

  const pragma = <T = Record<string, unknown>>(pragmaSql: string): T[] => {
    const clean = pragmaSql.trim().replace(/^PRAGMA\s+/i, '').replace(/;$/, '');
    return prepare(`PRAGMA ${clean}`).all<T>();
  };

  const transaction = <T>(fn: () => T): (() => T) => {
    return (): T => {
      if (txDepth === 0) {
        txDepth += 1;
        nativeDb.exec('BEGIN IMMEDIATE');
        try {
          const result = fn();
          nativeDb.exec('COMMIT');
          txDepth -= 1;
          return result;
        } catch (err) {
          txDepth -= 1;
          try {
            nativeDb.exec('ROLLBACK');
          } catch {
            // Ignorar si la transacción ya fue revertida por SQLite
          }
          throw err;
        }
      }

      // Soporte seguro de transacciones anidadas mediante SAVEPOINT
      const spName = `sp_nested_${txDepth}`;
      txDepth += 1;
      nativeDb.exec(`SAVEPOINT ${spName}`);
      try {
        const result = fn();
        nativeDb.exec(`RELEASE SAVEPOINT ${spName}`);
        txDepth -= 1;
        return result;
      } catch (err) {
        txDepth -= 1;
        try {
          nativeDb.exec(`ROLLBACK TO SAVEPOINT ${spName}`);
          nativeDb.exec(`RELEASE SAVEPOINT ${spName}`);
        } catch {
          // Ignorar error secundario al revertir savepoint
        }
        throw err;
      }
    };
  };

  const backup = (destPath: string): void => {
    const resolvedDest = path.resolve(destPath);
    const parentDir = path.dirname(resolvedDest);
    if (!fs.existsSync(parentDir)) {
      fs.mkdirSync(parentDir, { recursive: true });
    }
    if (fs.existsSync(resolvedDest)) {
      fs.unlinkSync(resolvedDest);
    }
    nativeDb.exec('PRAGMA wal_checkpoint(TRUNCATE);');
    prepare('VACUUM INTO ?').run(resolvedDest);
  };

  const close = (): void => {
    if (open) {
      nativeDb.close();
      open = false;
    }
  };

  return {
    path: dbPath,
    get isOpen(): boolean {
      return open;
    },
    exec,
    prepare,
    pragma,
    transaction,
    backup,
    close
  };
}

let activeDb: AppDatabase | null = null;
let activeDbPath: string | null = null;

export function initDatabase(customPath?: string): AppDatabase {
  if (activeDb && activeDb.isOpen) {
    return activeDb;
  }

  let targetPath = customPath;
  if (!targetPath) {
    const paths = getAppPaths();
    ensureAppDirectories(paths);
    targetPath = paths.dbPath;
  } else if (targetPath !== ':memory:') {
    const dir = path.dirname(targetPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  const db = createAppDatabase(targetPath);
  runMigrations(db);
  runSeed(db);

  activeDb = db;
  activeDbPath = targetPath;
  return db;
}

export function getDb(): AppDatabase {
  if (!activeDb || !activeDb.isOpen) {
    return initDatabase(activeDbPath ?? undefined);
  }
  return activeDb;
}

export function closeDb(): void {
  if (activeDb) {
    activeDb.close();
    activeDb = null;
  }
}

export function reopenDb(customPath?: string): AppDatabase {
  closeDb();
  return initDatabase(customPath ?? activeDbPath ?? undefined);
}

/**
 * Cierra la conexión actual (con checkpoint WAL) y abre la base de datos correspondiente
 * a la empresa activa configurada en `paths.ts`.
 */
export function switchDatabaseToActiveCompany(): AppDatabase {
  if (activeDb && activeDb.isOpen) {
    try {
      activeDb.exec('PRAGMA wal_checkpoint(TRUNCATE);');
    } catch {
      // Ignorar si la base está en memoria o ya se cerró
    }
  }
  closeDb();
  activeDbPath = null;
  return initDatabase();
}

/**
 * Crea una base de datos SQLite en memoria aislada con PRAGMAs, migraciones y seed.
 * Ideal para pruebas unitarias y de integración con Vitest.
 */
export function createMemoryDatabase(): AppDatabase {
  const db = createAppDatabase(':memory:');
  runMigrations(db);
  runSeed(db);
  return db;
}
