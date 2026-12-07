import type { EstadoTomaFisica } from '../constants/enums';
import type { EstadoActualizacionDTO } from './actualizacion.types';
import type {
  ActualizarParametrosInput,
  ActualizarPerfilEmpresaInput,
  BackupResultDTO,
  ConfiguracionDTO,
  RestaurarBackupInput,
  RestaurarBackupResult,
  ValidacionBackupDTO
} from './configuracion.types';
import type { DashboardResumenDTO } from './dashboard.types';
import type {
  ActualizarEmpresaInput,
  CambiarEstadoEmpresaInput,
  CrearEmpresaInput,
  EmpresaDTO,
  EstadoEmpresasDTO,
  SeleccionarEmpresaInput
} from './empresas.types';
import type {
  ExportacionResult,
  ExportarComprobanteInput,
  ExportarHistoricoMovimientosInput,
  ExportarInventarioValorizadoInput,
  ExportarKardexInput,
  ExportarPlanillaTomaFisicaInput,
  ExportarReabastecimientoInput
} from './exportacion.types';
import type {
  ArchivoExcelResult,
  ExportarExcelDatosInput,
  ImportarExcelInput,
  ImportarExcelResult,
  PlantillaExcelInput
} from './importacion.types';
import type { KardexConsultaDTO, KardexFiltroDTO } from './kardex.types';
import type {
  ActualizarBodegaInput,
  ActualizarCategoriaInput,
  ActualizarProductoInput,
  ActualizarTerceroInput,
  ActualizarUnidadInput,
  BodegaDTO,
  CategoriaDTO,
  CrearBodegaInput,
  CrearCategoriaInput,
  CrearProductoInput,
  CrearTerceroInput,
  CrearUnidadInput,
  ListarProductosFiltro,
  ListarTercerosFiltro,
  ProductoBusquedaRapidaDTO,
  ProductoDetalleDTO,
  ProductoListadoDTO,
  TerceroDTO,
  UnidadMedidaDTO
} from './maestros.types';
import type {
  AnulacionRegistradaResult,
  AnularMovimientoInput,
  ListarMovimientosFiltro,
  MovimientoDetalleCompletoDTO,
  MovimientoRegistradoResult,
  MovimientoResumenDTO,
  RegistrarAjusteInput,
  RegistrarEntradaInput,
  RegistrarSalidaInput,
  RegistrarTrasladoInput
} from './operaciones.types';
import type {
  ReporteHistoricoFiltroDTO,
  ReporteHistoricoMovimientosDTO,
  ReporteInventarioValorizadoDTO,
  ReporteInventarioValorizadoFiltroDTO,
  ReporteReabastecimientoDTO,
  ReporteReabastecimientoFiltroDTO
} from './reportes.types';
import type {
  ActualizarConteoTomaInput,
  ConciliacionTomaResult,
  CrearTomaFisicaInput,
  TomaFisicaDetalleDTO,
  TomaFisicaResumenDTO
} from './toma-fisica.types';

export type AppErrorCode =
  | 'VALIDACION'
  | 'NO_ENCONTRADO'
  | 'DUPLICADO'
  | 'STOCK_INSUFICIENTE'
  | 'REGLA_NEGOCIO'
  | 'INTEGRIDAD_REFERENCIAL'
  | 'ESTADO_INVALIDO'
  | 'ARCHIVO_INVALIDO'
  | 'CANCELADO_USUARIO'
  | 'ERROR_INTERNO';

export interface AppErrorDetail {
  campo?: string;
  mensaje: string;
}

export interface AppError {
  codigo: AppErrorCode;
  mensaje: string;
  detalles?: AppErrorDetail[];
}

export type IpcResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: AppError };

