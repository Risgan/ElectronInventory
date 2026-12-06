import fs from 'node:fs';
import path from 'node:path';
import { getAppPaths } from '../db/paths';

export type LogLevel = 'INFO' | 'WARN' | 'ERROR';

export interface LogEntry {
  timestamp: string;
  level: LogLevel;
  scope: string;
  message: string;
  data?: unknown;
  error?: {
    name: string;
    message: string;
    stack?: string;
    codigo?: string;
  };
}

export interface LoggerOptions {
  /** Directorio explícito de logs. Si se omite, se resuelve dinámicamente desde getAppPaths().logsDir */
  logsDir?: string;
  /** Nombre del archivo principal de log (por defecto: app.log) */
  fileName?: string;
  /** Tamaño máximo en bytes antes de rotar (por defecto: 5 MB) */
  maxFileSizeBytes?: number;
  /** Cantidad máxima de archivos retenidos incluyendo app.log (por defecto: 3 -> app.log, app.log.1, app.log.2) */
  maxFiles?: number;
  /** Si es true, refleja WARN y ERROR en consola. Por defecto false en Vitest, true fuera de tests */
  mirrorToConsole?: boolean;
}

export interface AppLogger {
  info: (scope: string, message: string, data?: unknown) => void;
  warn: (scope: string, message: string, data?: unknown) => void;
  error: (scope: string, message: string, err?: unknown, data?: unknown) => void;
  getLogFilePath: () => string;
}

export const DEFAULT_MAX_LOG_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const DEFAULT_MAX_LOG_FILES = 3;
export const DEFAULT_LOG_FILE_NAME = 'app.log';

function isTestEnvironment(): boolean {
  return Boolean(process.env['VITEST'] || process.env['NODE_ENV'] === 'test');
}

function serializeError(err: unknown): LogEntry['error'] {
  if (err instanceof Error) {
    const maybeDomain = err as Error & { codigo?: unknown };
    return {
      name: err.name || 'Error',
      message: err.message,
      stack: err.stack,
      ...(typeof maybeDomain.codigo === 'string' ? { codigo: maybeDomain.codigo } : {})
    };
  }

  if (typeof err === 'string') {
    return {
      name: 'Error',
      message: err
    };
  }

  try {
    return {
      name: 'UnknownError',
      message: JSON.stringify(err)
    };
  } catch {
    return {
      name: 'UnknownError',
      message: String(err)
    };
  }
}

function safeJsonLine(entry: LogEntry): string {
  const seen = new WeakSet<object>();
  const serialized = JSON.stringify(entry, (_key, value: unknown) => {
    if (typeof value === 'bigint') {
      return value.toString();
    }
    if (typeof value === 'object' && value !== null) {
      if (seen.has(value)) {
        return '[Circular]';
      }
      seen.add(value);
    }
    return value;
  });
  return `${serialized}\n`;
}

function rotateLogFilesIfNeeded(
  logFilePath: string,
  incomingBytes: number,
  maxFileSizeBytes: number,
  maxFiles: number
): void {
  if (!fs.existsSync(logFilePath)) {
    return;
  }

  const stats = fs.statSync(logFilePath);
  if (stats.size + incomingBytes < maxFileSizeBytes && stats.size < maxFileSizeBytes) {
    return;
  }

  const maxBackups = Math.max(0, maxFiles - 1);

  if (maxBackups === 0) {
    fs.unlinkSync(logFilePath);
    return;
  }

  // Eliminar el respaldo más antiguo si excede maxFiles (ej. app.log.2 cuando maxFiles = 3)
  const oldestBackup = `${logFilePath}.${maxBackups}`;
  if (fs.existsSync(oldestBackup)) {
    fs.unlinkSync(oldestBackup);
  }

  // Desplazar respaldos existentes hacia arriba (app.log.1 -> app.log.2)
  for (let i = maxBackups - 1; i >= 1; i -= 1) {
    const src = `${logFilePath}.${i}`;
    const dst = `${logFilePath}.${i + 1}`;
    if (fs.existsSync(src)) {
      fs.renameSync(src, dst);
    }
  }

  // Rotar el archivo actual a app.log.1
  fs.renameSync(logFilePath, `${logFilePath}.1`);
}

export function createLogger(options: LoggerOptions = {}): AppLogger {
  const fileName = options.fileName ?? DEFAULT_LOG_FILE_NAME;
  const maxFileSizeBytes = Math.max(256, options.maxFileSizeBytes ?? DEFAULT_MAX_LOG_FILE_SIZE_BYTES);
  const maxFiles = Math.max(1, options.maxFiles ?? DEFAULT_MAX_LOG_FILES);
  const mirrorToConsole = options.mirrorToConsole ?? !isTestEnvironment();

  const resolveLogFilePath = (): string => {
    const dir = options.logsDir ?? getAppPaths().logsDir;
    return path.join(dir, fileName);
  };

  const writeEntry = (entry: LogEntry): void => {
    const line = safeJsonLine(entry);

    if (mirrorToConsole) {
      if (entry.level === 'ERROR') {
        console.error(`[${entry.timestamp}] [${entry.level}] [${entry.scope}] ${entry.message}`, entry.error ?? entry.data ?? '');
      } else if (entry.level === 'WARN') {
        console.warn(`[${entry.timestamp}] [${entry.level}] [${entry.scope}] ${entry.message}`, entry.data ?? '');
      }
    }

    try {
      const logFilePath = resolveLogFilePath();
      const logDir = path.dirname(logFilePath);
      if (!fs.existsSync(logDir)) {
        fs.mkdirSync(logDir, { recursive: true });
      }

      const incomingBytes = Buffer.byteLength(line, 'utf8');
      rotateLogFilesIfNeeded(logFilePath, incomingBytes, maxFileSizeBytes, maxFiles);
      fs.appendFileSync(logFilePath, line, 'utf8');
    } catch (writeErr) {
      // El logger nunca debe tumbar la aplicación por un error de E/S en disco
      if (mirrorToConsole) {
        console.error('[logger] No se pudo escribir en el archivo de log local:', writeErr);
      }
    }
  };

  return {
    info(scope: string, message: string, data?: unknown): void {
      writeEntry({
        timestamp: new Date().toISOString(),
        level: 'INFO',
        scope,
        message,
        ...(data !== undefined ? { data } : {})
      });
    },

    warn(scope: string, message: string, data?: unknown): void {
      writeEntry({
        timestamp: new Date().toISOString(),
        level: 'WARN',
        scope,
        message,
        ...(data !== undefined ? { data } : {})
      });
    },

    error(scope: string, message: string, err?: unknown, data?: unknown): void {
      writeEntry({
        timestamp: new Date().toISOString(),
        level: 'ERROR',
        scope,
        message,
        ...(data !== undefined ? { data } : {}),
        ...(err !== undefined ? { error: serializeError(err) } : {})
      });
    },

    getLogFilePath(): string {
      return resolveLogFilePath();
    }
  };
}

export const logger: AppLogger = createLogger();
