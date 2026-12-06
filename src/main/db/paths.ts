import fs from 'node:fs';
import path from 'node:path';

export interface AppPaths {
  userDataDir: string;
  dataDir: string;
  dbPath: string;
  mediaDir: string;
  productosMediaDir: string;
  empresaMediaDir: string;
  backupsDir: string;
  logsDir: string;
}

let customBaseDir: string | null = null;
let activeCompanyId: string | null = null;

export function setAppBaseDir(dir: string | null): void {
  customBaseDir = dir;
}

export function setActiveCompanyId(companyId: string | null): void {
  activeCompanyId = companyId;
}

export function getActiveCompanyId(): string | null {
  return activeCompanyId;
}

export function getRootUserDataDir(overrideBaseDir?: string): string {
  if (overrideBaseDir) {
    return overrideBaseDir;
  }

  if (customBaseDir) {
    return customBaseDir;
  }

  try {
    // Carga perezosa de Electron para permitir ejecución directa en Node/Vitest
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const electron = require('electron') as { app?: { getPath: (name: string) => string } };
    if (electron?.app?.getPath) {
      return electron.app.getPath('userData');
    }
  } catch {
    // Entorno fuera de Electron (tests o scripts Node)
  }

  return path.resolve(process.cwd(), '.local-userdata');
}

export function getCompanyDir(companyId: string, overrideBaseDir?: string): string {
  return path.join(getRootUserDataDir(overrideBaseDir), 'empresas', companyId);
}

export function getAppPaths(overrideBaseDir?: string): AppPaths {
  const rootDir = getRootUserDataDir(overrideBaseDir);
  const effectiveBaseDir =
    !overrideBaseDir && activeCompanyId
      ? path.join(rootDir, 'empresas', activeCompanyId)
      : rootDir;

  const dataDir = path.join(effectiveBaseDir, 'data');
  const mediaDir = path.join(effectiveBaseDir, 'media');

  return {
    userDataDir: effectiveBaseDir,
    dataDir,
    dbPath: path.join(dataDir, 'inventario.db'),
    mediaDir,
    productosMediaDir: path.join(mediaDir, 'productos'),
    empresaMediaDir: path.join(mediaDir, 'empresa'),
    backupsDir: path.join(effectiveBaseDir, 'backups'),
    logsDir: path.join(rootDir, 'logs')
  };
}

export function ensureAppDirectories(paths: AppPaths): void {
  const dirs = [
    paths.userDataDir,
    paths.dataDir,
    paths.mediaDir,
    paths.productosMediaDir,
    paths.empresaMediaDir,
    paths.backupsDir,
    paths.logsDir
  ];

  for (const dir of dirs) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

export function resolveSafeMediaPath(relativeMediaPath: string, overrideBaseDir?: string): string | null {
  const { mediaDir } = getAppPaths(overrideBaseDir);
  const normalizedRel = relativeMediaPath.replace(/^media[\\/]/i, '');
  const resolvedMediaDir = path.resolve(mediaDir);
  const resolvedTarget = path.resolve(resolvedMediaDir, normalizedRel);

  const prefix = resolvedMediaDir.endsWith(path.sep)
    ? resolvedMediaDir
    : `${resolvedMediaDir}${path.sep}`;

  if (!resolvedTarget.startsWith(prefix)) {
    return null;
  }

  return resolvedTarget;
}
