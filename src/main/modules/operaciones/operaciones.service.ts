import type { DireccionDetalle, EstadoMovimiento, TipoMovimiento } from '../../../shared/constants/enums';
import type {
  AnulacionRegistradaResult,
  AnularMovimientoInput,
  ListarMovimientosFiltro,
  MovimientoDetalleCompletoDTO,
  MovimientoLineaDTO,
  MovimientoRegistradoResult,
  MovimientoResumenDTO,
  RegistrarAjusteInput,
  RegistrarEntradaInput,
  RegistrarSalidaInput,
  RegistrarTrasladoInput
} from '../../../shared/types/operaciones.types';
import { add, formatMoneda, ZERO } from '../../core/decimal';
import { DomainError } from '../../core/errors';
import { MotorContable } from '../../core/movimientos-engine';
import type { AppDatabase, SqlParam } from '../../db/connection';

interface ConfigDecimalesRow {
  decimales_moneda: number;
}

interface MovimientoHeaderRow {
  id: number;
  consecutivo: string;
  tipo: TipoMovimiento;
  subtipo: string | null;
  fecha: string;
  numero_referencia: string | null;
  id_tercero: number | null;
  tercero_nombre: string | null;
  id_bodega_origen: number | null;
  bodega_origen_nombre: string | null;
  id_bodega_destino: number | null;
  bodega_destino_nombre: string | null;
  observacion: string | null;
  estado: EstadoMovimiento;
  id_movimiento_anulado: number | null;
  consecutivo_anulado: string | null;
  tipo_anulado: TipoMovimiento | null;
  creado_en: string;
}

interface LineaResumenRow {
  id_movimiento: number;
  direccion: DireccionDetalle;
  valor_total: string;
}

interface LineaDetalleRow {
  id: number;
  id_producto: number;
  producto_sku: string;
  producto_nombre: string;
  unidad_abreviatura: string;
  id_bodega: number;
  bodega_nombre: string;
  direccion: DireccionDetalle;
  cantidad: string;
  costo_unitario: string;
  precio_unitario: string | null;
  valor_total: string;
  saldo_anterior_bodega: string;
  saldo_posterior_bodega: string;
  saldo_anterior_global: string;
  saldo_posterior_global: string;
  costo_promedio_momento: string;
}

interface AnulacionHijaRow {
  id: number;
  consecutivo: string;
}

interface StockBodegaRow {
  id_producto: number;
  cantidad_actual: string;
}

function obtenerDecimalesMoneda(db: AppDatabase): number {
  const row = db
    .prepare('SELECT decimales_moneda FROM configuracion WHERE id = 1')
    .get<ConfigDecimalesRow>();
  return row?.decimales_moneda ?? 2;
}

function esMovimientoDobleLinea(tipo: TipoMovimiento, tipoAnulado: TipoMovimiento | null): boolean {
  return tipo === 'TRASLADO' || (tipo === 'ANULACION' && tipoAnulado === 'TRASLADO');
}

function calcularTotalesMovimiento(
  lineas: Array<{ direccion: DireccionDetalle; valorTotal: string }>,
  esDobleLinea: boolean,
  decimalesMoneda: number
): { totalItems: number; valorTotal: string } {
  const relevantes = esDobleLinea
    ? lineas.filter((l) => l.direccion === 'SALIDA')
    : lineas;

  let total = ZERO;
  for (const linea of relevantes) {
    total = add(total, linea.valorTotal);
  }

  return {
    totalItems: relevantes.length,
    valorTotal: formatMoneda(total, decimalesMoneda)
  };
}

export function registrarEntrada(
  db: AppDatabase,
  input: RegistrarEntradaInput
): MovimientoRegistradoResult {
  return new MotorContable(db).registrarEntrada(input);
}

export function registrarSalida(
  db: AppDatabase,
  input: RegistrarSalidaInput
): MovimientoRegistradoResult {
  return new MotorContable(db).registrarSalida(input);
}

export function registrarAjuste(
  db: AppDatabase,
  input: RegistrarAjusteInput
): MovimientoRegistradoResult {
  return new MotorContable(db).registrarAjuste(input);
}

export function registrarTraslado(
  db: AppDatabase,
  input: RegistrarTrasladoInput
): MovimientoRegistradoResult {
  return new MotorContable(db).registrarTraslado(input);
}

export function anularMovimiento(
  db: AppDatabase,
  input: AnularMovimientoInput
): AnulacionRegistradaResult {
  return new MotorContable(db).anularMovimiento(input);
}

