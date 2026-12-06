import type {
  DireccionDetalle,
  EstadoMovimiento,
  TipoMovimiento
} from '../../../shared/constants/enums';
import type {
  KardexConsultaDTO,
  KardexFilaDTO,
  KardexFiltroDTO
} from '../../../shared/types/kardex.types';
import { add, formatCantidad, formatMoneda, mul, toDecimal, ZERO } from '../../core/decimal';
import { DomainError } from '../../core/errors';
import type { AppDatabase, SqlParam } from '../../db/connection';

interface ConfigKardexRow {
  decimales_cantidad: number;
  decimales_moneda: number;
}

interface ProductoKardexRow {
  id: number;
  sku: string;
  nombre: string;
  categoria_nombre: string;
  unidad_abreviatura: string;
  permite_decimales: number;
  costo_promedio: string;
}

interface BodegaNombreRow {
  id: number;
  nombre: string;
}

interface StockCantidadRow {
  cantidad_actual: string;
}

interface KardexRawRow {
  id_detalle: number;
  id_movimiento: number;
  id_producto: number;
  producto_sku: string;
  producto_nombre: string;
  unidad_abreviatura: string;
  permite_decimales: number;
  fecha: string;
  tipo: TipoMovimiento;
  subtipo: string | null;
  consecutivo: string;
  estado_movimiento: EstadoMovimiento;
  numero_referencia: string | null;
  observacion: string | null;
  tercero_nombre: string | null;
  bodega_origen_nombre: string | null;
  bodega_destino_nombre: string | null;
  consecutivo_anulado: string | null;
  tipo_anulado: TipoMovimiento | null;
  direccion: DireccionDetalle;
  cantidad: string;
  costo_unitario: string;
  valor_total: string;
  saldo_posterior_bodega: string;
  saldo_posterior_global: string;
  costo_promedio_momento: string;
}

const SUBTIPO_ETIQUETAS: Record<string, string> = {
  VENTA: 'Venta',
  CONSUMO_INTERNO: 'Consumo interno',
  MUESTRA: 'Muestra',
  MERMA: 'Merma',
  DANO: 'Daño',
  ROBO: 'Robo',
  VENCIMIENTO: 'Vencimiento',
  SOBRANTE: 'Sobrante',
  TOMA_FISICA: 'Toma física'
};

function formatearSubtipo(subtipo: string | null): string {
  if (!subtipo) return '';
  return SUBTIPO_ETIQUETAS[subtipo] ?? subtipo;
}

function construirDetalleTercero(
  row: KardexRawRow,
  esTrasladoInternoConsolidado: boolean,
  unidadAbreviatura: string
): string {
  const origen = row.bodega_origen_nombre ?? 'Origen';
  const destino = row.bodega_destino_nombre ?? 'Destino';

  if (row.tipo === 'ANULACION') {
    const refAnulacion = row.consecutivo_anulado
      ? `Anula ${row.consecutivo_anulado}`
      : 'Anulación';
    if (row.tipo_anulado === 'TRASLADO') {
      const ruta = `${origen} → ${destino}`;
      return esTrasladoInternoConsolidado
        ? `${refAnulacion} · Traslado interno (${ruta}) · ${row.cantidad} ${unidadAbreviatura}`
        : `${refAnulacion} (${ruta})`;
    }
    if (row.tercero_nombre) {
      return `${refAnulacion} — ${row.tercero_nombre}`;
    }
    if (row.observacion) {
      return `${refAnulacion} — ${row.observacion}`;
    }
    return refAnulacion;
  }

  if (row.tipo === 'TRASLADO') {
    const ruta = `${origen} → ${destino}`;
    if (esTrasladoInternoConsolidado) {
      return `Traslado interno (${ruta}) · ${row.cantidad} ${unidadAbreviatura}`;
    }
    return `Traslado (${ruta})`;
  }

  if (row.tipo === 'ENTRADA') {
    const base = row.tercero_nombre ?? 'Proveedor';
    return row.numero_referencia ? `${base} · Ref: ${row.numero_referencia}` : base;
  }

  if (row.tipo === 'SALIDA') {
    const subtipo = formatearSubtipo(row.subtipo) || 'Salida';
    const partes = [subtipo];
    if (row.tercero_nombre) {
      partes.push(row.tercero_nombre);
    }
    if (row.numero_referencia) {
      partes.push(`Ref: ${row.numero_referencia}`);
    }
    return partes.join(' · ');
  }

  // AJUSTE_ENTRADA / AJUSTE_SALIDA
  const subtipo = formatearSubtipo(row.subtipo);
  const etiqueta =
    row.tipo === 'AJUSTE_ENTRADA'
      ? `Ajuste entrada${subtipo ? ` (${subtipo})` : ''}`
      : `Ajuste salida${subtipo ? ` (${subtipo})` : ''}`;
  return row.observacion ? `${etiqueta} — ${row.observacion}` : etiqueta;
}

