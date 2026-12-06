import type { FormatoExportacion } from '../constants/enums';
import type { KardexFiltroDTO } from './kardex.types';
import type {
  ReporteHistoricoFiltroDTO,
  ReporteInventarioValorizadoFiltroDTO,
  ReporteReabastecimientoFiltroDTO
} from './reportes.types';

export interface ExportacionResult {
  cancelado: boolean;
  rutaArchivo?: string;
}

export interface ExportarComprobanteInput {
  idMovimiento: number;
  formato: FormatoExportacion;
}

export interface ExportarKardexInput {
  filtro: KardexFiltroDTO;
  formato: FormatoExportacion;
}

export interface ExportarPlanillaTomaFisicaInput {
  idTomaFisica: number;
  formato: FormatoExportacion;
}

export interface ExportarInventarioValorizadoInput {
  filtro: ReporteInventarioValorizadoFiltroDTO;
  formato: FormatoExportacion;
}

export interface ExportarReabastecimientoInput {
  filtro: ReporteReabastecimientoFiltroDTO;
  formato: FormatoExportacion;
}

export interface ExportarHistoricoMovimientosInput {
  filtro: ReporteHistoricoFiltroDTO;
  formato: FormatoExportacion;
}
