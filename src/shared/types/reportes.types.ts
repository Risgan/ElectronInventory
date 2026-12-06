import type { AgrupacionHistorico } from '../constants/enums';

export interface ReporteInventarioValorizadoFiltroDTO {
  idBodega?: number | null;
  idCategoria?: number | null;
}

export interface ReporteInventarioValorizadoFilaDTO {
  idProducto: number;
  sku: string;
  nombre: string;
  categoriaNombre: string;
  unidadAbreviatura: string;
  stockActual: string;
  costoPromedio: string;
  costoTotal: string;
  precioVenta: string;
  valorVenta: string;
  utilidadProyectada: string;
}

export interface ReporteInventarioValorizadoDTO {
  bodegaNombre: string;
  categoriaNombre: string;
  filas: ReporteInventarioValorizadoFilaDTO[];
  totales: {
    totalProductos: number;
    totalUnidades: string;
    totalCosto: string;
    totalValorVenta: string;
    totalUtilidadProyectada: string;
  };
}

export interface ReporteReabastecimientoFiltroDTO {
  idBodega?: number | null;
  idCategoria?: number | null;
}

export interface ReporteReabastecimientoFilaDTO {
  idProducto: number;
  sku: string;
  nombre: string;
  categoriaNombre: string;
  unidadAbreviatura: string;
  stockActual: string;
  stockMin: string;
  stockMax: string;
  cantidadSugerida: string;
  costoPromedio: string;
  costoEstimadoPedido: string;
}

export interface ReporteReabastecimientoDTO {
  bodegaNombre: string;
  categoriaNombre: string;
  filas: ReporteReabastecimientoFilaDTO[];
  totales: {
    totalProductos: number;
    totalUnidadesSugeridas: string;
    totalCostoEstimado: string;
  };
}

export interface ReporteHistoricoFiltroDTO {
  fechaDesde: string;
  fechaHasta: string;
  agruparPor: AgrupacionHistorico;
}

export interface ReporteHistoricoFilaDTO {
  claveGrupo: string;
  etiquetaGrupo: string;
  entradasCantidad: string;
  entradasValor: string;
  salidasCantidad: string;
  salidasValor: string;
  balanceCantidad: string;
  balanceValor: string;
}

export interface ReporteHistoricoMovimientosDTO {
  fechaDesde: string;
  fechaHasta: string;
  agruparPor: AgrupacionHistorico;
  filas: ReporteHistoricoFilaDTO[];
  totales: {
    entradasCantidad: string;
    entradasValor: string;
    salidasCantidad: string;
    salidasValor: string;
    balanceCantidad: string;
    balanceValor: string;
  };
}
