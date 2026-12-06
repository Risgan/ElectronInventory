import type { EstadoTomaFisica } from '../../../shared/constants/enums';
import type {
  ActualizarConteoTomaInput,
  ConciliacionTomaResult,
  CrearTomaFisicaInput,
  TomaFisicaDetalleDTO,
  TomaFisicaItemDTO,
  TomaFisicaResumenDTO
} from '../../../shared/types/toma-fisica.types';
import { generarConsecutivoTx } from '../../core/consecutivos';
import {
  abs,
  add,
  contarDecimalesSignificativos,
  formatCantidad,
  formatMoneda,
  mul,
  sub,
  toDecimal,
  ZERO
} from '../../core/decimal';
import { DomainError } from '../../core/errors';
import { MotorContable } from '../../core/movimientos-engine';
import type { AppDatabase, SqlParam } from '../../db/connection';

interface ConfigTomaRow {
  decimales_cantidad: number;
  decimales_moneda: number;
}

interface BodegaCheckRow {
  id: number;
  nombre: string;
  activa: number;
}

interface CategoriaCheckRow {
  id: number;
  nombre: string;
}

interface ProductoParaTomaRow {
  id: number;
  costo_promedio: string;
  stock_teorico: string;
}

interface TomaHeaderRow {
  id: number;
  consecutivo: string;
  id_bodega: number;
  bodega_nombre: string;
  id_categoria: number | null;
  categoria_nombre: string | null;
  fecha_inicio: string;
  fecha_cierre: string | null;
  estado: EstadoTomaFisica;
  ocultar_stock_teorico: number;
  observacion: string | null;
  id_movimiento_ajuste_entrada: number | null;
  id_movimiento_ajuste_salida: number | null;
  total_productos: number;
  total_contados: number;
  total_diferencias: number;
}

interface TomaItemRow {
  id: number;
  id_toma_fisica: number;
  id_producto: number;
  producto_sku: string;
  producto_codigo_barras: string | null;
  producto_nombre: string;
  categoria_nombre: string;
  unidad_abreviatura: string;
  permite_decimales: number;
  stock_teorico: string;
  stock_fisico: string | null;
  diferencia: string | null;
  costo_unitario_momento: string;
  valor_diferencia: string | null;
  aprobado: number;
}

interface TomaEstadoRow {
  id: number;
  consecutivo: string;
  estado: EstadoTomaFisica;
  observacion: string | null;
}

interface DetalleUpdateCheckRow {
  id: number;
  id_toma_fisica: number;
  stock_teorico: string;
  costo_unitario_momento: string;
  aprobado: number;
  producto_nombre: string;
  producto_sku: string;
  permite_decimales: number;
}

function obtenerConfig(db: AppDatabase): ConfigTomaRow {
  const row = db
    .prepare('SELECT decimales_cantidad, decimales_moneda FROM configuracion WHERE id = 1')
    .get<ConfigTomaRow>();
  return row ?? { decimales_cantidad: 2, decimales_moneda: 2 };
}

function mapResumenRow(row: TomaHeaderRow): TomaFisicaResumenDTO {
  return {
    id: row.id,
    consecutivo: row.consecutivo,
    idBodega: row.id_bodega,
    bodegaNombre: row.bodega_nombre,
    idCategoria: row.id_categoria,
    categoriaNombre: row.categoria_nombre,
    fechaInicio: row.fecha_inicio,
    fechaCierre: row.fecha_cierre,
    estado: row.estado,
    ocultarStockTeorico: row.ocultar_stock_teorico === 1,
    observacion: row.observacion,
    idMovimientoAjusteEntrada: row.id_movimiento_ajuste_entrada,
    idMovimientoAjusteSalida: row.id_movimiento_ajuste_salida,
    totalProductos: Number(row.total_productos ?? 0),
    totalContados: Number(row.total_contados ?? 0),
    totalDiferencias: Number(row.total_diferencias ?? 0)
  };
}