export interface ElectronAPI {
  maestros: {
    categorias: {
      listar: (input?: { soloActivas?: boolean }) => Promise<IpcResult<CategoriaDTO[]>>;
      crear: (input: CrearCategoriaInput) => Promise<IpcResult<CategoriaDTO>>;
      actualizar: (input: ActualizarCategoriaInput) => Promise<IpcResult<CategoriaDTO>>;
      cambiarEstado: (input: { id: number; activa: boolean }) => Promise<IpcResult<CategoriaDTO>>;
      eliminar: (input: { id: number }) => Promise<IpcResult<{ eliminado: true }>>;
    };
    unidades: {
      listar: (input?: { soloActivas?: boolean }) => Promise<IpcResult<UnidadMedidaDTO[]>>;
      crear: (input: CrearUnidadInput) => Promise<IpcResult<UnidadMedidaDTO>>;
      actualizar: (input: ActualizarUnidadInput) => Promise<IpcResult<UnidadMedidaDTO>>;
      cambiarEstado: (input: { id: number; activa: boolean }) => Promise<IpcResult<UnidadMedidaDTO>>;
      eliminar: (input: { id: number }) => Promise<IpcResult<{ eliminado: true }>>;
    };
    productos: {
      listar: (input?: ListarProductosFiltro) => Promise<IpcResult<ProductoListadoDTO[]>>;
      obtener: (input: { id: number }) => Promise<IpcResult<ProductoDetalleDTO>>;
      buscarRapido: (input: {
        termino: string;
        idBodega?: number;
      }) => Promise<IpcResult<ProductoBusquedaRapidaDTO[]>>;
      crear: (input: CrearProductoInput) => Promise<IpcResult<ProductoListadoDTO>>;
      actualizar: (input: ActualizarProductoInput) => Promise<IpcResult<ProductoListadoDTO>>;
      cambiarEstado: (input: { id: number; activo: boolean }) => Promise<IpcResult<ProductoListadoDTO>>;
      eliminar: (input: { id: number }) => Promise<IpcResult<{ eliminado: true }>>;
      seleccionarImagen: () => Promise<IpcResult<{ rutaRelativa: string } | null>>;
    };
    terceros: {
      listar: (input?: ListarTercerosFiltro) => Promise<IpcResult<TerceroDTO[]>>;
      crear: (input: CrearTerceroInput) => Promise<IpcResult<TerceroDTO>>;
      actualizar: (input: ActualizarTerceroInput) => Promise<IpcResult<TerceroDTO>>;
      cambiarEstado: (input: { id: number; activo: boolean }) => Promise<IpcResult<TerceroDTO>>;
      eliminar: (input: { id: number }) => Promise<IpcResult<{ eliminado: true }>>;
    };
    bodegas: {
      listar: (input?: { soloActivas?: boolean }) => Promise<IpcResult<BodegaDTO[]>>;
      crear: (input: CrearBodegaInput) => Promise<IpcResult<BodegaDTO>>;
      actualizar: (input: ActualizarBodegaInput) => Promise<IpcResult<BodegaDTO>>;
      cambiarEstado: (input: { id: number; activa: boolean }) => Promise<IpcResult<BodegaDTO>>;
      eliminar: (input: { id: number }) => Promise<IpcResult<{ eliminado: true }>>;
    };
  };

  operaciones: {
    registrarEntrada: (input: RegistrarEntradaInput) => Promise<IpcResult<MovimientoRegistradoResult>>;
    registrarSalida: (input: RegistrarSalidaInput) => Promise<IpcResult<MovimientoRegistradoResult>>;
    registrarAjuste: (input: RegistrarAjusteInput) => Promise<IpcResult<MovimientoRegistradoResult>>;
    registrarTraslado: (input: RegistrarTrasladoInput) => Promise<IpcResult<MovimientoRegistradoResult>>;
    anular: (input: AnularMovimientoInput) => Promise<IpcResult<AnulacionRegistradaResult>>;
    listar: (input?: ListarMovimientosFiltro) => Promise<IpcResult<MovimientoResumenDTO[]>>;
    obtenerDetalle: (input: { id: number }) => Promise<IpcResult<MovimientoDetalleCompletoDTO>>;
    consultarStockBodega: (input: {
      idBodega: number;
      idsProductos: number[];
    }) => Promise<IpcResult<Record<number, string>>>;
  };

  kardex: {
    consultar: (input: KardexFiltroDTO) => Promise<IpcResult<KardexConsultaDTO>>;
  };

  tomaFisica: {
    listar: (input?: { estado?: EstadoTomaFisica }) => Promise<IpcResult<TomaFisicaResumenDTO[]>>;
    obtener: (input: { id: number }) => Promise<IpcResult<TomaFisicaDetalleDTO>>;
    crear: (input: CrearTomaFisicaInput) => Promise<IpcResult<TomaFisicaDetalleDTO>>;
    actualizarConteo: (input: ActualizarConteoTomaInput) => Promise<IpcResult<TomaFisicaDetalleDTO>>;
    actualizarOcultarTeorico: (input: {
      idTomaFisica: number;
      ocultarStockTeorico: boolean;
    }) => Promise<IpcResult<{ ocultarStockTeorico: boolean }>>;
    conciliar: (input: {
      idTomaFisica: number;
      observacion?: string | null;
    }) => Promise<IpcResult<ConciliacionTomaResult>>;
    cancelar: (input: {
      idTomaFisica: number;
      observacion?: string | null;
    }) => Promise<IpcResult<TomaFisicaResumenDTO>>;
  };

