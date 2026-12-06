import type {
  ReporteHistoricoFilaDTO,
  ReporteHistoricoFiltroDTO,
  ReporteHistoricoMovimientosDTO,
  ReporteInventarioValorizadoDTO,
  ReporteInventarioValorizadoFilaDTO,
  ReporteInventarioValorizadoFiltroDTO,
  ReporteReabastecimientoDTO,
  ReporteReabastecimientoFilaDTO,
  ReporteReabastecimientoFiltroDTO
} from '../../../shared/types/reportes.types';
import {
  ZERO,
  add,
  formatCantidad,
  formatMoneda,
  maxDecimal,
  mul,
  sub,
  toDecimal
} from '../../core/decimal';
import { DomainError } from '../../core/errors';
import type { AppDatabase } from '../../db/connection';

interface ConfigDecimalesRow {
  decimales_cantidad: number;
  decimales_moneda: number;
}

interface NombreRow {
  id: number;
  nombre: string;
}

interface ProductoReporteRow {
  id: number;
  sku: string;
  nombre: string;
  categoria_nombre: string;
  unidad_abreviatura: string;
  permite_decimales: number;
  stock_min: string;
  stock_max: string;
  costo_promedio: string;
  precio_venta: string;
}

interface StockRow {
  id_producto: number;
  cantidad_actual: string;
}

interface HistoricoDetalleRow {
  fecha: string;
  direccion: 'ENTRADA' | 'SALIDA';
  cantidad: string;
  valor_total: string;
  id_categoria: number;
  categoria_nombre: string;
  id_tercero: number | null;
  tercero_nombre: string | null;
}

function getDecimales(db: AppDatabase): { decimalesCantidad: number; decimalesMoneda: number } {
  const row = db
    .prepare('SELECT decimales_cantidad, decimales_moneda FROM configuracion WHERE id = 1')
    .get<ConfigDecimalesRow>();

  return {
    decimalesCantidad: row?.decimales_cantidad ?? 2,
    decimalesMoneda: row?.decimales_moneda ?? 2
  };
}

function resolverFiltroBodega(
  db: AppDatabase,
  idBodega?: number | null
): { idBodega: number | null; nombre: string } {
  if (!idBodega) {
    return { idBodega: null, nombre: 'Todas las bodegas (Consolidado)' };
  }

  const bodega = db
    .prepare('SELECT id, nombre FROM bodegas WHERE id = ?')
    .get<NombreRow>(idBodega);

  if (!bodega) {
    throw new DomainError('NO_ENCONTRADO', 'La bodega seleccionada no existe.');
  }

  return { idBodega: bodega.id, nombre: bodega.nombre };
}

function resolverFiltroCategoria(
  db: AppDatabase,
  idCategoria?: number | null
): { idCategoria: number | null; nombre: string } {
  if (!idCategoria) {
    return { idCategoria: null, nombre: 'Todas las categorías' };
  }

  const categoria = db
    .prepare('SELECT id, nombre FROM categorias WHERE id = ?')
    .get<NombreRow>(idCategoria);

  if (!categoria) {
    throw new DomainError('NO_ENCONTRADO', 'La categoría seleccionada no existe.');
  }

  return { idCategoria: categoria.id, nombre: categoria.nombre };
}

