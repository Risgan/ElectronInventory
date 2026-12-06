import type { EstadoMovimiento, TipoMovimiento } from '../constants/enums';

export interface KardexFiltroDTO {
  idProducto?: number | null;
  idBodega?: number | null;
  fechaDesde?: string | null;
  fechaHasta?: string | null;
}

export interface KardexFilaDTO {
  idDetalle: number;
  idMovimiento: number;
  idProducto: number;
  productoSku: string;
  productoNombre: string;
  unidadAbreviatura: string;
  permiteDecimales: boolean;
  fecha: string;
  tipo: TipoMovimiento;
  subtipo: string | null;
  consecutivo: string;
  estadoMovimiento: EstadoMovimiento;
  detalleTercero: string;
  esTrasladoInternoConsolidado: boolean;
  entradaCantidad: string | null;
  entradaCostoUnitario: string | null;
  entradaValorTotal: string | null;
  salidaCantidad: string | null;
  salidaCostoUnitario: string | null;
  salidaValorTotal: string | null;
  saldoCantidad: string;
  saldoCostoPromedio: string;
  saldoValorTotal: string;
}

export interface KardexProductoResumenDTO {
  id: number;
  sku: string;
  nombre: string;
  categoriaNombre: string;
  unidadAbreviatura: string;
  permiteDecimales: boolean;
  stockActualVista: string;
  costoPromedioVigente: string;
  valorizacionActual: string;
}

export interface KardexConsultaDTO {
  producto: KardexProductoResumenDTO | null;
  bodegaNombre: string;
  filas: KardexFilaDTO[];
}
