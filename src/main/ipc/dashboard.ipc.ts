import { CANALES_IPC } from '../../shared/constants/canales-ipc';
import { obtenerResumenDashboardSchema } from '../../shared/schemas/dashboard.schema';
import { obtenerResumenDashboard } from '../modules/dashboard/dashboard.service';
import { handleIpc, type IpcRegistrar } from './ipc-helper';

export const registerDashboardIpc: IpcRegistrar = (getDb) => {
  handleIpc(
    CANALES_IPC.DASHBOARD.OBTENER_RESUMEN,
    obtenerResumenDashboardSchema,
    (input) => obtenerResumenDashboard(getDb(), input)
  );
};
