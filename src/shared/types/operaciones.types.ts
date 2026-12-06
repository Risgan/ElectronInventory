import type {
  DireccionDetalle,
  EstadoMovimiento,
  SubtipoAjusteManual,
  SubtipoSalida,
  TipoMovimiento
} from '../constants/enums';

export interface RegistrarEntradaInput {
  idTercero: number;
  idBodegaDestino: number;
  fecha: string;
  numeroReferencia?: string | null;
  observacion?: string | null;
  items: Array<{
    idProducto: number;
    cantidad: string;
    costoUnitario: string;
  }>;
}

export interface RegistrarSalidaInput {
  subtipo: SubtipoSalida;
  idTercero?: number | null;
  idBodegaOrigen: number;
  fecha: string;
  numeroReferencia?: string | null;
  observacion?: string | null;
  items: Array<{
    idProducto: number;
    cantidad: string;
    precioUnitario?: string | null;
  }>;
}

export interface RegistrarAjusteInput {
  tipo: 'AJUSTE_ENTRADA' | 'AJUSTE_SALIDA';
  subtipo: SubtipoAjusteManual;
  idBodega: number;
  fecha: string;
  observacion: string;
  items: Array<{
    idProducto: number;
    cantidad: string;
    costoUnitario?: string | null;
  }>;
}

export interface RegistrarTrasladoInput {
  idBodegaOrigen: number;
  idBodegaDestino: number;
  fecha: string;
  observacion?: string | null;
  items: Array<{
    idProducto: number;
    cantidad: string;
  }>;
}

export interface AnularMovimientoInput {
  idMovimiento: number;
  observacion: string;
  fecha?: string;
}

export interface MovimientoRegistradoResult {
  id: number;
  consecutivo: string;
  tipo: TipoMovimiento;
  valorTotal: string;
}

export interface AnulacionRegistradaResult {
  idMovimientoOriginal: number;
  consecutivoOriginal: string;
  idMovimientoAnulacion: number;
  consecutivoAnulacion: string;
}

export interface ListarMovimientosFiltro {
  fechaDesde?: string | null;
  fechaHasta?: string | null;
  tipo?: TipoMovimiento | null;
  estado?: EstadoMovimiento | null;
  idTercero?: number | null;
  busqueda?: string;
}

export interface MovimientoResumenDTO {
  id: number;
  consecutivo: string;
  tipo: TipoMovimiento;
  subtipo: string | null;
  fecha: string;
  numeroReferencia: string | null;
  idTercero: number | null;
  terceroNombre: string | null;
  idBodegaOrigen: number | null;
  bodegaOrigenNombre: string | null;
  idBodegaDestino: number | null;
  bodegaDestinoNombre: string | null;
  observacion: string | null;
  estado: EstadoMovimiento;
  idMovimientoAnulado: number | null;
  consecutivoAnulado: string | null;
  totalItems: number;
  valorTotal: string;
  creadoEn: string;
}

export interface MovimientoLineaDTO {
  id: number;
  idProducto: number;
  productoSku: string;
  productoNombre: string;
  unidadAbreviatura: string;
  idBodega: number;
  bodegaNombre: string;
  direccion: DireccionDetalle;
  cantidad: string;
  costoUnitario: string;
  precioUnitario: string | null;
  valorTotal: string;
  saldoAnteriorBodega: string;
  saldoPosteriorBodega: string;
  saldoAnteriorGlobal: string;
  saldoPosteriorGlobal: string;
  costoPromedioMomento: string;
}

export interface MovimientoDetalleCompletoDTO extends MovimientoResumenDTO {
  idMovimientoAnulacion: number | null;
  consecutivoAnulacion: string | null;
  lineas: MovimientoLineaDTO[];
}
