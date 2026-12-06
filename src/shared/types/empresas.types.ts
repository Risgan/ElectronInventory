export interface EmpresaDTO {
  id: string;
  nombre: string;
  nit: string | null;
  colorId: string;
  activa: boolean;
  creadaEn: string;
}

export interface EstadoEmpresasDTO {
  empresaActivaId: string | null;
  empresas: EmpresaDTO[];
}

export interface CrearEmpresaInput {
  nombre: string;
  nit?: string | null;
  colorId: string;
  seleccionarAlCrear?: boolean;
}

export interface ActualizarEmpresaInput {
  id: string;
  nombre: string;
  nit?: string | null;
  colorId: string;
}

export interface SeleccionarEmpresaInput {
  id: string;
}

export interface CambiarEstadoEmpresaInput {
  id: string;
  activa: boolean;
}
