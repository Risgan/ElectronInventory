export const TIPOS_TERCERO = ['PROVEEDOR', 'CLIENTE', 'AMBOS'] as const;
export type TipoTercero = (typeof TIPOS_TERCERO)[number];

export const TIPOS_MOVIMIENTO = [
  'ENTRADA',
  'SALIDA',
  'AJUSTE_ENTRADA',
  'AJUSTE_SALIDA',
  'TRASLADO',
  'ANULACION'
] as const;
export type TipoMovimiento = (typeof TIPOS_MOVIMIENTO)[number];

export const SUBTIPOS_SALIDA = ['VENTA', 'CONSUMO_INTERNO', 'MUESTRA'] as const;
export type SubtipoSalida = (typeof SUBTIPOS_SALIDA)[number];

export const SUBTIPOS_AJUSTE = [
  'MERMA',
  'DANO',
  'ROBO',
  'VENCIMIENTO',
  'SOBRANTE',
  'TOMA_FISICA'
] as const;
export type SubtipoAjuste = (typeof SUBTIPOS_AJUSTE)[number];

export const SUBTIPOS_AJUSTE_MANUAL = [
  'MERMA',
  'DANO',
  'ROBO',
  'VENCIMIENTO',
  'SOBRANTE'
] as const;
export type SubtipoAjusteManual = (typeof SUBTIPOS_AJUSTE_MANUAL)[number];

export const ESTADOS_MOVIMIENTO = ['ACTIVO', 'ANULADO'] as const;
export type EstadoMovimiento = (typeof ESTADOS_MOVIMIENTO)[number];

export const DIRECCIONES_DETALLE = ['ENTRADA', 'SALIDA'] as const;
export type DireccionDetalle = (typeof DIRECCIONES_DETALLE)[number];

export const ESTADOS_TOMA_FISICA = ['EN_PROGRESO', 'CONCILIADA', 'CANCELADA'] as const;
export type EstadoTomaFisica = (typeof ESTADOS_TOMA_FISICA)[number];

export const TIPOS_CONSECUTIVO = [
  'ENTRADA',
  'SALIDA',
  'AJUSTE',
  'TRASLADO',
  'ANULACION',
  'TOMA_FISICA'
] as const;
export type TipoConsecutivo = (typeof TIPOS_CONSECUTIVO)[number];

export const FORMATOS_EXPORTACION = ['PDF', 'XLSX', 'CSV'] as const;
export type FormatoExportacion = (typeof FORMATOS_EXPORTACION)[number];

export const AGRUPACIONES_HISTORICO = ['FECHA', 'CATEGORIA', 'PROVEEDOR'] as const;
export type AgrupacionHistorico = (typeof AGRUPACIONES_HISTORICO)[number];
