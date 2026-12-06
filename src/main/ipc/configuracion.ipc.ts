import { CANALES_IPC } from '../../shared/constants/canales-ipc';
import { voidInputSchema } from '../../shared/schemas/common.schema';
import {
  actualizarParametrosSchema,
  actualizarPerfilEmpresaSchema,
  restaurarBackupSchema
} from '../../shared/schemas/configuracion.schema';
import {
  crearBackup,
  restaurarBackup,
  seleccionarYValidarBackup
} from '../modules/configuracion/backup-restore.service';
import {
  actualizarParametros,
  actualizarPerfilEmpresa,
  obtenerConfiguracion,
  seleccionarCarpetaBackups,
  seleccionarLogoEmpresa
} from '../modules/configuracion/configuracion.service';
import { handleIpc, type IpcRegistrar } from './ipc-helper';

export const registerConfiguracionIpc: IpcRegistrar = (getDb) => {
  handleIpc(CANALES_IPC.CONFIGURACION.OBTENER, voidInputSchema, () =>
    obtenerConfiguracion(getDb())
  );
  handleIpc(
    CANALES_IPC.CONFIGURACION.ACTUALIZAR_PERFIL,
    actualizarPerfilEmpresaSchema,
    (input) => actualizarPerfilEmpresa(getDb(), input)
  );
  handleIpc(
    CANALES_IPC.CONFIGURACION.ACTUALIZAR_PARAMETROS,
    actualizarParametrosSchema,
    (input) => actualizarParametros(getDb(), input)
  );
  handleIpc(CANALES_IPC.CONFIGURACION.SELECCIONAR_LOGO, voidInputSchema, () =>
    seleccionarLogoEmpresa()
  );
  handleIpc(CANALES_IPC.CONFIGURACION.SELECCIONAR_CARPETA_BACKUPS, voidInputSchema, () =>
    seleccionarCarpetaBackups()
  );
  handleIpc(CANALES_IPC.CONFIGURACION.CREAR_BACKUP, voidInputSchema, () =>
    crearBackup(getDb())
  );
  handleIpc(CANALES_IPC.CONFIGURACION.VALIDAR_BACKUP, voidInputSchema, () =>
    seleccionarYValidarBackup()
  );
  handleIpc(CANALES_IPC.CONFIGURACION.RESTAURAR_BACKUP, restaurarBackupSchema, (input) =>
    restaurarBackup(getDb, input)
  );
};
