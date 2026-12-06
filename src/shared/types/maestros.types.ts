import type { TipoTercero } from '../constants/enums';

export interface CategoriaDTO {
  id: number;
  nombre: string;
  idPadre: number | null;
  nombrePadre: string | null;
  activa: boolean;
  creadoEn: string;
}

export interface CrearCategoriaInput {
  nombre: string;
  idPadre?: number | null;
}

export interface ActualizarCategoriaInput {
  id: number;
  nombre: string;
  idPadre?: number | null;
}

export interface UnidadMedidaDTO {
  id: number;
  nombre: string;
  abreviatura: string;
  permiteDecimales: boolean;
  activa: boolean;
}

export interface CrearUnidadInput {
  nombre: string;
  abreviatura: string;
  permiteDecimales: boolean;
}

export interface ActualizarUnidadInput {
  id: number;
  nombre: string;
  abreviatura: string;
  permiteDecimales: boolean;
}

export interface ProductoListadoDTO {
  id: number;
  sku: string;
  codigoBarras: string | null;
  nombre: string;
  descripcion: string | null;
  marca: string | null;
  imagenPath: string | null;
  idCategoria: number;
  categoriaNombre: string;
  idUnidad: number;
  unidadNombre: string;
  unidadAbreviatura: string;
  permiteDecimales: boolean;
  stockMin: string;
  stockMax: string;
  costoPromedio: string;
  precioVenta: string;
  stockGlobal: string;
  tieneMovimientos: boolean;
  activo: boolean;
  creadoEn: string;
  actualizadoEn: string;
}

export interface ProductoDetalleDTO extends ProductoListadoDTO {
  stockPorBodega: Array<{
    idBodega: number;
    bodegaNombre: string;
    cantidadActual: string;
  }>;
}

export interface ProductoBusquedaRapidaDTO {
  id: number;
  sku: string;
  codigoBarras: string | null;
  nombre: string;
  unidadAbreviatura: string;
  permiteDecimales: boolean;
  costoPromedio: string;
  precioVenta: string;
  stockDisponible: string;
  coincidenciaExacta: boolean;
}

export interface ListarProductosFiltro {
  busqueda?: string;
  idCategoria?: number | null;
  soloActivos?: boolean;
}

export interface CrearProductoInput {
  sku: string;
  codigoBarras?: string | null;
  nombre: string;
  descripcion?: string | null;
  marca?: string | null;
  imagenPath?: string | null;
  idCategoria: number;
  idUnidad: number;
  stockMin: string;
  stockMax: string;
  costoPromedio?: string;
  precioVenta: string;
}

export interface ActualizarProductoInput {
  id: number;
  sku: string;
  codigoBarras?: string | null;
  nombre: string;
  descripcion?: string | null;
  marca?: string | null;
  imagenPath?: string | null;
  idCategoria: number;
  idUnidad: number;
  stockMin: string;
  stockMax: string;
  costoPromedio?: string;
  precioVenta: string;
}

export interface TerceroDTO {
  id: number;
  tipo: TipoTercero;
  documento: string;
  nombre: string;
  telefono: string | null;
  email: string | null;
  direccion: string | null;
  activo: boolean;
  tieneMovimientos: boolean;
  creadoEn: string;
}

export interface ListarTercerosFiltro {
  busqueda?: string;
  tipo?: TipoTercero | null;
  soloActivos?: boolean;
}

export interface CrearTerceroInput {
  tipo: TipoTercero;
  documento: string;
  nombre: string;
  telefono?: string | null;
  email?: string | null;
  direccion?: string | null;
}

export interface ActualizarTerceroInput {
  id: number;
  tipo: TipoTercero;
  documento: string;
  nombre: string;
  telefono?: string | null;
  email?: string | null;
  direccion?: string | null;
}

export interface BodegaDTO {
  id: number;
  nombre: string;
  ubicacion: string | null;
  descripcion: string | null;
  esPrincipal: boolean;
  activa: boolean;
  creadoEn: string;
}

export interface CrearBodegaInput {
  nombre: string;
  ubicacion?: string | null;
  descripcion?: string | null;
  esPrincipal?: boolean;
}

export interface ActualizarBodegaInput {
  id: number;
  nombre: string;
  ubicacion?: string | null;
  descripcion?: string | null;
  esPrincipal?: boolean;
}
