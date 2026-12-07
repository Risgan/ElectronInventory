export type EntidadExcel =
  | 'todo'
  | 'empresas'
  | 'categorias'
  | 'unidades'
  | 'bodegas'
  | 'terceros'
  | 'productos'
  | 'inventario';

export interface PlantillaExcelInput {
  entidad: EntidadExcel;
}

export interface ExportarExcelDatosInput {
  entidad: EntidadExcel;
}

export interface ImportarExcelInput {
  entidad: EntidadExcel;
}

export interface ArchivoExcelResult {
  cancelado: boolean;
  rutaArchivo?: string;
  totalRegistros?: number;
}

export interface ErrorFilaImportacion {
  hoja: string;
  fila: number;
  mensaje: string;
}

export interface ResumenHojaImportacion {
  hoja: string;
  creados: number;
  actualizados: number;
  omitidos: number;
  errores: number;
}

export interface ImportarExcelResult {
  cancelado: boolean;
  rutaArchivo?: string;
  resumen: ResumenHojaImportacion[];
  errores: ErrorFilaImportacion[];
  movimientosGenerados?: string[];
}
