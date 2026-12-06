export const DEFAULTS_SISTEMA = {
  EMPRESA_NOMBRE: 'Mi Empresa',
  MONEDA_CODIGO: 'COP',
  MONEDA_SIMBOLO: '$',
  DECIMALES_CANTIDAD: 2,
  DECIMALES_MONEDA: 2,
  DECIMALES_COSTO_INTERNO: 4,
  PERMITIR_STOCK_NEGATIVO: false,
  PREFIJO_ENTRADA: 'ENT-',
  PREFIJO_SALIDA: 'SAL-',
  PREFIJO_AJUSTE: 'AJU-',
  PREFIJO_TRASLADO: 'TRA-',
  PREFIJO_ANULACION: 'ANU-',
  PREFIJO_TOMA_FISICA: 'TF-',
  BACKUP_AUTOMATICO_AL_CERRAR: true,
  DIAS_SIN_MOVIMIENTO_DEFAULT: 60 as 60 | 90,
  CONSECUTIVO_DIGITOS_MIN: 4,
  SCHEMA_VERSION_ACTUAL: 1
} as const;

export const TABLAS_ESPERADAS_MER = [
  'categorias',
  'unidades_medida',
  'productos',
  'bodegas',
  'stock_bodega',
  'terceros',
  'movimientos',
  'movimientos_detalle',
  'tomas_fisicas',
  'tomas_fisicas_detalle',
  'configuracion',
  'consecutivos'
] as const;
