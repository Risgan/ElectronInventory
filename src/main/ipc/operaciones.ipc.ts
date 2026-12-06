import { CANALES_IPC } from '../../shared/constants/canales-ipc';
import {
  anularMovimientoSchema,
  consultarStockBodegaSchema,
  listarMovimientosSchema,
  obtenerDetalleMovimientoSchema,
  registrarAjusteSchema,
  registrarEntradaSchema,
  registrarSalidaSchema,
  registrarTrasladoSchema
} from '../../shared/schemas/operaciones.schema';
import {
  anularMovimiento,
  consultarStockBodega,
  listarMovimientos,
  obtenerDetalleMovimiento,
  registrarAjuste,
  registrarEntrada,
  registrarSalida,
  registrarTraslado
} from '../modules/operaciones/operaciones.service';
import { handleIpc, type IpcRegistrar } from './ipc-helper';

export const registerOperacionesIpc: IpcRegistrar = (getDb) => {
  handleIpc(CANALES_IPC.OPERACIONES.REGISTRAR_ENTRADA, registrarEntradaSchema, (input) =>
    registrarEntrada(getDb(), input)
  );

  handleIpc(CANALES_IPC.OPERACIONES.REGISTRAR_SALIDA, registrarSalidaSchema, (input) =>
    registrarSalida(getDb(), input)
  );

  handleIpc(CANALES_IPC.OPERACIONES.REGISTRAR_AJUSTE, registrarAjusteSchema, (input) =>
    registrarAjuste(getDb(), input)
  );

  handleIpc(CANALES_IPC.OPERACIONES.REGISTRAR_TRASLADO, registrarTrasladoSchema, (input) =>
    registrarTraslado(getDb(), input)
  );

  handleIpc(CANALES_IPC.OPERACIONES.ANULAR, anularMovimientoSchema, (input) =>
    anularMovimiento(getDb(), input)
  );

  handleIpc(CANALES_IPC.OPERACIONES.LISTAR, listarMovimientosSchema, (input) =>
    listarMovimientos(getDb(), input)
  );

  handleIpc(
    CANALES_IPC.OPERACIONES.OBTENER_DETALLE,
    obtenerDetalleMovimientoSchema,
    (input) => obtenerDetalleMovimiento(getDb(), input.id)
  );

  handleIpc(
    CANALES_IPC.OPERACIONES.CONSULTAR_STOCK_BODEGA,
    consultarStockBodegaSchema,
    (input) => consultarStockBodega(getDb(), input.idBodega, input.idsProductos)
  );
};
