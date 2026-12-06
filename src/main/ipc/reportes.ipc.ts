import { CANALES_IPC } from '../../shared/constants/canales-ipc';
import {
  reporteHistoricoFiltroSchema,
  reporteInventarioValorizadoFiltroSchema,
  reporteReabastecimientoFiltroSchema
} from '../../shared/schemas/reportes.schema';
import {
  generarReporteHistoricoMovimientos,
  generarReporteInventarioValorizado,
  generarReporteReabastecimiento
} from '../modules/reportes/reportes.service';
import { handleIpc, type IpcRegistrar } from './ipc-helper';

export const registerReportesIpc: IpcRegistrar = (getDb) => {
  handleIpc(
    CANALES_IPC.REPORTES.INVENTARIO_VALORIZADO,
    reporteInventarioValorizadoFiltroSchema,
    (input) => generarReporteInventarioValorizado(getDb(), input)
  );

  handleIpc(
    CANALES_IPC.REPORTES.REABASTECIMIENTO,
    reporteReabastecimientoFiltroSchema,
    (input) => generarReporteReabastecimiento(getDb(), input)
  );

  handleIpc(
    CANALES_IPC.REPORTES.HISTORICO_MOVIMIENTOS,
    reporteHistoricoFiltroSchema,
    (input) => generarReporteHistoricoMovimientos(getDb(), input)
  );
};
