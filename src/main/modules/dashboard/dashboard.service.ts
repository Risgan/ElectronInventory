import type { DashboardResumenDTO } from '../../../shared/types/dashboard.types';
import {
  ZERO,
  add,
  formatCantidad,
  formatMoneda,
  mul,
  toDecimal
} from '../../core/decimal';
import type { AppDatabase } from '../../db/connection';

interface ConfigDecimalesRow {
  decimales_cantidad: number;
  decimales_moneda: number;
}

interface ProductoActivoRow {
  id: number;
  sku: string;
  nombre: string;
  unidad_abreviatura: string;
  permite_decimales: number;
  stock_min: string;
  costo_promedio: string;
  precio_venta: string;
}

interface StockBodegaActivoRow {
  id_producto: number;
  cantidad_actual: string;
}

interface SalidaMesRow {
  id_producto: number;
  sku: string;
  nombre: string;
  unidad_abreviatura: string;
  permite_decimales: number;
  cantidad: string;
  valor_total: string;
}

interface UltimoMovimientoRow {
  id_producto: number;
  ultima_fecha: string | null;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function getRangoMesCalendarioVigente(ahora: Date): { inicioMes: string; finMes: string } {
  const year = ahora.getFullYear();
  const month = ahora.getMonth() + 1;
  const inicioMes = `${year}-${pad2(month)}-01`;
  const lastDay = new Date(year, month, 0).getDate();
  const finMes = `${year}-${pad2(month)}-${pad2(lastDay)}`;
  return { inicioMes, finMes };
}

function getFechaCorteSinMovimiento(ahora: Date, dias: 60 | 90): string {
  const corte = new Date(ahora.getTime() - dias * 24 * 60 * 60 * 1000);
  return `${corte.getFullYear()}-${pad2(corte.getMonth() + 1)}-${pad2(corte.getDate())}`;
}

export function obtenerResumenDashboard(
  db: AppDatabase,
  input?: { diasSinMovimiento?: 60 | 90 }
): DashboardResumenDTO {
  const diasSinMovimiento: 60 | 90 = input?.diasSinMovimiento ?? 60;

  const configRow = db
    .prepare('SELECT decimales_cantidad, decimales_moneda FROM configuracion WHERE id = 1')
    .get<ConfigDecimalesRow>();

  const decimalesCantidad = configRow?.decimales_cantidad ?? 2;
  const decimalesMoneda = configRow?.decimales_moneda ?? 2;

  // 1. Productos activos con su unidad de medida
  const productosActivos = db
    .prepare(
      `SELECT
        p.id,
        p.sku,
        p.nombre,
        u.abreviatura AS unidad_abreviatura,
        u.permite_decimales,
        p.stock_min,
        p.costo_promedio,
        p.precio_venta
      FROM productos p
      INNER JOIN unidades_medida u ON u.id = p.id_unidad
      WHERE p.activo = 1
      ORDER BY p.nombre ASC`
    )
    .all<ProductoActivoRow>();

  // 2. Existencias en bodegas activas (agregadas con decimal.js para evitar punto flotante)
  const stockRows = db
    .prepare(
      `SELECT sb.id_producto, sb.cantidad_actual
      FROM stock_bodega sb
      INNER JOIN bodegas b ON b.id = sb.id_bodega
      INNER JOIN productos p ON p.id = sb.id_producto
      WHERE b.activa = 1 AND p.activo = 1`
    )
    .all<StockBodegaActivoRow>();

  const stockPorProducto = new Map<number, ReturnType<typeof toDecimal>>();
  for (const row of stockRows) {
    const actual = stockPorProducto.get(row.id_producto) ?? ZERO;
    stockPorProducto.set(row.id_producto, add(actual, row.cantidad_actual));
  }

  // 3. KPIs y Semáforo de alertas
  let totalUnidadesDec = ZERO;
  let valorTotalCostoDec = ZERO;
  let valorPotencialVentaDec = ZERO;

  const agotadosRaw: Array<{
    item: DashboardResumenDTO['agotados'][number];
    stockDec: ReturnType<typeof toDecimal>;
  }> = [];

  const puntoReordenRaw: Array<{
    item: DashboardResumenDTO['puntoReorden'][number];
    stockDec: ReturnType<typeof toDecimal>;
  }> = [];

  for (const prod of productosActivos) {
    const stockDec = stockPorProducto.get(prod.id) ?? ZERO;
    const stockMinDec = toDecimal(prod.stock_min);
    const costoPromDec = toDecimal(prod.costo_promedio);
    const precioVentaDec = toDecimal(prod.precio_venta);
    const decCantProd = prod.permite_decimales === 1 ? decimalesCantidad : 0;

    totalUnidadesDec = add(totalUnidadesDec, stockDec);
    valorTotalCostoDec = add(valorTotalCostoDec, mul(stockDec, costoPromDec));
    valorPotencialVentaDec = add(valorPotencialVentaDec, mul(stockDec, precioVentaDec));

    if (stockDec.lte(0)) {
      agotadosRaw.push({
        stockDec,
        item: {
          idProducto: prod.id,
          sku: prod.sku,
          nombre: prod.nombre,
          unidadAbreviatura: prod.unidad_abreviatura,
          stockActual: formatCantidad(stockDec, decCantProd),
          stockMin: formatCantidad(stockMinDec, decCantProd)
        }
      });
    } else if (stockMinDec.gt(0) && stockDec.lte(stockMinDec)) {
      puntoReordenRaw.push({
        stockDec,
        item: {
          idProducto: prod.id,
          sku: prod.sku,
          nombre: prod.nombre,
          unidadAbreviatura: prod.unidad_abreviatura,
          stockActual: formatCantidad(stockDec, decCantProd),
          stockMin: formatCantidad(stockMinDec, decCantProd)
        }
      });
    }
  }

  agotadosRaw.sort((a, b) => {
    const cmp = a.stockDec.comparedTo(b.stockDec);
    return cmp !== 0 ? cmp : a.item.nombre.localeCompare(b.item.nombre, 'es');
  });

  puntoReordenRaw.sort((a, b) => {
    const cmp = a.stockDec.comparedTo(b.stockDec);
    return cmp !== 0 ? cmp : a.item.nombre.localeCompare(b.item.nombre, 'es');
  });

  // 4. Top 5 de rotación del mes calendario vigente (excluye anulados, anulaciones y traslados)
  const ahora = new Date();
  const { inicioMes, finMes } = getRangoMesCalendarioVigente(ahora);

  const salidasMesRows = db
    .prepare(
      `SELECT
        md.id_producto,
        p.sku,
        p.nombre,
        u.abreviatura AS unidad_abreviatura,
        u.permite_decimales,
        md.cantidad,
        md.valor_total
      FROM movimientos_detalle md
      INNER JOIN movimientos m ON m.id = md.id_movimiento
      INNER JOIN productos p ON p.id = md.id_producto
      INNER JOIN unidades_medida u ON u.id = p.id_unidad
      WHERE m.estado = 'ACTIVO'
        AND m.tipo IN ('SALIDA', 'AJUSTE_SALIDA')
        AND md.direccion = 'SALIDA'
        AND substr(m.fecha, 1, 10) >= ?
        AND substr(m.fecha, 1, 10) <= ?`
    )
    .all<SalidaMesRow>(inicioMes, finMes);

  const rotacionMap = new Map<
    number,
    {
      idProducto: number;
      sku: string;
      nombre: string;
      unidadAbreviatura: string;
      permiteDecimales: boolean;
      cantidadDec: ReturnType<typeof toDecimal>;
      valorDec: ReturnType<typeof toDecimal>;
    }
  >();

  for (const row of salidasMesRows) {
    const prev = rotacionMap.get(row.id_producto);
    if (prev) {
      prev.cantidadDec = add(prev.cantidadDec, row.cantidad);
      prev.valorDec = add(prev.valorDec, row.valor_total);
    } else {
      rotacionMap.set(row.id_producto, {
        idProducto: row.id_producto,
        sku: row.sku,
        nombre: row.nombre,
        unidadAbreviatura: row.unidad_abreviatura,
        permiteDecimales: row.permite_decimales === 1,
        cantidadDec: toDecimal(row.cantidad),
        valorDec: toDecimal(row.valor_total)
      });
    }
  }

  const topRotacionMes = Array.from(rotacionMap.values())
    .sort((a, b) => {
      const cmpQty = b.cantidadDec.comparedTo(a.cantidadDec);
      if (cmpQty !== 0) return cmpQty;
      const cmpVal = b.valorDec.comparedTo(a.valorDec);
      if (cmpVal !== 0) return cmpVal;
      return a.nombre.localeCompare(b.nombre, 'es');
    })
    .slice(0, 5)
    .map((entry) => ({
      idProducto: entry.idProducto,
      sku: entry.sku,
      nombre: entry.nombre,
      unidadAbreviatura: entry.unidadAbreviatura,
      cantidadSalidaMes: formatCantidad(
        entry.cantidadDec,
        entry.permiteDecimales ? decimalesCantidad : 0
      ),
      valorSalidaMes: formatMoneda(entry.valorDec, decimalesMoneda)
    }));

  // 5. Productos activos sin movimiento en los últimos 60 / 90 días
  const fechaCorte = getFechaCorteSinMovimiento(ahora, diasSinMovimiento);

  const ultimosMovRows = db
    .prepare(
      `SELECT
        md.id_producto,
        MAX(m.fecha) AS ultima_fecha
      FROM movimientos_detalle md
      INNER JOIN movimientos m ON m.id = md.id_movimiento
      WHERE m.estado = 'ACTIVO'
        AND m.tipo != 'ANULACION'
      GROUP BY md.id_producto`
    )
    .all<UltimoMovimientoRow>();

  const ultimoMovPorProducto = new Map<number, string | null>();
  for (const row of ultimosMovRows) {
    ultimoMovPorProducto.set(row.id_producto, row.ultima_fecha);
  }

  const sinMovimiento: DashboardResumenDTO['sinMovimiento'] = [];

  for (const prod of productosActivos) {
    const ultimaFecha = ultimoMovPorProducto.get(prod.id) ?? null;
    const fechaSoloDia = ultimaFecha ? ultimaFecha.slice(0, 10) : null;

    if (fechaSoloDia === null || fechaSoloDia < fechaCorte) {
      const stockDec = stockPorProducto.get(prod.id) ?? ZERO;
      const decCantProd = prod.permite_decimales === 1 ? decimalesCantidad : 0;

      sinMovimiento.push({
        idProducto: prod.id,
        sku: prod.sku,
        nombre: prod.nombre,
        unidadAbreviatura: prod.unidad_abreviatura,
        stockActual: formatCantidad(stockDec, decCantProd),
        ultimoMovimientoFecha: ultimaFecha
      });
    }
  }

  sinMovimiento.sort((a, b) => {
    if (a.ultimoMovimientoFecha === null && b.ultimoMovimientoFecha !== null) return -1;
    if (a.ultimoMovimientoFecha !== null && b.ultimoMovimientoFecha === null) return 1;
    if (a.ultimoMovimientoFecha && b.ultimoMovimientoFecha) {
      const cmp = a.ultimoMovimientoFecha.localeCompare(b.ultimoMovimientoFecha);
      if (cmp !== 0) return cmp;
    }
    return a.nombre.localeCompare(b.nombre, 'es');
  });

  return {
    kpis: {
      totalReferenciasActivas: productosActivos.length,
      totalUnidadesFisicas: formatCantidad(totalUnidadesDec, decimalesCantidad),
      valorTotalCosto: formatMoneda(valorTotalCostoDec, decimalesMoneda),
      valorPotencialVenta: formatMoneda(valorPotencialVentaDec, decimalesMoneda)
    },
    agotados: agotadosRaw.map((entry) => entry.item),
    puntoReorden: puntoReordenRaw.map((entry) => entry.item),
    topRotacionMes,
    sinMovimiento,
    diasSinMovimiento
  };
}
