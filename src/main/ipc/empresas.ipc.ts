import { z } from 'zod';
import { CANALES_IPC } from '../../shared/constants/canales-ipc';
import {
  actualizarEmpresaSchema,
  cambiarEstadoEmpresaSchema,
  crearEmpresaSchema,
  seleccionarEmpresaSchema
} from '../../shared/schemas/empresas.schema';
import {
  actualizarEmpresa,
  cambiarEstadoEmpresa,
  crearEmpresa,
  listarEmpresas,
  seleccionarEmpresa
} from '../modules/empresas/empresas.service';
import { handleIpc, type IpcRegistrar } from './ipc-helper';

const emptySchema = z.undefined().optional();

export const registerEmpresasIpc: IpcRegistrar = (_getDb) => {
  handleIpc(CANALES_IPC.EMPRESAS.LISTAR, emptySchema, () => listarEmpresas());
  handleIpc(CANALES_IPC.EMPRESAS.CREAR, crearEmpresaSchema, (input) => crearEmpresa(input));
  handleIpc(CANALES_IPC.EMPRESAS.ACTUALIZAR, actualizarEmpresaSchema, (input) =>
    actualizarEmpresa(input)
  );
  handleIpc(CANALES_IPC.EMPRESAS.SELECCIONAR, seleccionarEmpresaSchema, (input) =>
    seleccionarEmpresa(input)
  );
  handleIpc(CANALES_IPC.EMPRESAS.CAMBIAR_ESTADO, cambiarEstadoEmpresaSchema, (input) =>
    cambiarEstadoEmpresa(input)
  );
};
