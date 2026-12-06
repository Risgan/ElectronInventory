import { CANALES_IPC } from '../../shared/constants/canales-ipc';
import {
  exportarComprobanteSchema,
  exportarHistoricoMovimientosSchema,
  exportarInventarioValorizadoSchema,
  exportarKardexSchema,
  exportarPlanillaTomaFisicaSchema,
  exportarReabastecimientoSchema
} from '../../shared/schemas/exportacion.schema';
import {
  exportarComprobanteMovimiento,
  exportarHistoricoMovimientos,
  exportarInventarioValorizado,
  exportarKardex,
  exportarPlanillaTomaFisica,
  exportarReabastecimiento
} from '../modules/exportacion/exportacion.service';
import { handleIpc, type IpcRegistrar } from './ipc-helper';

export const registerExportacionIpc: IpcRegistrar = (getDb) => {
  handleIpc(
    CANALES_IPC.EXPORTACION.COMPROBANTE_MOVIMIENTO,
    exportarComprobanteSchema,
    (input) => exportarComprobanteMovimiento(getDb(), input)
  );

  handleIpc(CANALES_IPC.EXPORTACION.KARDEX, exportarKardexSchema, (input) =>
    exportarKardex(getDb(), input)
  );

  handleIpc(
    CANALES_IPC.EXPORTACION.PLANILLA_TOMA_FISICA,
    exportarPlanillaTomaFisicaSchema,
    (input) => exportarPlanillaTomaFisica(getDb(), input)
  );

  handleIpc(
    CANALES_IPC.EXPORTACION.INVENTARIO_VALORIZADO,
    exportarInventarioValorizadoSchema,
    (input) =>
      exportarInventarioValorizado(getDb(), {
        formato: input.formato,
        filtro: input.filtro ?? {}
      })
  );

  handleIpc(
    CANALES_IPC.EXPORTACION.REABASTECIMIENTO,
    exportarReabastecimientoSchema,
    (input) =>
      exportarReabastecimiento(getDb(), {
        formato: input.formato,
        filtro: input.filtro ?? {}
      })
  );

  handleIpc(
    CANALES_IPC.EXPORTACION.HISTORICO_MOVIMIENTOS,
    exportarHistoricoMovimientosSchema,
    (input) => exportarHistoricoMovimientos(getDb(), input)
  );
};