  dashboard: {
    obtenerResumen: (input?: {
      diasSinMovimiento?: 60 | 90;
    }) => Promise<IpcResult<DashboardResumenDTO>>;
  };

  reportes: {
    inventarioValorizado: (
      input?: ReporteInventarioValorizadoFiltroDTO
    ) => Promise<IpcResult<ReporteInventarioValorizadoDTO>>;
    reabastecimiento: (
      input?: ReporteReabastecimientoFiltroDTO
    ) => Promise<IpcResult<ReporteReabastecimientoDTO>>;
    historicoMovimientos: (
      input: ReporteHistoricoFiltroDTO
    ) => Promise<IpcResult<ReporteHistoricoMovimientosDTO>>;
  };

  exportacion: {
    comprobanteMovimiento: (input: ExportarComprobanteInput) => Promise<IpcResult<ExportacionResult>>;
    kardex: (input: ExportarKardexInput) => Promise<IpcResult<ExportacionResult>>;
    planillaTomaFisica: (input: ExportarPlanillaTomaFisicaInput) => Promise<IpcResult<ExportacionResult>>;
    inventarioValorizado: (
      input: ExportarInventarioValorizadoInput
    ) => Promise<IpcResult<ExportacionResult>>;
    reabastecimiento: (input: ExportarReabastecimientoInput) => Promise<IpcResult<ExportacionResult>>;
    historicoMovimientos: (
      input: ExportarHistoricoMovimientosInput
    ) => Promise<IpcResult<ExportacionResult>>;
  };

  configuracion: {
    obtener: () => Promise<IpcResult<ConfiguracionDTO>>;
    actualizarPerfil: (input: ActualizarPerfilEmpresaInput) => Promise<IpcResult<ConfiguracionDTO>>;
    actualizarParametros: (input: ActualizarParametrosInput) => Promise<IpcResult<ConfiguracionDTO>>;
    seleccionarLogo: () => Promise<IpcResult<{ rutaRelativa: string } | null>>;
    seleccionarCarpetaBackups: () => Promise<IpcResult<{ ruta: string } | null>>;
    crearBackup: () => Promise<IpcResult<BackupResultDTO>>;
    validarBackup: () => Promise<IpcResult<ValidacionBackupDTO | null>>;
    restaurarBackup: (input: RestaurarBackupInput) => Promise<IpcResult<RestaurarBackupResult>>;
  };

  empresas: {
    listar: () => Promise<IpcResult<EstadoEmpresasDTO>>;
    crear: (input: CrearEmpresaInput) => Promise<IpcResult<{ empresa: EmpresaDTO; estado: EstadoEmpresasDTO }>>;
    actualizar: (input: ActualizarEmpresaInput) => Promise<IpcResult<{ empresa: EmpresaDTO; estado: EstadoEmpresasDTO }>>;
    seleccionar: (input: SeleccionarEmpresaInput) => Promise<IpcResult<EstadoEmpresasDTO>>;
    cambiarEstado: (input: CambiarEstadoEmpresaInput) => Promise<IpcResult<EstadoEmpresasDTO>>;
  };

  importacion: {
    descargarPlantilla: (input: PlantillaExcelInput) => Promise<IpcResult<ArchivoExcelResult>>;
    exportarDatos: (input: ExportarExcelDatosInput) => Promise<IpcResult<ArchivoExcelResult>>;
    importarExcel: (input: ImportarExcelInput) => Promise<IpcResult<ImportarExcelResult>>;
  };

  actualizacion: {
    obtenerEstado: () => Promise<IpcResult<EstadoActualizacionDTO>>;
    buscar: () => Promise<IpcResult<EstadoActualizacionDTO>>;
    descargar: () => Promise<IpcResult<EstadoActualizacionDTO>>;
    instalar: () => Promise<IpcResult<{ reiniciando: true }>>;
    onEstadoCambio: (listener: (estado: EstadoActualizacionDTO) => void) => () => void;
  };
}
