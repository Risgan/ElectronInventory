import { CANALES_IPC } from '../../shared/constants/canales-ipc';
import { voidInputSchema } from '../../shared/schemas/common.schema';
import {
  actualizarBodegaSchema,
  actualizarCategoriaSchema,
  actualizarProductoSchema,
  actualizarTerceroSchema,
  actualizarUnidadSchema,
  buscarRapidoProductoSchema,
  cambiarEstadoBodegaSchema,
  cambiarEstadoCategoriaSchema,
  cambiarEstadoProductoSchema,
  cambiarEstadoTerceroSchema,
  cambiarEstadoUnidadSchema,
  crearBodegaSchema,
  crearCategoriaSchema,
  crearProductoSchema,
  crearTerceroSchema,
  crearUnidadSchema,
  eliminarBodegaSchema,
  eliminarCategoriaSchema,
  eliminarProductoSchema,
  eliminarTerceroSchema,
  eliminarUnidadSchema,
  listarBodegasSchema,
  listarCategoriasSchema,
  listarProductosSchema,
  listarTercerosSchema,
  listarUnidadesSchema,
  obtenerProductoSchema
} from '../../shared/schemas/maestros.schema';
import {
  actualizarBodega,
  cambiarEstadoBodega,
  crearBodega,
  eliminarBodega,
  listarBodegas
} from '../modules/maestros/bodegas.service';
import {
  actualizarCategoria,
  cambiarEstadoCategoria,
  crearCategoria,
  eliminarCategoria,
  listarCategorias
} from '../modules/maestros/categorias.service';
import {
  actualizarProducto,
  buscarRapidoProductos,
  cambiarEstadoProducto,
  crearProducto,
  eliminarProducto,
  listarProductos,
  obtenerProducto,
  seleccionarImagenProducto
} from '../modules/maestros/productos.service';
import {
  actualizarTercero,
  cambiarEstadoTercero,
  crearTercero,
  eliminarTercero,
  listarTerceros
} from '../modules/maestros/terceros.service';
import {
  actualizarUnidad,
  cambiarEstadoUnidad,
  crearUnidad,
  eliminarUnidad,
  listarUnidades
} from '../modules/maestros/unidades.service';
import { handleIpc, type IpcRegistrar } from './ipc-helper';

