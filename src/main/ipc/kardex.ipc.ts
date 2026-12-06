import { CANALES_IPC } from '../../shared/constants/canales-ipc';
import { kardexFiltroSchema } from '../../shared/schemas/kardex.schema';
import { consultarKardex } from '../modules/kardex/kardex.service';
import { handleIpc, type IpcRegistrar } from './ipc-helper';

export const registerKardexIpc: IpcRegistrar = (getDb) => {
  handleIpc(CANALES_IPC.KARDEX.CONSULTAR, kardexFiltroSchema, (input) =>
    consultarKardex(getDb(), input)
  );
};