function obtenerResumenPorId(db: AppDatabase, id: number): TomaFisicaResumenDTO {
  const row = db
    .prepare(
      `SELECT
        tf.id,
        tf.consecutivo,
        tf.id_bodega,
        b.nombre AS bodega_nombre,
        tf.id_categoria,
        c.nombre AS categoria_nombre,
        tf.fecha_inicio,
        tf.fecha_cierre,
        tf.estado,
        tf.ocultar_stock_teorico,
        tf.observacion,
        tf.id_movimiento_ajuste_entrada,
        tf.id_movimiento_ajuste_salida,
        COUNT(d.id) AS total_productos,
        SUM(CASE WHEN d.stock_fisico IS NOT NULL THEN 1 ELSE 0 END) AS total_contados,
        SUM(CASE WHEN d.diferencia IS NOT NULL AND CAST(d.diferencia AS REAL) != 0 THEN 1 ELSE 0 END) AS total_diferencias
      FROM tomas_fisicas tf
      INNER JOIN bodegas b ON b.id = tf.id_bodega
      LEFT JOIN categorias c ON c.id = tf.id_categoria
      LEFT JOIN tomas_fisicas_detalle d ON d.id_toma_fisica = tf.id
      WHERE tf.id = ?
      GROUP BY tf.id`
    )
    .get<TomaHeaderRow>(id);

  if (!row) {
    throw new DomainError('NO_ENCONTRADO', 'La toma física solicitada no existe.');
  }

  return mapResumenRow(row);
}