function consultarProductosActivosConStock(
  db: AppDatabase,
  idBodega: number | null,
  idCategoria: number | null
): {
  productos: ProductoReporteRow[];
  stockPorProducto: Map<number, ReturnType<typeof toDecimal>>;
} {
  const productos = idCategoria
    ? db
        .prepare(
          `SELECT
            p.id,
            p.sku,
            p.nombre,
            c.nombre AS categoria_nombre,
            u.abreviatura AS unidad_abreviatura,
            u.permite_decimales,
            p.stock_min,
            p.stock_max,
            p.costo_promedio,
            p.precio_venta
          FROM productos p
          INNER JOIN categorias c ON c.id = p.id_categoria
          INNER JOIN unidades_medida u ON u.id = p.id_unidad
          WHERE p.activo = 1
            AND (c.id = ? OR c.id_padre = ?)
          ORDER BY p.nombre ASC`
        )
        .all<ProductoReporteRow>(idCategoria, idCategoria)
    : db
        .prepare(
          `SELECT
            p.id,
            p.sku,
            p.nombre,
            c.nombre AS categoria_nombre,
            u.abreviatura AS unidad_abreviatura,
            u.permite_decimales,
            p.stock_min,
            p.stock_max,
            p.costo_promedio,
            p.precio_venta
          FROM productos p
          INNER JOIN categorias c ON c.id = p.id_categoria
          INNER JOIN unidades_medida u ON u.id = p.id_unidad
          WHERE p.activo = 1
          ORDER BY p.nombre ASC`
        )
        .all<ProductoReporteRow>();

  const stockRows = idBodega
    ? db
        .prepare(
          `SELECT sb.id_producto, sb.cantidad_actual
          FROM stock_bodega sb
          INNER JOIN productos p ON p.id = sb.id_producto
          WHERE sb.id_bodega = ? AND p.activo = 1`
        )
        .all<StockRow>(idBodega)
    : db
        .prepare(
          `SELECT sb.id_producto, sb.cantidad_actual
          FROM stock_bodega sb
          INNER JOIN bodegas b ON b.id = sb.id_bodega
          INNER JOIN productos p ON p.id = sb.id_producto
          WHERE b.activa = 1 AND p.activo = 1`
        )
        .all<StockRow>();

  const stockPorProducto = new Map<number, ReturnType<typeof toDecimal>>();
  for (const row of stockRows) {
    const prev = stockPorProducto.get(row.id_producto) ?? ZERO;
    stockPorProducto.set(row.id_producto, add(prev, row.cantidad_actual));
  }

  return { productos, stockPorProducto };
}

