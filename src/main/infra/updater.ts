import { app, BrowserWindow, ipcMain } from 'electron';
import { autoUpdater } from 'electron-updater';
import { CANALES_IPC } from '../../shared/constants/canales-ipc';
import type { EstadoActualizacionDTO } from '../../shared/types/actualizacion.types';
import type { IpcResult } from '../../shared/types/ipc.types';
import { closeDb, getDb } from '../db/connection';
import { getActiveCompanyId } from '../db/paths';
import { crearBackupAutomaticoSiAplica } from '../modules/configuracion/backup-restore.service';
import { logger } from './logger';

let estadoActual: EstadoActualizacionDTO = {
  estado: app.isPackaged ? 'inactivo' : 'no-empaquetada',
  versionActual: app.getVersion()
};

let silenciosoEnCurso = false;
let initialized = false;

function broadcastEstado(nuevoEstado: EstadoActualizacionDTO): void {
  estadoActual = nuevoEstado;
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) {
      win.webContents.send(CANALES_IPC.ACTUALIZACION.EVENTO_ESTADO, estadoActual);
    }
  }
}

export function initAutoUpdater(): void {
  if (initialized) {
    return;
  }
  initialized = true;

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('checking-for-update', () => {
    logger.info('updater', 'Buscando actualizaciones en GitHub Releases...');
    broadcastEstado({
      estado: 'buscando',
      versionActual: app.getVersion()
    });
  });

  autoUpdater.on('update-available', (info) => {
    logger.info('updater', 'Nueva versión disponible.', { version: info.version });
    silenciosoEnCurso = false;
    broadcastEstado({
      estado: 'disponible',
      versionActual: app.getVersion(),
      versionNueva: info.version,
      mensaje: `Hay una nueva versión (${info.version}) disponible para descargar.`
    });
  });

  autoUpdater.on('update-not-available', () => {
    logger.info('updater', 'La aplicación ya está en la última versión.');
    const fueSilencioso = silenciosoEnCurso;
    silenciosoEnCurso = false;
    broadcastEstado({
      estado: fueSilencioso ? 'inactivo' : 'actualizada',
      versionActual: app.getVersion(),
      mensaje: fueSilencioso ? undefined : 'Ya tienes la última versión instalada.'
    });
  });

  autoUpdater.on('download-progress', (progress) => {
    broadcastEstado({
      estado: 'descargando',
      versionActual: app.getVersion(),
      versionNueva: estadoActual.versionNueva,
      porcentaje: Math.round(progress.percent)
    });
  });

  autoUpdater.on('update-downloaded', (info) => {
    logger.info('updater', 'Actualización descargada y lista para instalar.', {
      version: info.version
    });
    broadcastEstado({
      estado: 'descargada',
      versionActual: app.getVersion(),
      versionNueva: info.version,
      porcentaje: 100,
      mensaje: `La versión ${info.version} está lista. Reinicia para instalarla.`
    });
  });

  autoUpdater.on('error', (err) => {
    logger.warn('updater', 'Error al verificar/descargar actualización.', {
      message: err?.message ?? String(err)
    });
    const fueSilencioso = silenciosoEnCurso;
    silenciosoEnCurso = false;
    if (fueSilencioso) {
      broadcastEstado({
        estado: 'inactivo',
        versionActual: app.getVersion()
      });
      return;
    }
    broadcastEstado({
      estado: 'error',
      versionActual: app.getVersion(),
      mensaje: 'No fue posible consultar actualizaciones. Verifica tu conexión a internet.'
    });
  });

  // Handlers IPC
  ipcMain.handle(
    CANALES_IPC.ACTUALIZACION.OBTENER_ESTADO,
    (): IpcResult<EstadoActualizacionDTO> => ({
      ok: true,
      data: estadoActual
    })
  );

  ipcMain.handle(
    CANALES_IPC.ACTUALIZACION.BUSCAR,
    async (): Promise<IpcResult<EstadoActualizacionDTO>> => {
      if (!app.isPackaged) {
        const devState: EstadoActualizacionDTO = {
          estado: 'no-empaquetada',
          versionActual: app.getVersion(),
          mensaje:
            'Las actualizaciones automáticas solo funcionan en la versión instalada (.exe).'
        };
        broadcastEstado(devState);
        return { ok: true, data: devState };
      }

      try {
        silenciosoEnCurso = false;
        await autoUpdater.checkForUpdates();
        return { ok: true, data: estadoActual };
      } catch (err) {
        logger.warn('updater', 'Error en búsqueda manual de actualizaciones.', err);
        const errState: EstadoActualizacionDTO = {
          estado: 'error',
          versionActual: app.getVersion(),
          mensaje: 'No se pudo conectar con GitHub Releases. Verifica tu conexión a internet.'
        };
        broadcastEstado(errState);
        return { ok: true, data: errState };
      }
    }
  );

  ipcMain.handle(
    CANALES_IPC.ACTUALIZACION.DESCARGAR,
    async (): Promise<IpcResult<EstadoActualizacionDTO>> => {
      if (!app.isPackaged) {
        return {
          ok: false,
          error: {
            codigo: 'ESTADO_INVALIDO',
            mensaje: 'Solo disponible en la aplicación instalada (.exe).'
          }
        };
      }
      try {
        broadcastEstado({
          estado: 'descargando',
          versionActual: app.getVersion(),
          versionNueva: estadoActual.versionNueva,
          porcentaje: 0
        });
        await autoUpdater.downloadUpdate();
        return { ok: true, data: estadoActual };
      } catch (err) {
        logger.error('updater', 'Error al descargar actualización.', err);
        const errState: EstadoActualizacionDTO = {
          estado: 'error',
          versionActual: app.getVersion(),
          mensaje: 'No fue posible completar la descarga de la actualización.'
        };
        broadcastEstado(errState);
        return { ok: false, error: { codigo: 'ERROR_INTERNO', mensaje: errState.mensaje! } };
      }
    }
  );

  ipcMain.handle(
    CANALES_IPC.ACTUALIZACION.INSTALAR,
    async (): Promise<IpcResult<{ reiniciando: true }>> => {
      if (!app.isPackaged) {
        return {
          ok: false,
          error: {
            codigo: 'ESTADO_INVALIDO',
            mensaje: 'Solo disponible en la aplicación instalada (.exe).'
          }
        };
      }
      try {
        if (getActiveCompanyId()) {
          await crearBackupAutomaticoSiAplica(getDb());
        }
      } catch (err) {
        logger.warn('updater', 'No se pudo crear respaldo preventivo antes de actualizar.', err);
      } finally {
        closeDb();
      }
      setImmediate(() => {
        autoUpdater.quitAndInstall(false, true);
      });
      return { ok: true, data: { reiniciando: true } };
    }
  );

  // Verificación silenciosa automática 4 segundos después de abrir (solo en app instalada)
  if (app.isPackaged) {
    setTimeout(() => {
      silenciosoEnCurso = true;
      void autoUpdater.checkForUpdates().catch(() => {
        silenciosoEnCurso = false;
      });
    }, 4000);
  }
}