export const registerMaestrosIpc: IpcRegistrar = (getDb) => {
  // Categorías
  handleIpc(CANALES_IPC.MAESTROS.CATEGORIAS_LISTAR, listarCategoriasSchema, (input) =>
    listarCategorias(getDb(), input)
  );
  handleIpc(CANALES_IPC.MAESTROS.CATEGORIAS_CREAR, crearCategoriaSchema, (input) =>
    crearCategoria(getDb(), input)
  );
  handleIpc(CANALES_IPC.MAESTROS.CATEGORIAS_ACTUALIZAR, actualizarCategoriaSchema, (input) =>
    actualizarCategoria(getDb(), input)
  );
  handleIpc(CANALES_IPC.MAESTROS.CATEGORIAS_CAMBIAR_ESTADO, cambiarEstadoCategoriaSchema, (input) =>
    cambiarEstadoCategoria(getDb(), input)
  );
  handleIpc(CANALES_IPC.MAESTROS.CATEGORIAS_ELIMINAR, eliminarCategoriaSchema, (input) =>
    eliminarCategoria(getDb(), input.id)
  );

  // Unidades de medida
  handleIpc(CANALES_IPC.MAESTROS.UNIDADES_LISTAR, listarUnidadesSchema, (input) =>
    listarUnidades(getDb(), input)
  );
  handleIpc(CANALES_IPC.MAESTROS.UNIDADES_CREAR, crearUnidadSchema, (input) =>
    crearUnidad(getDb(), input)
  );
  handleIpc(CANALES_IPC.MAESTROS.UNIDADES_ACTUALIZAR, actualizarUnidadSchema, (input) =>
    actualizarUnidad(getDb(), input)
  );
  handleIpc(CANALES_IPC.MAESTROS.UNIDADES_CAMBIAR_ESTADO, cambiarEstadoUnidadSchema, (input) =>
    cambiarEstadoUnidad(getDb(), input)
  );
  handleIpc(CANALES_IPC.MAESTROS.UNIDADES_ELIMINAR, eliminarUnidadSchema, (input) =>
    eliminarUnidad(getDb(), input.id)
  );

  // Productos
  handleIpc(CANALES_IPC.MAESTROS.PRODUCTOS_LISTAR, listarProductosSchema, (input) =>
    listarProductos(getDb(), input)
  );
  handleIpc(CANALES_IPC.MAESTROS.PRODUCTOS_OBTENER, obtenerProductoSchema, (input) =>
    obtenerProducto(getDb(), input.id)
  );
  handleIpc(CANALES_IPC.MAESTROS.PRODUCTOS_BUSCAR_RAPIDO, buscarRapidoProductoSchema, (input) =>
    buscarRapidoProductos(getDb(), input)
  );
  handleIpc(CANALES_IPC.MAESTROS.PRODUCTOS_CREAR, crearProductoSchema, (input) =>
    crearProducto(getDb(), input)
  );
  handleIpc(CANALES_IPC.MAESTROS.PRODUCTOS_ACTUALIZAR, actualizarProductoSchema, (input) =>
    actualizarProducto(getDb(), input)
  );
  handleIpc(CANALES_IPC.MAESTROS.PRODUCTOS_CAMBIAR_ESTADO, cambiarEstadoProductoSchema, (input) =>
    cambiarEstadoProducto(getDb(), input)
  );
  handleIpc(CANALES_IPC.MAESTROS.PRODUCTOS_ELIMINAR, eliminarProductoSchema, (input) =>
    eliminarProducto(getDb(), input.id)
  );
  handleIpc(CANALES_IPC.MAESTROS.PRODUCTOS_SELECCIONAR_IMAGEN, voidInputSchema, () =>
    seleccionarImagenProducto()
  );

  // Terceros
  handleIpc(CANALES_IPC.MAESTROS.TERCEROS_LISTAR, listarTercerosSchema, (input) =>
    listarTerceros(getDb(), input)
  );
  handleIpc(CANALES_IPC.MAESTROS.TERCEROS_CREAR, crearTerceroSchema, (input) =>
    crearTercero(getDb(), input)
  );
  handleIpc(CANALES_IPC.MAESTROS.TERCEROS_ACTUALIZAR, actualizarTerceroSchema, (input) =>
    actualizarTercero(getDb(), input)
  );
  handleIpc(CANALES_IPC.MAESTROS.TERCEROS_CAMBIAR_ESTADO, cambiarEstadoTerceroSchema, (input) =>
    cambiarEstadoTercero(getDb(), input)
  );
  handleIpc(CANALES_IPC.MAESTROS.TERCEROS_ELIMINAR, eliminarTerceroSchema, (input) =>
    eliminarTercero(getDb(), input.id)
  );

  // Bodegas
  handleIpc(CANALES_IPC.MAESTROS.BODEGAS_LISTAR, listarBodegasSchema, (input) =>
    listarBodegas(getDb(), input)
  );
  handleIpc(CANALES_IPC.MAESTROS.BODEGAS_CREAR, crearBodegaSchema, (input) =>
    crearBodega(getDb(), input)
  );
  handleIpc(CANALES_IPC.MAESTROS.BODEGAS_ACTUALIZAR, actualizarBodegaSchema, (input) =>
    actualizarBodega(getDb(), input)
  );
  handleIpc(CANALES_IPC.MAESTROS.BODEGAS_CAMBIAR_ESTADO, cambiarEstadoBodegaSchema, (input) =>
    cambiarEstadoBodega(getDb(), input)
  );
  handleIpc(CANALES_IPC.MAESTROS.BODEGAS_ELIMINAR, eliminarBodegaSchema, (input) =>
    eliminarBodega(getDb(), input.id)
  );
};
