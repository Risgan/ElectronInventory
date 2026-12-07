export type EstadoActualizacionCodigo =
  | 'inactivo'
  | 'no-empaquetada'
  | 'buscando'
  | 'disponible'
  | 'actualizada'
  | 'descargando'
  | 'descargada'
  | 'error';

export interface EstadoActualizacionDTO {
  estado: EstadoActualizacionCodigo;
  versionActual: string;
  versionNueva?: string;
  porcentaje?: number;
  mensaje?: string;
}
