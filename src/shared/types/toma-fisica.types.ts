import type { EstadoTomaFisica } from '../constants/enums';

export interface CrearTomaFisicaInput {
  idBodega: number;
  idCategoria?: number | null;
  ocultarStockTeorico?: boolean;
  observacion?: string | null;
}

export interface ActualizarConteoTomaInput {
  idTomaFisica: number;
  items: Array<{
    idDetalle: number;
    stockFisico: string | null;
    aprobado?: boolean;
  }>;
}

export interface TomaFisicaResumenDTO {
  id: number;
  consecutivo: string;
  idBodega: number;
  bodegaNombre: string;
  idCategoria: number | null;
  categoriaNombre: string | null;
  fechaInicio: string;
  fechaCierre: string | null;
  estado: EstadoTomaFisica;
  ocultarStockTeorico: boolean;
  observacion: string | null;
  idMovimientoAjusteEntrada: number | null;
  idMovimientoAjusteSalida: number | null;
  totalProductos: number;
  totalContados: number;
  totalDiferencias: number;
}

export interface TomaFisicaItemDTO {
  id: number;
  idTomaFisica: number;
  idProducto: number;
  productoSku: string;
  productoCodigoBarras: string | null;
  productoNombre: string;
  categoriaNombre: string;
  unidadAbreviatura: string;
  permiteDecimales: boolean;
  stockTeorico: string;
  stockFisico: string | null;
  diferencia: string | null;
  costoUnitarioMomento: string;
  valorDiferencia: string | null;
  aprobado: boolean;
}

export interface TomaFisicaDetalleDTO extends TomaFisicaResumenDTO {
  items: TomaFisicaItemDTO[];
  resumenSobrantes: {
    cantidadItems: number;
    valorTotal: string;
  };
  resumenFaltantes: {
    cantidadItems: number;
    valorTotal: string;
  };
  valorNetoDiferencias: string;
}

export interface ConciliacionTomaResult {
  idTomaFisica: number;
  consecutivoToma: string;
  estado: 'CONCILIADA';
  fechaCierre: string;
  idMovimientoAjusteEntrada: number | null;
  consecutivoAjusteEntrada: string | null;
  idMovimientoAjusteSalida: number | null;
  consecutivoAjusteSalida: string | null;
  totalItemsSobrantes: number;
  totalItemsFaltantes: number;
}
