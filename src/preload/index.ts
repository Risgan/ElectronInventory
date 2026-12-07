import { contextBridge, ipcRenderer } from 'electron';
import { CANALES_IPC } from '../shared/constants/canales-ipc';
import type { ElectronAPI } from '../shared/types/ipc.types';

const api: ElectronAPI = {
  maestros: {
    categorias: {
      listar: (input) => ipcRenderer.invoke(CANALES_IPC.MAESTROS.CATEGORIAS_LISTAR, input),
      crear: (input) => ipcRenderer.invoke(CANALES_IPC.MAESTROS.CATEGORIAS_CREAR, input),
      actualizar: (input) => ipcRenderer.invoke(CANALES_IPC.MAESTROS.CATEGORIAS_ACTUALIZAR, input),
      cambiarEstado: (input) => ipcRenderer.invoke(CANALES_IPC.MAESTROS.CATEGORIAS_CAMBIAR_ESTADO, input),
      eliminar: (input) => ipcRenderer.invoke(CANALES_IPC.MAESTROS.CATEGORIAS_ELIMINAR, input)
    },
    unidades: {
      listar: (input) => ipcRenderer.invoke(CANALES_IPC.MAESTROS.UNIDADES_LISTAR, input),
      crear: (input) => ipcRenderer.invoke(CANALES_IPC.MAESTROS.UNIDADES_CREAR, input),
      actualizar: (input) => ipcRenderer.invoke(CANALES_IPC.MAESTROS.UNIDADES_ACTUALIZAR, input),
      cambiarEstado: (input) => ipcRenderer.invoke(CANALES_IPC.MAESTROS.UNIDADES_CAMBIAR_ESTADO, input),
      eliminar: (input) => ipcRenderer.invoke(CANALES_IPC.MAESTROS.UNIDADES_ELIMINAR, input)
    },
    productos: {
      listar: (input) => ipcRenderer.invoke(CANALES_IPC.MAESTROS.PRODUCTOS_LISTAR, input),
      obtener: (input) => ipcRenderer.invoke(CANALES_IPC.MAESTROS.PRODUCTOS_OBTENER, input),
      buscarRapido: (input) => ipcRenderer.invoke(CANALES_IPC.MAESTROS.PRODUCTOS_BUSCAR_RAPIDO, input),
      crear: (input) => ipcRenderer.invoke(CANALES_IPC.MAESTROS.PRODUCTOS_CREAR, input),
      actualizar: (input) => ipcRenderer.invoke(CANALES_IPC.MAESTROS.PRODUCTOS_ACTUALIZAR, input),
      cambiarEstado: (input) => ipcRenderer.invoke(CANALES_IPC.MAESTROS.PRODUCTOS_CAMBIAR_ESTADO, input),
      eliminar: (input) => ipcRenderer.invoke(CANALES_IPC.MAESTROS.PRODUCTOS_ELIMINAR, input),
      seleccionarImagen: () => ipcRenderer.invoke(CANALES_IPC.MAESTROS.PRODUCTOS_SELECCIONAR_IMAGEN)
    },
    terceros: {
      listar: (input) => ipcRenderer.invoke(CANALES_IPC.MAESTROS.TERCEROS_LISTAR, input),
      crear: (input) => ipcRenderer.invoke(CANALES_IPC.MAESTROS.TERCEROS_CREAR, input),
      actualizar: (input) => ipcRenderer.invoke(CANALES_IPC.MAESTROS.TERCEROS_ACTUALIZAR, input),
      cambiarEstado: (input) => ipcRenderer.invoke(CANALES_IPC.MAESTROS.TERCEROS_CAMBIAR_ESTADO, input),
      eliminar: (input) => ipcRenderer.invoke(CANALES_IPC.MAESTROS.TERCEROS_ELIMINAR, input)
    },
    bodegas: {
      listar: (input) => ipcRenderer.invoke(CANALES_IPC.MAESTROS.BODEGAS_LISTAR, input),
      crear: (input) => ipcRenderer.invoke(CANALES_IPC.MAESTROS.BODEGAS_CREAR, input),
      actualizar: (input) => ipcRenderer.invoke(CANALES_IPC.MAESTROS.BODEGAS_ACTUALIZAR, input),
      cambiarEstado: (input) => ipcRenderer.invoke(CANALES_IPC.MAESTROS.BODEGAS_CAMBIAR_ESTADO, input),
      eliminar: (input) => ipcRenderer.invoke(CANALES_IPC.MAESTROS.BODEGAS_ELIMINAR, input)
    }
  },

  operaciones: {
    registrarEntrada: (input) => ipcRenderer.invoke(CANALES_IPC.OPERACIONES.REGISTRAR_ENTRADA, input),
    registrarSalida: (input) => ipcRenderer.invoke(CANALES_IPC.OPERACIONES.REGISTRAR_SALIDA, input),
    registrarAjuste: (input) => ipcRenderer.invoke(CANALES_IPC.OPERACIONES.REGISTRAR_AJUSTE, input),
    registrarTraslado: (input) => ipcRenderer.invoke(CANALES_IPC.OPERACIONES.REGISTRAR_TRASLADO, input),
    anular: (input) => ipcRenderer.invoke(CANALES_IPC.OPERACIONES.ANULAR, input),
    listar: (input) => ipcRenderer.invoke(CANALES_IPC.OPERACIONES.LISTAR, input),
    obtenerDetalle: (input) => ipcRenderer.invoke(CANALES_IPC.OPERACIONES.OBTENER_DETALLE, input),
    consultarStockBodega: (input) =>
      ipcRenderer.invoke(CANALES_IPC.OPERACIONES.CONSULTAR_STOCK_BODEGA, input)
  },

  kardex: {
    consultar: (input) => ipcRenderer.invoke(CANALES_IPC.KARDEX.CONSULTAR, input)
  },

  tomaFisica: {
    listar: (input) => ipcRenderer.invoke(CANALES_IPC.TOMA_FISICA.LISTAR, input),
    obtener: (input) => ipcRenderer.invoke(CANALES_IPC.TOMA_FISICA.OBTENER, input),
    crear: (input) => ipcRenderer.invoke(CANALES_IPC.TOMA_FISICA.CREAR, input),
    actualizarConteo: (input) => ipcRenderer.invoke(CANALES_IPC.TOMA_FISICA.ACTUALIZAR_CONTEO, input),
    actualizarOcultarTeorico: (input) =>
      ipcRenderer.invoke(CANALES_IPC.TOMA_FISICA.ACTUALIZAR_OCULTAR_TEORICO, input),
    conciliar: (input) => ipcRenderer.invoke(CANALES_IPC.TOMA_FISICA.CONCILIAR, input),
    cancelar: (input) => ipcRenderer.invoke(CANALES_IPC.TOMA_FISICA.CANCELAR, input)
  },

  dashboard: {
    obtenerResumen: (input) => ipcRenderer.invoke(CANALES_IPC.DASHBOARD.OBTENER_RESUMEN, input)
  },

  reportes: {
    inventarioValorizado: (input) =>
      ipcRenderer.invoke(CANALES_IPC.REPORTES.INVENTARIO_VALORIZADO, input),
    reabastecimiento: (input) => ipcRenderer.invoke(CANALES_IPC.REPORTES.REABASTECIMIENTO, input),
    historicoMovimientos: (input) =>
      ipcRenderer.invoke(CANALES_IPC.REPORTES.HISTORICO_MOVIMIENTOS, input)
  },

  exportacion: {
    comprobanteMovimiento: (input) =>
      ipcRenderer.invoke(CANALES_IPC.EXPORTACION.COMPROBANTE_MOVIMIENTO, input),
    kardex: (input) => ipcRenderer.invoke(CANALES_IPC.EXPORTACION.KARDEX, input),
    planillaTomaFisica: (input) =>
      ipcRenderer.invoke(CANALES_IPC.EXPORTACION.PLANILLA_TOMA_FISICA, input),
    inventarioValorizado: (input) =>
      ipcRenderer.invoke(CANALES_IPC.EXPORTACION.INVENTARIO_VALORIZADO, input),
    reabastecimiento: (input) =>
      ipcRenderer.invoke(CANALES_IPC.EXPORTACION.REABASTECIMIENTO, input),
    historicoMovimientos: (input) =>
      ipcRenderer.invoke(CANALES_IPC.EXPORTACION.HISTORICO_MOVIMIENTOS, input)
  },

  configuracion: {
    obtener: () => ipcRenderer.invoke(CANALES_IPC.CONFIGURACION.OBTENER),
    actualizarPerfil: (input) =>
      ipcRenderer.invoke(CANALES_IPC.CONFIGURACION.ACTUALIZAR_PERFIL, input),
    actualizarParametros: (input) =>
      ipcRenderer.invoke(CANALES_IPC.CONFIGURACION.ACTUALIZAR_PARAMETROS, input),
    seleccionarLogo: () => ipcRenderer.invoke(CANALES_IPC.CONFIGURACION.SELECCIONAR_LOGO),
    seleccionarCarpetaBackups: () =>
      ipcRenderer.invoke(CANALES_IPC.CONFIGURACION.SELECCIONAR_CARPETA_BACKUPS),
    crearBackup: () => ipcRenderer.invoke(CANALES_IPC.CONFIGURACION.CREAR_BACKUP),
    validarBackup: () => ipcRenderer.invoke(CANALES_IPC.CONFIGURACION.VALIDAR_BACKUP),
    restaurarBackup: (input) =>
      ipcRenderer.invoke(CANALES_IPC.CONFIGURACION.RESTAURAR_BACKUP, input)
  },

  empresas: {
    listar: () => ipcRenderer.invoke(CANALES_IPC.EMPRESAS.LISTAR),
    crear: (input) => ipcRenderer.invoke(CANALES_IPC.EMPRESAS.CREAR, input),
    actualizar: (input) => ipcRenderer.invoke(CANALES_IPC.EMPRESAS.ACTUALIZAR, input),
    seleccionar: (input) => ipcRenderer.invoke(CANALES_IPC.EMPRESAS.SELECCIONAR, input),
    cambiarEstado: (input) => ipcRenderer.invoke(CANALES_IPC.EMPRESAS.CAMBIAR_ESTADO, input)
  },

  importacion: {
    descargarPlantilla: (input) =>
      ipcRenderer.invoke(CANALES_IPC.IMPORTACION.DESCARGAR_PLANTILLA, input),
    exportarDatos: (input) =>
      ipcRenderer.invoke(CANALES_IPC.IMPORTACION.EXPORTAR_DATOS, input),
    importarExcel: (input) =>
      ipcRenderer.invoke(CANALES_IPC.IMPORTACION.IMPORTAR_EXCEL, input)
  },

  actualizacion: {
    obtenerEstado: () => ipcRenderer.invoke(CANALES_IPC.ACTUALIZACION.OBTENER_ESTADO),
    buscar: () => ipcRenderer.invoke(CANALES_IPC.ACTUALIZACION.BUSCAR),
    descargar: () => ipcRenderer.invoke(CANALES_IPC.ACTUALIZACION.DESCARGAR),
    instalar: () => ipcRenderer.invoke(CANALES_IPC.ACTUALIZACION.INSTALAR),
    onEstadoCambio: (listener) => {
      const wrapped = (
        _event: Electron.IpcRendererEvent,
        payload: Parameters<typeof listener>[0]
      ) => listener(payload);
      ipcRenderer.on(CANALES_IPC.ACTUALIZACION.EVENTO_ESTADO, wrapped);
      return () => {
        ipcRenderer.removeListener(CANALES_IPC.ACTUALIZACION.EVENTO_ESTADO, wrapped);
      };
    }
  }
};

contextBridge.exposeInMainWorld('api', api);
