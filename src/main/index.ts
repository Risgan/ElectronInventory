import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { app, BrowserWindow, net, protocol } from 'electron';
import { closeDb, getDb } from './db/connection';
import { getActiveCompanyId, resolveSafeMediaPath } from './db/paths';
import { logger } from './infra/logger';
import { initAutoUpdater } from './infra/updater';
import { registerAllIpcHandlers } from './ipc/register-handlers';
import { crearBackupAutomaticoSiAplica } from './modules/configuracion/backup-restore.service';
import { initEmpresas } from './modules/empresas/empresas.service';

process.on('uncaughtException', (error: Error) => {
  logger.error('process', 'Excepción no capturada en el proceso principal.', error);
});

process.on('unhandledRejection', (reason: unknown) => {
  logger.error('process', 'Promesa rechazada no controlada en el proceso principal.', reason);
});

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app-media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true
    }
  }
]);

function registerAppMediaProtocol(): void {
  protocol.handle('app-media', async (request) => {
    try {
      const url = new URL(request.url);
      const rawRelativePath = decodeURIComponent(
        `${url.hostname}${url.pathname}`.replace(/^\/+/, '')
      );
      const safePath = resolveSafeMediaPath(rawRelativePath);

      if (!safePath || !fs.existsSync(safePath)) {
        return new Response('Recurso multimedia no encontrado.', { status: 404 });
      }

      return net.fetch(pathToFileURL(safePath).toString());
    } catch (err) {
      logger.warn('app-media', 'Solicitud multimedia inválida rechazada.', {
        url: request.url,
        detalle: err instanceof Error ? err.message : String(err)
      });
      return new Response('Solicitud multimedia inválida.', { status: 400 });
    }
  });
}

function resolveWindowIconPath(): string | undefined {
  const candidates = [
    path.join(app.getAppPath(), 'build', 'icon.png'),
    path.join(__dirname, '../../build/icon.png')
  ];
  return candidates.find((p) => fs.existsSync(p));
}

function createMainWindow(): BrowserWindow {
  const iconPath = resolveWindowIconPath();
  const mainWindow = new BrowserWindow({
    width: 1366,
    height: 820,
    minWidth: 1100,
    minHeight: 700,
    show: false,
    title: 'Inventario Electron',
    icon: iconPath,
    backgroundColor: '#F8FAFC',
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.on('ready-to-show', () => {
    mainWindow.show();
  });

  const rendererUrl = process.env['ELECTRON_RENDERER_URL'];
  if (rendererUrl) {
    void mainWindow.loadURL(rendererUrl);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  }

  return mainWindow;
}

app.whenReady()
  .then(() => {
    logger.info('lifecycle', 'Iniciando aplicación Sistema de Inventario.', {
      version: app.getVersion(),
      platform: process.platform
    });
    registerAppMediaProtocol();
    const estadoEmpresas = initEmpresas();
    if (estadoEmpresas.empresaActivaId) {
      const db = getDb();
      logger.info('database', 'Base de datos SQLite multi-empresa inicializada correctamente.', {
        empresaActivaId: estadoEmpresas.empresaActivaId,
        totalEmpresas: estadoEmpresas.empresas.length,
        dbPath: db.path
      });
    } else {
      logger.info('database', 'Sin empresas registradas aún; esperando creación de la primera empresa.');
    }
    registerAllIpcHandlers(getDb);
    initAutoUpdater();
    createMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  })
  .catch((err: unknown) => {
    logger.error('lifecycle', 'Error fatal al inicializar la aplicación.', err);
    app.quit();
  });

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

let isShuttingDown = false;

app.on('before-quit', (event) => {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;
  event.preventDefault();

  void (async () => {
    try {
      logger.info('lifecycle', 'Cerrando aplicación; verificando respaldo automático.');
      if (getActiveCompanyId()) {
        const resultadoBackup = await crearBackupAutomaticoSiAplica(getDb());
        if (resultadoBackup) {
          logger.info('backup', 'Respaldo automático al cerrar completado.', {
            archivo: resultadoBackup.nombreArchivo,
            tamanoBytes: resultadoBackup.tamanoBytes
          });
        }
      }
    } catch (err) {
      logger.error('backup', 'Error durante el respaldo automático al cerrar.', err);
    } finally {
      closeDb();
      logger.info('lifecycle', 'Conexión SQLite cerrada limpiamente. Finalizando proceso.');
      app.quit();
    }
  })();
});
