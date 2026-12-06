import { CANALES_IPC } from '../../shared/constants/canales-ipc';
import {
  actualizarConteoTomaSchema,
  actualizarOcultarTeoricoSchema,
  cancelarTomaFisicaSchema,
  conciliarTomaFisicaSchema,
  crearTomaFisicaSchema,
  listarTomasFisicasSchema,
  obtenerTomaFisicaSchema
} from '../../shared/schemas/toma-fisica.schema';
import {
  actualizarConteoToma,
  actualizarOcultarTeorico,
  cancelarTomaFisica,
  conciliarTomaFisica,
  crearTomaFisica,
  listarTomasFisicas,
  obtenerTomaFisica
} from '../modules/toma-fisica/toma-fisica.service';
import { handleIpc, type IpcRegistrar } from './ipc-helper';

export const registerTomaFisicaIpc: IpcRegistrar = (getDb) => {
  handleIpc(CANALES_IPC.TOMA_FISICA.LISTAR, listarTomasFisicasSchema, (input) =>
    listarTomasFisicas(getDb(), input)
  );

  handleIpc(CANALES_IPC.TOMA_FISICA.OBTENER, obtenerTomaFisicaSchema, (input) =>
    obtenerTomaFisica(getDb(), input.id)
  );

  handleIpc(CANALES_IPC.TOMA_FISICA.CREAR, crearTomaFisicaSchema, (input) =>
    crearTomaFisica(getDb(), input)
  );

  handleIpc(CANALES_IPC.TOMA_FISICA.ACTUALIZAR_CONTEO, actualizarConteoTomaSchema, (input) =>
    actualizarConteoToma(getDb(), input)
  );

  handleIpc(
    CANALES_IPC.TOMA_FISICA.ACTUALIZAR_OCULTAR_TEORICO,
    actualizarOcultarTeoricoSchema,
    (input) => actualizarOcultarTeorico(getDb(), input)
  );

  handleIpc(CANALES_IPC.TOMA_FISICA.CONCILIAR, conciliarTomaFisicaSchema, (input) =>
    conciliarTomaFisica(getDb(), input)
  );

  handleIpc(CANALES_IPC.TOMA_FISICA.CANCELAR, cancelarTomaFisicaSchema, (input) =>
    cancelarTomaFisica(getDb(), input)
  );
};