export function consultarKardex(
  db: AppDatabase,
  filtro: KardexFiltroDTO
): KardexConsultaDTO {
  const config = db
    .prepare('SELECT decimales_cantidad, decimales_moneda FROM configuracion WHERE id = 1')
    .get<ConfigKardexRow>();
  const decimalesCantidad = config?.decimales_cantidad ?? 2;
  const decimalesMoneda = config?.decimales_moneda ?? 2;

  const esConsolidado = filtro.idBodega == null;
  let bodegaNombre = 'Consolidado (Todas las bodegas)';

  if (!esConsolidado && filtro.idBodega != null) {
    const bodega = db
      .prepare('SELECT id, nombre FROM bodegas WHERE id = ?')
      .get<BodegaNombreRow>(filtro.idBodega);
    if (!bodega) {
      throw new DomainError('NO_ENCONTRADO', 'La bodega seleccionada no existe.');
    }
    bodegaNombre = bodega.nombre;
  }

  let productoResumen: KardexConsultaDTO['producto'] = null;

  if (filtro.idProducto != null) {
    const producto = db
      .prepare(
        `SELECT
          p.id,
          p.sku,
          p.nombre,
          c.nombre AS categoria_nombre,
          u.abreviatura AS unidad_abreviatura,
          u.permite_decimales,
          p.costo_promedio
        FROM productos p
        INNER JOIN categorias c ON c.id = p.id_categoria
        INNER JOIN unidades_medida u ON u.id = p.id_unidad
        WHERE p.id = ?`
      )
      .get<ProductoKardexRow>(filtro.idProducto);

    if (!producto) {
      throw new DomainError('NO_ENCONTRADO', 'El producto seleccionado no existe.');
    }

    // Stock actual según vista (bodega o consolidado)
    let stockActualDecimal = ZERO;
    if (!esConsolidado && filtro.idBodega != null) {
      const stockRow = db
        .prepare(
          'SELECT cantidad_actual FROM stock_bodega WHERE id_producto = ? AND id_bodega = ?'
        )
        .get<StockCantidadRow>(producto.id, filtro.idBodega);
      stockActualDecimal = stockRow ? toDecimal(stockRow.cantidad_actual) : ZERO;
    } else {
      const stockRows = db
        .prepare('SELECT cantidad_actual FROM stock_bodega WHERE id_producto = ?')
        .all<StockCantidadRow>(producto.id);
      for (const row of stockRows) {
        stockActualDecimal = add(stockActualDecimal, row.cantidad_actual);
      }
    }

    const valorizacionActual = formatMoneda(
      mul(stockActualDecimal, producto.costo_promedio),
      decimalesMoneda
    );

    productoResumen = {
      id: producto.id,
      sku: producto.sku,
      nombre: producto.nombre,
      categoriaNombre: producto.categoria_nombre,
      unidadAbreviatura: producto.unidad_abreviatura,
      permiteDecimales: producto.permite_decimales === 1,
      stockActualVista: formatCantidad(stockActualDecimal, decimalesCantidad),
      costoPromedioVigente: producto.costo_promedio,
      valorizacionActual
    };
  }

  // Consultar snapshots congelados de movimientos_detalle sin recalcular historia
  const whereClauses: string[] = ['1 = 1'];
  const params: SqlParam[] = [];

  if (filtro.idProducto != null) {
    whereClauses.push('d.id_producto = ?');
    params.push(filtro.idProducto);
  }

  if (!esConsolidado && filtro.idBodega != null) {
    whereClauses.push('d.id_bodega = ?');
    params.push(filtro.idBodega);
  }

  if (filtro.fechaDesde) {
    whereClauses.push('substr(m.fecha, 1, 10) >= ?');
    params.push(filtro.fechaDesde.slice(0, 10));
  }

  if (filtro.fechaHasta) {
    whereClauses.push('substr(m.fecha, 1, 10) <= ?');
    params.push(filtro.fechaHasta.slice(0, 10));
  }

  const rawRows = db
    .prepare(
      `SELECT
        d.id AS id_detalle,
        m.id AS id_movimiento,
        d.id_producto,
        p.sku AS producto_sku,
        p.nombre AS producto_nombre,
        u.abreviatura AS unidad_abreviatura,
        u.permite_decimales,
        m.fecha,
        m.tipo,
        m.subtipo,
        m.consecutivo,
        m.estado AS estado_movimiento,
        m.numero_referencia,
        m.observacion,
        t.nombre AS tercero_nombre,
        bo.nombre AS bodega_origen_nombre,
        bd.nombre AS bodega_destino_nombre,
        ma.consecutivo AS consecutivo_anulado,
        ma.tipo AS tipo_anulado,
        d.direccion,
        d.cantidad,
        d.costo_unitario,
        d.valor_total,
        d.saldo_posterior_bodega,
        d.saldo_posterior_global,
        d.costo_promedio_momento
      FROM movimientos_detalle d
      INNER JOIN movimientos m ON m.id = d.id_movimiento
      INNER JOIN productos p ON p.id = d.id_producto
      INNER JOIN unidades_medida u ON u.id = p.id_unidad
      LEFT JOIN terceros t ON t.id = m.id_tercero
      LEFT JOIN bodegas bo ON bo.id = m.id_bodega_origen
      LEFT JOIN bodegas bd ON bd.id = m.id_bodega_destino
      LEFT JOIN movimientos ma ON ma.id = m.id_movimiento_anulado
      WHERE ${whereClauses.join(' AND ')}
      ORDER BY m.fecha ASC, m.id ASC, d.id ASC`
    )
    .all<KardexRawRow>(...params);

  const filas: KardexFilaDTO[] = [];

  for (const row of rawRows) {
    const esTraslado =
      row.tipo === 'TRASLADO' ||
      (row.tipo === 'ANULACION' && row.tipo_anulado === 'TRASLADO');

    // En vista consolidada, cada traslado genera 2 líneas (SALIDA en origen + ENTRADA en destino).
    // Mostramos 1 sola fila informativa (la de SALIDA) sin alterar el saldo global.
    if (esConsolidado && esTraslado && row.direccion === 'ENTRADA') {
      continue;
    }

    const esTrasladoInternoConsolidado = esConsolidado && esTraslado;
    const saldoCantidad = esConsolidado
      ? row.saldo_posterior_global
      : row.saldo_posterior_bodega;
    const saldoCostoPromedio = row.costo_promedio_momento;
    const saldoValorTotal = formatMoneda(
      mul(saldoCantidad, saldoCostoPromedio),
      decimalesMoneda
    );

    const esEntrada = !esTrasladoInternoConsolidado && row.direccion === 'ENTRADA';
    const esSalida = !esTrasladoInternoConsolidado && row.direccion === 'SALIDA';

    filas.push({
      idDetalle: row.id_detalle,
      idMovimiento: row.id_movimiento,
      idProducto: row.id_producto,
      productoSku: row.producto_sku,
      productoNombre: row.producto_nombre,
      unidadAbreviatura: row.unidad_abreviatura,
      permiteDecimales: row.permite_decimales === 1,
      fecha: row.fecha,
      tipo: row.tipo,
      subtipo: row.subtipo,
      consecutivo: row.consecutivo,
      estadoMovimiento: row.estado_movimiento,
      detalleTercero: construirDetalleTercero(
        row,
        esTrasladoInternoConsolidado,
        row.unidad_abreviatura
      ),
      esTrasladoInternoConsolidado,
      entradaCantidad: esEntrada ? row.cantidad : null,
      entradaCostoUnitario: esEntrada ? row.costo_unitario : null,
      entradaValorTotal: esEntrada ? row.valor_total : null,
      salidaCantidad: esSalida ? row.cantidad : null,
      salidaCostoUnitario: esSalida ? row.costo_unitario : null,
      salidaValorTotal: esSalida ? row.valor_total : null,
      saldoCantidad,
      saldoCostoPromedio,
      saldoValorTotal
    });
  }

  return {
    producto: productoResumen,
    bodegaNombre,
    filas
  };
}