export function listarMovimientos(
  db: AppDatabase,
  filtro?: ListarMovimientosFiltro
): MovimientoResumenDTO[] {
  const decimalesMoneda = obtenerDecimalesMoneda(db);
  const whereClauses: string[] = [];
  const params: SqlParam[] = [];

  if (filtro?.fechaDesde) {
    whereClauses.push('substr(m.fecha, 1, 10) >= ?');
    params.push(filtro.fechaDesde.slice(0, 10));
  }

  if (filtro?.fechaHasta) {
    whereClauses.push('substr(m.fecha, 1, 10) <= ?');
    params.push(filtro.fechaHasta.slice(0, 10));
  }

  if (filtro?.tipo) {
    whereClauses.push('m.tipo = ?');
    params.push(filtro.tipo);
  }

  if (filtro?.estado) {
    whereClauses.push('m.estado = ?');
    params.push(filtro.estado);
  }

  if (filtro?.idTercero != null) {
    whereClauses.push('m.id_tercero = ?');
    params.push(filtro.idTercero);
  }

  const busqueda = filtro?.busqueda?.trim();
  if (busqueda) {
    const like = `%${busqueda.toLowerCase()}%`;
    whereClauses.push(
      `(lower(m.consecutivo) LIKE ? OR lower(COALESCE(m.numero_referencia, '')) LIKE ? OR lower(COALESCE(t.nombre, '')) LIKE ? OR lower(COALESCE(m.observacion, '')) LIKE ?)`
    );
    params.push(like, like, like, like);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

  const headers = db
    .prepare(
      `SELECT
        m.id,
        m.consecutivo,
        m.tipo,
        m.subtipo,
        m.fecha,
        m.numero_referencia,
        m.id_tercero,
        t.nombre AS tercero_nombre,
        m.id_bodega_origen,
        bo.nombre AS bodega_origen_nombre,
        m.id_bodega_destino,
        bd.nombre AS bodega_destino_nombre,
        m.observacion,
        m.estado,
        m.id_movimiento_anulado,
        ma.consecutivo AS consecutivo_anulado,
        ma.tipo AS tipo_anulado,
        m.creado_en
      FROM movimientos m
      LEFT JOIN terceros t ON t.id = m.id_tercero
      LEFT JOIN bodegas bo ON bo.id = m.id_bodega_origen
      LEFT JOIN bodegas bd ON bd.id = m.id_bodega_destino
      LEFT JOIN movimientos ma ON ma.id = m.id_movimiento_anulado
      ${whereSql}
      ORDER BY m.fecha DESC, m.id DESC`
    )
    .all<MovimientoHeaderRow>(...params);

  if (headers.length === 0) {
    return [];
  }

  const ids = headers.map((h) => h.id);
  const placeholders = ids.map(() => '?').join(', ');
  const lineasRows = db
    .prepare(
      `SELECT id_movimiento, direccion, valor_total
       FROM movimientos_detalle
       WHERE id_movimiento IN (${placeholders})
       ORDER BY id ASC`
    )
    .all<LineaResumenRow>(...ids);

  const lineasPorMovimiento = new Map<
    number,
    Array<{ direccion: DireccionDetalle; valorTotal: string }>
  >();
  for (const row of lineasRows) {
    const list = lineasPorMovimiento.get(row.id_movimiento) ?? [];
    list.push({ direccion: row.direccion, valorTotal: row.valor_total });
    lineasPorMovimiento.set(row.id_movimiento, list);
  }

  return headers.map((h) => {
    const lineas = lineasPorMovimiento.get(h.id) ?? [];
    const { totalItems, valorTotal } = calcularTotalesMovimiento(
      lineas,
      esMovimientoDobleLinea(h.tipo, h.tipo_anulado),
      decimalesMoneda
    );

    return {
      id: h.id,
      consecutivo: h.consecutivo,
      tipo: h.tipo,
      subtipo: h.subtipo,
      fecha: h.fecha,
      numeroReferencia: h.numero_referencia,
      idTercero: h.id_tercero,
      terceroNombre: h.tercero_nombre,
      idBodegaOrigen: h.id_bodega_origen,
      bodegaOrigenNombre: h.bodega_origen_nombre,
      idBodegaDestino: h.id_bodega_destino,
      bodegaDestinoNombre: h.bodega_destino_nombre,
      observacion: h.observacion,
      estado: h.estado,
      idMovimientoAnulado: h.id_movimiento_anulado,
      consecutivoAnulado: h.consecutivo_anulado,
      totalItems,
      valorTotal,
      creadoEn: h.creado_en
    };
  });
}

export function obtenerDetalleMovimiento(
  db: AppDatabase,
  idMovimiento: number
): MovimientoDetalleCompletoDTO {
  const decimalesMoneda = obtenerDecimalesMoneda(db);

  const header = db
    .prepare(
      `SELECT
        m.id,
        m.consecutivo,
        m.tipo,
        m.subtipo,
        m.fecha,
        m.numero_referencia,
        m.id_tercero,
        t.nombre AS tercero_nombre,
        m.id_bodega_origen,
        bo.nombre AS bodega_origen_nombre,
        m.id_bodega_destino,
        bd.nombre AS bodega_destino_nombre,
        m.observacion,
        m.estado,
        m.id_movimiento_anulado,
        ma.consecutivo AS consecutivo_anulado,
        ma.tipo AS tipo_anulado,
        m.creado_en
      FROM movimientos m
      LEFT JOIN terceros t ON t.id = m.id_tercero
      LEFT JOIN bodegas bo ON bo.id = m.id_bodega_origen
      LEFT JOIN bodegas bd ON bd.id = m.id_bodega_destino
      LEFT JOIN movimientos ma ON ma.id = m.id_movimiento_anulado
      WHERE m.id = ?`
    )
    .get<MovimientoHeaderRow>(idMovimiento);

  if (!header) {
    throw new DomainError('NO_ENCONTRADO', 'El movimiento solicitado no existe.');
  }

  const anulacionHija = db
    .prepare(
      `SELECT id, consecutivo
       FROM movimientos
       WHERE id_movimiento_anulado = ?`
    )
    .get<AnulacionHijaRow>(header.id);

  const lineasRows = db
    .prepare(
      `SELECT
        d.id,
        d.id_producto,
        p.sku AS producto_sku,
        p.nombre AS producto_nombre,
        u.abreviatura AS unidad_abreviatura,
        d.id_bodega,
        b.nombre AS bodega_nombre,
        d.direccion,
        d.cantidad,
        d.costo_unitario,
        d.precio_unitario,
        d.valor_total,
        d.saldo_anterior_bodega,
        d.saldo_posterior_bodega,
        d.saldo_anterior_global,
        d.saldo_posterior_global,
        d.costo_promedio_momento
      FROM movimientos_detalle d
      INNER JOIN productos p ON p.id = d.id_producto
      INNER JOIN unidades_medida u ON u.id = p.id_unidad
      INNER JOIN bodegas b ON b.id = d.id_bodega
      WHERE d.id_movimiento = ?
      ORDER BY d.id ASC`
    )
    .all<LineaDetalleRow>(header.id);

  const lineas: MovimientoLineaDTO[] = lineasRows.map((row) => ({
    id: row.id,
    idProducto: row.id_producto,
    productoSku: row.producto_sku,
    productoNombre: row.producto_nombre,
    unidadAbreviatura: row.unidad_abreviatura,
    idBodega: row.id_bodega,
    bodegaNombre: row.bodega_nombre,
    direccion: row.direccion,
    cantidad: row.cantidad,
    costoUnitario: row.costo_unitario,
    precioUnitario: row.precio_unitario,
    valorTotal: row.valor_total,
    saldoAnteriorBodega: row.saldo_anterior_bodega,
    saldoPosteriorBodega: row.saldo_posterior_bodega,
    saldoAnteriorGlobal: row.saldo_anterior_global,
    saldoPosteriorGlobal: row.saldo_posterior_global,
    costoPromedioMomento: row.costo_promedio_momento
  }));

  const { totalItems, valorTotal } = calcularTotalesMovimiento(
    lineas.map((l) => ({ direccion: l.direccion, valorTotal: l.valorTotal })),
    esMovimientoDobleLinea(header.tipo, header.tipo_anulado),
    decimalesMoneda
  );

  return {
    id: header.id,
    consecutivo: header.consecutivo,
    tipo: header.tipo,
    subtipo: header.subtipo,
    fecha: header.fecha,
    numeroReferencia: header.numero_referencia,
    idTercero: header.id_tercero,
    terceroNombre: header.tercero_nombre,
    idBodegaOrigen: header.id_bodega_origen,
    bodegaOrigenNombre: header.bodega_origen_nombre,
    idBodegaDestino: header.id_bodega_destino,
    bodegaDestinoNombre: header.bodega_destino_nombre,
    observacion: header.observacion,
    estado: header.estado,
    idMovimientoAnulado: header.id_movimiento_anulado,
    consecutivoAnulado: header.consecutivo_anulado,
    idMovimientoAnulacion: anulacionHija?.id ?? null,
    consecutivoAnulacion: anulacionHija?.consecutivo ?? null,
    totalItems,
    valorTotal,
    creadoEn: header.creado_en,
    lineas
  };
}

export function consultarStockBodega(
  db: AppDatabase,
  idBodega: number,
  idsProductos: number[]
): Record<number, string> {
  const resultado: Record<number, string> = {};
  if (idsProductos.length === 0) {
    return resultado;
  }

  const unicos = Array.from(new Set(idsProductos));
  for (const idProd of unicos) {
    resultado[idProd] = '0';
  }

  const placeholders = unicos.map(() => '?').join(', ');
  const rows = db
    .prepare(
      `SELECT id_producto, cantidad_actual
       FROM stock_bodega
       WHERE id_bodega = ? AND id_producto IN (${placeholders})`
    )
    .all<StockBodegaRow>(idBodega, ...unicos);

  for (const row of rows) {
    resultado[row.id_producto] = row.cantidad_actual;
  }

  return resultado;
}