export function listarTomasFisicas(
  db: AppDatabase,
  filtro?: { estado?: EstadoTomaFisica }
): TomaFisicaResumenDTO[] {
  const whereClauses: string[] = [];
  const params: SqlParam[] = [];

  if (filtro?.estado) {
    whereClauses.push('tf.estado = ?');
    params.push(filtro.estado);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

  const rows = db
    .prepare(
      `SELECT
        tf.id,
        tf.consecutivo,
        tf.id_bodega,
        b.nombre AS bodega_nombre,
        tf.id_categoria,
        c.nombre AS categoria_nombre,
        tf.fecha_inicio,
        tf.fecha_cierre,
        tf.estado,
        tf.ocultar_stock_teorico,
        tf.observacion,
        tf.id_movimiento_ajuste_entrada,
        tf.id_movimiento_ajuste_salida,
        COUNT(d.id) AS total_productos,
        SUM(CASE WHEN d.stock_fisico IS NOT NULL THEN 1 ELSE 0 END) AS total_contados,
        SUM(CASE WHEN d.diferencia IS NOT NULL AND CAST(d.diferencia AS REAL) != 0 THEN 1 ELSE 0 END) AS total_diferencias
      FROM tomas_fisicas tf
      INNER JOIN bodegas b ON b.id = tf.id_bodega
      LEFT JOIN categorias c ON c.id = tf.id_categoria
      LEFT JOIN tomas_fisicas_detalle d ON d.id_toma_fisica = tf.id
      ${whereSql}
      GROUP BY tf.id
      ORDER BY tf.fecha_inicio DESC, tf.id DESC`
    )
    .all<TomaHeaderRow>(...params);

  return rows.map(mapResumenRow);
}

export function obtenerTomaFisica(
  db: AppDatabase,
  id: number
): TomaFisicaDetalleDTO {
  const config = obtenerConfig(db);
  const resumen = obtenerResumenPorId(db, id);

  const itemRows = db
    .prepare(
      `SELECT
        d.id,
        d.id_toma_fisica,
        d.id_producto,
        p.sku AS producto_sku,
        p.codigo_barras AS producto_codigo_barras,
        p.nombre AS producto_nombre,
        c.nombre AS categoria_nombre,
        u.abreviatura AS unidad_abreviatura,
        u.permite_decimales,
        d.stock_teorico,
        d.stock_fisico,
        d.diferencia,
        d.costo_unitario_momento,
        d.valor_diferencia,
        d.aprobado
      FROM tomas_fisicas_detalle d
      INNER JOIN productos p ON p.id = d.id_producto
      INNER JOIN categorias c ON c.id = p.id_categoria
      INNER JOIN unidades_medida u ON u.id = p.id_unidad
      WHERE d.id_toma_fisica = ?
      ORDER BY p.nombre ASC, p.sku ASC`
    )
    .all<TomaItemRow>(id);

  let sobrantesCount = 0;
  let sobrantesValor = ZERO;
  let faltantesCount = 0;
  let faltantesValor = ZERO;
  let netoValor = ZERO;

  const items: TomaFisicaItemDTO[] = itemRows.map((row) => {
    if (row.diferencia !== null && row.valor_diferencia !== null) {
      const diffDec = toDecimal(row.diferencia);
      const valDec = toDecimal(row.valor_diferencia);
      if (diffDec.gt(0)) {
        sobrantesCount += 1;
        sobrantesValor = add(sobrantesValor, valDec);
        netoValor = add(netoValor, valDec);
      } else if (diffDec.lt(0)) {
        faltantesCount += 1;
        faltantesValor = add(faltantesValor, abs(valDec));
        netoValor = add(netoValor, valDec);
      }
    }

    return {
      id: row.id,
      idTomaFisica: row.id_toma_fisica,
      idProducto: row.id_producto,
      productoSku: row.producto_sku,
      productoCodigoBarras: row.producto_codigo_barras,
      productoNombre: row.producto_nombre,
      categoriaNombre: row.categoria_nombre,
      unidadAbreviatura: row.unidad_abreviatura,
      permiteDecimales: row.permite_decimales === 1,
      stockTeorico: row.stock_teorico,
      stockFisico: row.stock_fisico,
      diferencia: row.diferencia,
      costoUnitarioMomento: row.costo_unitario_momento,
      valorDiferencia: row.valor_diferencia,
      aprobado: row.aprobado === 1
    };
  });

  return {
    ...resumen,
    items,
    resumenSobrantes: {
      cantidadItems: sobrantesCount,
      valorTotal: formatMoneda(sobrantesValor, config.decimales_moneda)
    },
    resumenFaltantes: {
      cantidadItems: faltantesCount,
      valorTotal: formatMoneda(faltantesValor, config.decimales_moneda)
    },
    valorNetoDiferencias: formatMoneda(netoValor, config.decimales_moneda)
  };
}

export function crearTomaFisica(
  db: AppDatabase,
  input: CrearTomaFisicaInput
): TomaFisicaDetalleDTO {
  const idNuevaToma = db.transaction((): number => {
    const bodega = db
      .prepare('SELECT id, nombre, activa FROM bodegas WHERE id = ?')
      .get<BodegaCheckRow>(input.idBodega);

    if (!bodega) {
      throw new DomainError('NO_ENCONTRADO', 'La bodega seleccionada no existe.');
    }
    if (bodega.activa !== 1) {
      throw new DomainError(
        'REGLA_NEGOCIO',
        `La bodega "${bodega.nombre}" se encuentra inactiva.`
      );
    }

    if (input.idCategoria != null) {
      const cat = db
        .prepare('SELECT id, nombre FROM categorias WHERE id = ?')
        .get<CategoriaCheckRow>(input.idCategoria);
      if (!cat) {
        throw new DomainError('NO_ENCONTRADO', 'La categoría seleccionada no existe.');
      }
    }

    const productos =
      input.idCategoria != null
        ? db
            .prepare(
              `SELECT
                p.id,
                p.costo_promedio,
                COALESCE(sb.cantidad_actual, '0') AS stock_teorico
              FROM productos p
              INNER JOIN categorias c ON c.id = p.id_categoria
              LEFT JOIN stock_bodega sb
                ON sb.id_producto = p.id AND sb.id_bodega = ?
              WHERE p.activo = 1
                AND (p.id_categoria = ? OR c.id_padre = ?)
              ORDER BY p.nombre ASC, p.sku ASC`
            )
            .all<ProductoParaTomaRow>(input.idBodega, input.idCategoria, input.idCategoria)
        : db
            .prepare(
              `SELECT
                p.id,
                p.costo_promedio,
                COALESCE(sb.cantidad_actual, '0') AS stock_teorico
              FROM productos p
              LEFT JOIN stock_bodega sb
                ON sb.id_producto = p.id AND sb.id_bodega = ?
              WHERE p.activo = 1
              ORDER BY p.nombre ASC, p.sku ASC`
            )
            .all<ProductoParaTomaRow>(input.idBodega);

    if (productos.length === 0) {
      throw new DomainError(
        'REGLA_NEGOCIO',
        'No existen productos activos en el alcance seleccionado para iniciar una toma física.'
      );
    }

    const consecutivo = generarConsecutivoTx(db, 'TOMA_FISICA');
    const fechaInicio = new Date().toISOString();

    const insertToma = db
      .prepare(
        `INSERT INTO tomas_fisicas (
          consecutivo, id_bodega, id_categoria, fecha_inicio,
          fecha_cierre, estado, ocultar_stock_teorico, observacion
        ) VALUES (?, ?, ?, ?, NULL, 'EN_PROGRESO', ?, ?)`
      )
      .run(
        consecutivo,
        input.idBodega,
        input.idCategoria ?? null,
        fechaInicio,
        input.ocultarStockTeorico ? 1 : 0,
        input.observacion?.trim() || null
      );

    const idTomaFisica = insertToma.lastInsertRowid;
    const insertDetStmt = db.prepare(
      `INSERT INTO tomas_fisicas_detalle (
        id_toma_fisica, id_producto, stock_teorico, stock_fisico,
        diferencia, costo_unitario_momento, valor_diferencia, aprobado
      ) VALUES (?, ?, ?, NULL, NULL, ?, NULL, 0)`
    );

    for (const prod of productos) {
      insertDetStmt.run(
        idTomaFisica,
        prod.id,
        prod.stock_teorico,
        prod.costo_promedio
      );
    }

    return idTomaFisica;
  })();

  return obtenerTomaFisica(db, idNuevaToma);
}

export function actualizarConteoToma(
  db: AppDatabase,
  input: ActualizarConteoTomaInput
): TomaFisicaDetalleDTO {
  db.transaction(() => {
    const toma = db
      .prepare('SELECT id, consecutivo, estado, observacion FROM tomas_fisicas WHERE id = ?')
      .get<TomaEstadoRow>(input.idTomaFisica);

    if (!toma) {
      throw new DomainError('NO_ENCONTRADO', 'La toma física especificada no existe.');
    }
    if (toma.estado !== 'EN_PROGRESO') {
      throw new DomainError(
        'ESTADO_INVALIDO',
        `La toma física ${toma.consecutivo} no puede modificarse porque está en estado ${toma.estado}.`
      );
    }

    const config = obtenerConfig(db);
    const selectDetStmt = db.prepare(
      `SELECT
        d.id,
        d.id_toma_fisica,
        d.stock_teorico,
        d.costo_unitario_momento,
        d.aprobado,
        p.nombre AS producto_nombre,
        p.sku AS producto_sku,
        u.permite_decimales
      FROM tomas_fisicas_detalle d
      INNER JOIN productos p ON p.id = d.id_producto
      INNER JOIN unidades_medida u ON u.id = p.id_unidad
      WHERE d.id = ? AND d.id_toma_fisica = ?`
    );

    const updateDetStmt = db.prepare(
      `UPDATE tomas_fisicas_detalle
       SET stock_fisico = ?,
           diferencia = ?,
           valor_diferencia = ?,
           aprobado = ?
       WHERE id = ?`
    );

    for (const item of input.items) {
      const det = selectDetStmt.get<DetalleUpdateCheckRow>(item.idDetalle, input.idTomaFisica);
      if (!det) {
        throw new DomainError(
          'NO_ENCONTRADO',
          `El ítem de conteo #${item.idDetalle} no pertenece a esta toma física.`
        );
      }

      if (item.stockFisico === null || item.stockFisico.trim() === '') {
        updateDetStmt.run(null, null, null, 0, det.id);
        continue;
      }

      const fisicoDec = toDecimal(item.stockFisico);
      if (fisicoDec.lt(0)) {
        throw new DomainError(
          'VALIDACION',
          `El conteo físico para "${det.producto_nombre}" (${det.producto_sku}) debe ser mayor o igual a cero.`
        );
      }

      const decimales = contarDecimalesSignificativos(fisicoDec);
      if (det.permite_decimales === 0 && decimales > 0) {
        throw new DomainError(
          'VALIDACION',
          `El producto "${det.producto_nombre}" (${det.producto_sku}) no admite cantidades decimales.`
        );
      }

      if (det.permite_decimales === 1 && decimales > config.decimales_cantidad) {
        throw new DomainError(
          'VALIDACION',
          `El conteo físico para "${det.producto_nombre}" supera el máximo de ${config.decimales_cantidad} decimales configurados.`
        );
      }

      const diferenciaDec = sub(fisicoDec, det.stock_teorico);
      const valorDiferenciaDec = mul(diferenciaDec, det.costo_unitario_momento);

      const stockFisicoFmt = formatCantidad(fisicoDec, config.decimales_cantidad);
      const diferenciaFmt = formatCantidad(diferenciaDec, config.decimales_cantidad);
      const valorDiferenciaFmt = formatMoneda(valorDiferenciaDec, config.decimales_moneda);
      const aprobadoFlag = item.aprobado !== undefined ? (item.aprobado ? 1 : 0) : 1;

      updateDetStmt.run(
        stockFisicoFmt,
        diferenciaFmt,
        valorDiferenciaFmt,
        aprobadoFlag,
        det.id
      );
    }
  })();

  return obtenerTomaFisica(db, input.idTomaFisica);
}

export function actualizarOcultarTeorico(
  db: AppDatabase,
  input: { idTomaFisica: number; ocultarStockTeorico: boolean }
): { ocultarStockTeorico: boolean } {
  const toma = db
    .prepare('SELECT id, consecutivo, estado, observacion FROM tomas_fisicas WHERE id = ?')
    .get<TomaEstadoRow>(input.idTomaFisica);

  if (!toma) {
    throw new DomainError('NO_ENCONTRADO', 'La toma física especificada no existe.');
  }
  if (toma.estado !== 'EN_PROGRESO') {
    throw new DomainError(
      'ESTADO_INVALIDO',
      `La toma física ${toma.consecutivo} no está en progreso.`
    );
  }

  db.prepare('UPDATE tomas_fisicas SET ocultar_stock_teorico = ? WHERE id = ?').run(
    input.ocultarStockTeorico ? 1 : 0,
    input.idTomaFisica
  );

  return { ocultarStockTeorico: input.ocultarStockTeorico };
}

export function conciliarTomaFisica(
  db: AppDatabase,
  input: { idTomaFisica: number; observacion?: string | null }
): ConciliacionTomaResult {
  return new MotorContable(db).conciliarTomaFisica(input);
}

export function cancelarTomaFisica(
  db: AppDatabase,
  input: { idTomaFisica: number; observacion?: string | null }
): TomaFisicaResumenDTO {
  db.transaction(() => {
    const toma = db
      .prepare('SELECT id, consecutivo, estado, observacion FROM tomas_fisicas WHERE id = ?')
      .get<TomaEstadoRow>(input.idTomaFisica);

    if (!toma) {
      throw new DomainError('NO_ENCONTRADO', 'La toma física especificada no existe.');
    }
    if (toma.estado !== 'EN_PROGRESO') {
      throw new DomainError(
        'ESTADO_INVALIDO',
        `Solo se pueden cancelar tomas físicas en estado EN_PROGRESO.`
      );
    }

    const fechaCierre = new Date().toISOString();
    const nuevaObs = input.observacion?.trim() || toma.observacion;

    db.prepare(
      `UPDATE tomas_fisicas
       SET estado = 'CANCELADA',
           fecha_cierre = ?,
           observacion = ?
       WHERE id = ?`
    ).run(fechaCierre, nuevaObs, toma.id);
  })();

  return obtenerResumenPorId(db, input.idTomaFisica);
}
