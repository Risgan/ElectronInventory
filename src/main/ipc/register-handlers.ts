import type { AppDatabase } from '../db/connection';
import { registerConfiguracionIpc } from './configuracion.ipc';
import { registerDashboardIpc } from './dashboard.ipc';
import { registerEmpresasIpc } from './empresas.ipc';
import { registerExportacionIpc } from './exportacion.ipc';
import { registerImportacionIpc } from './importacion.ipc';
import { registerKardexIpc } from './kardex.ipc';
import { registerMaestrosIpc } from './maestros.ipc';
import { registerOperacionesIpc } from './operaciones.ipc';
import { registerReportesIpc } from './reportes.ipc';
import { registerTomaFisicaIpc } from './toma-fisica.ipc';

export function registerAllIpcHandlers(getDb: () => AppDatabase): void {
  registerMaestrosIpc(getDb);
  registerConfiguracionIpc(getDb);
  registerOperacionesIpc(getDb);
  registerKardexIpc(getDb);
  registerTomaFisicaIpc(getDb);
  registerDashboardIpc(getDb);
  registerEmpresasIpc(getDb);
  registerReportesIpc(getDb);
  registerExportacionIpc(getDb);
  registerImportacionIpc(getDb);
}
