export const CANALES_IPC = {
  MAESTROS: {
    CATEGORIAS_LISTAR: 'maestros:categorias:listar',
    CATEGORIAS_CREAR: 'maestros:categorias:crear',
    CATEGORIAS_ACTUALIZAR: 'maestros:categorias:actualizar',
    CATEGORIAS_CAMBIAR_ESTADO: 'maestros:categorias:cambiarEstado',
    CATEGORIAS_ELIMINAR: 'maestros:categorias:eliminar',

    UNIDADES_LISTAR: 'maestros:unidades:listar',
    UNIDADES_CREAR: 'maestros:unidades:crear',
    UNIDADES_ACTUALIZAR: 'maestros:unidades:actualizar',
    UNIDADES_CAMBIAR_ESTADO: 'maestros:unidades:cambiarEstado',
    UNIDADES_ELIMINAR: 'maestros:unidades:eliminar',

    PRODUCTOS_LISTAR: 'maestros:productos:listar',
    PRODUCTOS_OBTENER: 'maestros:productos:obtener',
    PRODUCTOS_BUSCAR_RAPIDO: 'maestros:productos:buscarRapido',
    PRODUCTOS_CREAR: 'maestros:productos:crear',
    PRODUCTOS_ACTUALIZAR: 'maestros:productos:actualizar',
    PRODUCTOS_CAMBIAR_ESTADO: 'maestros:productos:cambiarEstado',
    PRODUCTOS_ELIMINAR: 'maestros:productos:eliminar',
    PRODUCTOS_SELECCIONAR_IMAGEN: 'maestros:productos:seleccionarImagen',

    TERCEROS_LISTAR: 'maestros:terceros:listar',
    TERCEROS_CREAR: 'maestros:terceros:crear',
    TERCEROS_ACTUALIZAR: 'maestros:terceros:actualizar',
    TERCEROS_CAMBIAR_ESTADO: 'maestros:terceros:cambiarEstado',
    TERCEROS_ELIMINAR: 'maestros:terceros:eliminar',

    BODEGAS_LISTAR: 'maestros:bodegas:listar',
    BODEGAS_CREAR: 'maestros:bodegas:crear',
    BODEGAS_ACTUALIZAR: 'maestros:bodegas:actualizar',
    BODEGAS_CAMBIAR_ESTADO: 'maestros:bodegas:cambiarEstado',
    BODEGAS_ELIMINAR: 'maestros:bodegas:eliminar'
  },

  OPERACIONES: {
    REGISTRAR_ENTRADA: 'operaciones:registrarEntrada',
    REGISTRAR_SALIDA: 'operaciones:registrarSalida',
    REGISTRAR_AJUSTE: 'operaciones:registrarAjuste',
    REGISTRAR_TRASLADO: 'operaciones:registrarTraslado',
    ANULAR: 'operaciones:anular',
    LISTAR: 'operaciones:listar',
    OBTENER_DETALLE: 'operaciones:obtenerDetalle',
    CONSULTAR_STOCK_BODEGA: 'operaciones:consultarStockBodega'
  },

  KARDEX: {
    CONSULTAR: 'kardex:consultar'
  },

  TOMA_FISICA: {
    LISTAR: 'toma-fisica:listar',
    OBTENER: 'toma-fisica:obtener',
    CREAR: 'toma-fisica:crear',
    ACTUALIZAR_CONTEO: 'toma-fisica:actualizarConteo',
    ACTUALIZAR_OCULTAR_TEORICO: 'toma-fisica:actualizarOcultarTeorico',
    CONCILIAR: 'toma-fisica:conciliar',
    CANCELAR: 'toma-fisica:cancelar'
  },

  DASHBOARD: {
    OBTENER_RESUMEN: 'dashboard:obtenerResumen'
  },

  REPORTES: {
    INVENTARIO_VALORIZADO: 'reportes:inventarioValorizado',
    REABASTECIMIENTO: 'reportes:reabastecimiento',
    HISTORICO_MOVIMIENTOS: 'reportes:historicoMovimientos'
  },

  EXPORTACION: {
    COMPROBANTE_MOVIMIENTO: 'exportacion:comprobanteMovimiento',
    KARDEX: 'exportacion:kardex',
    PLANILLA_TOMA_FISICA: 'exportacion:planillaTomaFisica',
    INVENTARIO_VALORIZADO: 'exportacion:inventarioValorizado',
    REABASTECIMIENTO: 'exportacion:reabastecimiento',
    HISTORICO_MOVIMIENTOS: 'exportacion:historicoMovimientos'
  },

  CONFIGURACION: {
    OBTENER: 'configuracion:obtener',
    ACTUALIZAR_PERFIL: 'configuracion:actualizarPerfil',
    ACTUALIZAR_PARAMETROS: 'configuracion:actualizarParametros',
    SELECCIONAR_LOGO: 'configuracion:seleccionarLogo',
    SELECCIONAR_CARPETA_BACKUPS: 'configuracion:seleccionarCarpetaBackups',
    CREAR_BACKUP: 'configuracion:crearBackup',
    VALIDAR_BACKUP: 'configuracion:validarBackup',
    RESTAURAR_BACKUP: 'configuracion:restaurarBackup'
  },

  EMPRESAS: {
    LISTAR: 'empresas:listar',
    CREAR: 'empresas:crear',
    ACTUALIZAR: 'empresas:actualizar',
    SELECCIONAR: 'empresas:seleccionar',
    CAMBIAR_ESTADO: 'empresas:cambiarEstado'
  },

  IMPORTACION: {
    DESCARGAR_PLANTILLA: 'importacion:descargarPlantilla',
    EXPORTAR_DATOS: 'importacion:exportarDatos',
    IMPORTAR_EXCEL: 'importacion:importarExcel'
  },

  ACTUALIZACION: {
    OBTENER_ESTADO: 'actualizacion:obtenerEstado',
    BUSCAR: 'actualizacion:buscar',
    DESCARGAR: 'actualizacion:descargar',
    INSTALAR: 'actualizacion:instalar',
    EVENTO_ESTADO: 'actualizacion:eventoEstado'
  }
} as const;