function formatFechaDisplay(isoDate: string): string {
  const soloFecha = isoDate.slice(0, 10);
  const parts = soloFecha.split('-');
  if (parts.length !== 3) return soloFecha;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function generarReporteInventarioValorizado(
  db: AppDatabase,
  filtro?: ReporteInventarioValorizadoFiltroDTO
): ReporteInventarioValorizadoDTO {
  const { decimalesCantidad, decimalesMoneda } = getDecimales(db);
  const bodega = resolverFiltroBodega(db, filtro?.idBodega);
  const categoria = resolverFiltroCategoria(db, filtro?.idCategoria);

  const { productos, stockPorProducto } = consultarProductosActivosConStock(
    db,
    bodega.idBodega,
    categoria.idCategoria
  );

  const filas: ReporteInventarioValorizadoFilaDTO[] = [];
  let totalUnidadesDec = ZERO;
  let totalCostoDec = ZERO;
  let totalValorVentaDec = ZERO;
  let totalUtilidadDec = ZERO;

  for (const prod of productos) {
    const stockDec = stockPorProducto.get(prod.id) ?? ZERO;
    const costoPromDec = toDecimal(prod.costo_promedio);
    const precioVentaDec = toDecimal(prod.precio_venta);

    const costoTotalDec = mul(stockDec, costoPromDec);
    const valorVentaDec = mul(stockDec, precioVentaDec);
    const utilidadDec = mul(sub(precioVentaDec, costoPromDec), stockDec);

    totalUnidadesDec = add(totalUnidadesDec, stockDec);
    totalCostoDec = add(totalCostoDec, costoTotalDec);
    totalValorVentaDec = add(totalValorVentaDec, valorVentaDec);
    totalUtilidadDec = add(totalUtilidadDec, utilidadDec);

    const decCantProd = prod.permite_decimales === 1 ? decimalesCantidad : 0;

    filas.push({
      idProducto: prod.id,
      sku: prod.sku,
      nombre: prod.nombre,
      categoriaNombre: prod.categoria_nombre,
      unidadAbreviatura: prod.unidad_abreviatura,
      stockActual: formatCantidad(stockDec, decCantProd),
      costoPromedio: formatMoneda(costoPromDec, decimalesMoneda),
      costoTotal: formatMoneda(costoTotalDec, decimalesMoneda),
      precioVenta: formatMoneda(precioVentaDec, decimalesMoneda),
      valorVenta: formatMoneda(valorVentaDec, decimalesMoneda),
      utilidadProyectada: formatMoneda(utilidadDec, decimalesMoneda)
    });
  }

  return {
    bodegaNombre: bodega.nombre,
    categoriaNombre: categoria.nombre,
    filas,
    totales: {
      totalProductos: filas.length,
      totalUnidades: formatCantidad(totalUnidadesDec, decimalesCantidad),
      totalCosto: formatMoneda(totalCostoDec, decimalesMoneda),
      totalValorVenta: formatMoneda(totalValorVentaDec, decimalesMoneda),
      totalUtilidadProyectada: formatMoneda(totalUtilidadDec, decimalesMoneda)
    }
  };
}

export function generarReporteReabastecimiento(
  db: AppDatabase,
  filtro?: ReporteReabastecimientoFiltroDTO
): ReporteReabastecimientoDTO {
  const { decimalesCantidad, decimalesMoneda } = getDecimales(db);
  const bodega = resolverFiltroBodega(db, filtro?.idBodega);
  const categoria = resolverFiltroCategoria(db, filtro?.idCategoria);

  const { productos, stockPorProducto } = consultarProductosActivosConStock(
    db,
    bodega.idBodega,
    categoria.idCategoria
  );

  const filas: ReporteReabastecimientoFilaDTO[] = [];
  let totalUnidadesSugeridasDec = ZERO;
  let totalCostoEstimadoDec = ZERO;

  for (const prod of productos) {
    const stockDec = stockPorProducto.get(prod.id) ?? ZERO;
    const stockMinDec = toDecimal(prod.stock_min);

    // CA-M6-02: exclusivamente productos activos cuyo stock actual está por debajo del stock_min
    if (!stockDec.lt(stockMinDec)) {
      continue;
    }

    const stockMaxDec = toDecimal(prod.stock_max);
    const costoPromDec = toDecimal(prod.costo_promedio);
    const cantidadSugeridaDec = maxDecimal(0, sub(stockMaxDec, stockDec));
    const costoEstimadoDec = mul(cantidadSugeridaDec, costoPromDec);

    totalUnidadesSugeridasDec = add(totalUnidadesSugeridasDec, cantidadSugeridaDec);
    totalCostoEstimadoDec = add(totalCostoEstimadoDec, costoEstimadoDec);

    const decCantProd = prod.permite_decimales === 1 ? decimalesCantidad : 0;

    filas.push({
      idProducto: prod.id,
      sku: prod.sku,
      nombre: prod.nombre,
      categoriaNombre: prod.categoria_nombre,
      unidadAbreviatura: prod.unidad_abreviatura,
      stockActual: formatCantidad(stockDec, decCantProd),
      stockMin: formatCantidad(stockMinDec, decCantProd),
      stockMax: formatCantidad(stockMaxDec, decCantProd),
      cantidadSugerida: formatCantidad(cantidadSugeridaDec, decCantProd),
      costoPromedio: formatMoneda(costoPromDec, decimalesMoneda),
      costoEstimadoPedido: formatMoneda(costoEstimadoDec, decimalesMoneda)
    });
  }

  return {
    bodegaNombre: bodega.nombre,
    categoriaNombre: categoria.nombre,
    filas,
    totales: {
      totalProductos: filas.length,
      totalUnidadesSugeridas: formatCantidad(totalUnidadesSugeridasDec, decimalesCantidad),
      totalCostoEstimado: formatMoneda(totalCostoEstimadoDec, decimalesMoneda)
    }
  };
}

export function generarReporteHistoricoMovimientos(
  db: AppDatabase,
  filtro: ReporteHistoricoFiltroDTO
): ReporteHistoricoMovimientosDTO {
  const fechaDesde = filtro.fechaDesde.slice(0, 10);
  const fechaHasta = filtro.fechaHasta.slice(0, 10);

  if (fechaDesde > fechaHasta) {
    throw new DomainError(
      'VALIDACION',
      'La fecha inicial no puede ser mayor que la fecha final.'
    );
  }

  const { decimalesCantidad, decimalesMoneda } = getDecimales(db);

  // Excluye documentos ANULADO, contra-asientos de ANULACION y traslados internos
  const detalles = db
    .prepare(
      `SELECT
        m.fecha,
        md.direccion,
        md.cantidad,
        md.valor_total,
        c.id AS id_categoria,
        c.nombre AS categoria_nombre,
        t.id AS id_tercero,
        t.nombre AS tercero_nombre
      FROM movimientos_detalle md
      INNER JOIN movimientos m ON m.id = md.id_movimiento
      INNER JOIN productos p ON p.id = md.id_producto
      INNER JOIN categorias c ON c.id = p.id_categoria
      LEFT JOIN terceros t ON t.id = m.id_tercero
      WHERE m.estado = 'ACTIVO'
        AND m.tipo NOT IN ('TRASLADO', 'ANULACION')
        AND substr(m.fecha, 1, 10) >= ?
        AND substr(m.fecha, 1, 10) <= ?
      ORDER BY m.fecha ASC, md.id ASC`
    )
    .all<HistoricoDetalleRow>(fechaDesde, fechaHasta);

  const grupos = new Map<
    string,
    {
      claveGrupo: string;
      etiquetaGrupo: string;
      entradasCant: ReturnType<typeof toDecimal>;
      entradasVal: ReturnType<typeof toDecimal>;
      salidasCant: ReturnType<typeof toDecimal>;
      salidasVal: ReturnType<typeof toDecimal>;
    }
  >();

  let totEntradasCant = ZERO;
  let totEntradasVal = ZERO;
  let totSalidasCant = ZERO;
  let totSalidasVal = ZERO;

  for (const row of detalles) {
    let claveGrupo: string;
    let etiquetaGrupo: string;

    if (filtro.agruparPor === 'FECHA') {
      claveGrupo = row.fecha.slice(0, 10);
      etiquetaGrupo = formatFechaDisplay(claveGrupo);
    } else if (filtro.agruparPor === 'CATEGORIA') {
      claveGrupo = String(row.id_categoria);
      etiquetaGrupo = row.categoria_nombre;
    } else {
      claveGrupo = row.id_tercero !== null ? String(row.id_tercero) : 'SIN_TERCERO';
      etiquetaGrupo = row.tercero_nombre ?? 'Sin tercero asignado';
    }

    let grupo = grupos.get(claveGrupo);
    if (!grupo) {
      grupo = {
        claveGrupo,
        etiquetaGrupo,
        entradasCant: ZERO,
        entradasVal: ZERO,
        salidasCant: ZERO,
        salidasVal: ZERO
      };
      grupos.set(claveGrupo, grupo);
    }

    if (row.direccion === 'ENTRADA') {
      grupo.entradasCant = add(grupo.entradasCant, row.cantidad);
      grupo.entradasVal = add(grupo.entradasVal, row.valor_total);
      totEntradasCant = add(totEntradasCant, row.cantidad);
      totEntradasVal = add(totEntradasVal, row.valor_total);
    } else {
      grupo.salidasCant = add(grupo.salidasCant, row.cantidad);
      grupo.salidasVal = add(grupo.salidasVal, row.valor_total);
      totSalidasCant = add(totSalidasCant, row.cantidad);
      totSalidasVal = add(totSalidasVal, row.valor_total);
    }
  }

  const filasOrdenadas = Array.from(grupos.values()).sort((a, b) => {
    if (filtro.agruparPor === 'FECHA') {
      return a.claveGrupo.localeCompare(b.claveGrupo);
    }
    return a.etiquetaGrupo.localeCompare(b.etiquetaGrupo, 'es');
  });

  const filas: ReporteHistoricoFilaDTO[] = filasOrdenadas.map((g) => {
    const balanceCant = sub(g.entradasCant, g.salidasCant);
    const balanceVal = sub(g.entradasVal, g.salidasVal);

    return {
      claveGrupo: g.claveGrupo,
      etiquetaGrupo: g.etiquetaGrupo,
      entradasCantidad: formatCantidad(g.entradasCant, decimalesCantidad),
      entradasValor: formatMoneda(g.entradasVal, decimalesMoneda),
      salidasCantidad: formatCantidad(g.salidasCant, decimalesCantidad),
      salidasValor: formatMoneda(g.salidasVal, decimalesMoneda),
      balanceCantidad: formatCantidad(balanceCant, decimalesCantidad),
      balanceValor: formatMoneda(balanceVal, decimalesMoneda)
    };
  });

  return {
    fechaDesde,
    fechaHasta,
    agruparPor: filtro.agruparPor,
    filas,
    totales: {
      entradasCantidad: formatCantidad(totEntradasCant, decimalesCantidad),
      entradasValor: formatMoneda(totEntradasVal, decimalesMoneda),
      salidasCantidad: formatCantidad(totSalidasCant, decimalesCantidad),
      salidasValor: formatMoneda(totSalidasVal, decimalesMoneda),
      balanceCantidad: formatCantidad(sub(totEntradasCant, totSalidasCant), decimalesCantidad),
      balanceValor: formatMoneda(sub(totEntradasVal, totSalidasVal), decimalesMoneda)
    }
  };
}
