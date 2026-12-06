import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { dialog } from 'electron';
import type {
  ActualizarProductoInput,
  CrearProductoInput,
  ListarProductosFiltro,
  ProductoBusquedaRapidaDTO,
  ProductoDetalleDTO,
  ProductoListadoDTO
} from '../../../shared/types/maestros.types';
import { add, formatCosto, normalizeZero, toDecimal, ZERO } from '../../core/decimal';
import { DomainError } from '../../core/errors';
import type { AppDatabase, SqlParam } from '../../db/connection';
import { ensureAppDirectories, getAppPaths } from '../../db/paths';

interface ProductoRow {
  id: number;
  sku: string;
  codigo_barras: string | null;
  nombre: string;
  descripcion: string | null;
  marca: string | null;
  imagen_path: string | null;
  id_categoria: number;
  categoria_nombre: string;
  id_unidad: number;
  unidad_nombre: string;
  unidad_abreviatura: string;
  permite_decimales: number;
  stock_min: string;
  stock_max: string;
  costo_promedio: string;
  precio_venta: string;
  tiene_movimientos: number;
  activo: number;
  creado_en: string;
  actualizado_en: string;
}

interface StockPorProductoRow {
  id_producto: number;
  cantidad_actual: string;
}

const SELECT_PRODUCTOS_BASE = `
  SELECT
    p.id,
    p.sku,
    p.codigo_barras,
    p.nombre,
    p.descripcion,
    p.marca,
    p.imagen_path,
    p.id_categoria,
    CASE
      WHEN cp.nombre IS NOT NULL THEN cp.nombre || ' / ' || c.nombre
      ELSE c.nombre
    END AS categoria_nombre,
    p.id_unidad,
    u.nombre AS unidad_nombre,
    u.abreviatura AS unidad_abreviatura,
    u.permite_decimales,
    p.stock_min,
    p.stock_max,
    p.costo_promedio,
    p.precio_venta,
    EXISTS (
      SELECT 1 FROM movimientos_detalle md WHERE md.id_producto = p.id
    ) AS tiene_movimientos,
    p.activo,
    p.creado_en,
    p.actualizado_en
  FROM productos p
  INNER JOIN categorias c ON c.id = p.id_categoria
  LEFT JOIN categorias cp ON cp.id = c.id_padre
  INNER JOIN unidades_medida u ON u.id = p.id_unidad
`;

function calcularStocksGlobales(db: AppDatabase, idsProductos?: number[]): Map<number, string> {
  const map = new Map<number, ReturnType<typeof toDecimal>>();

  let rows: StockPorProductoRow[];
  if (idsProductos && idsProductos.length > 0) {
    const placeholders = idsProductos.map(() => '?').join(', ');
    rows = db
      .prepare(
        `SELECT sb.id_producto, sb.cantidad_actual
        FROM stock_bodega sb
        WHERE sb.id_producto IN (${placeholders})`
      )
      .all<StockPorProductoRow>(...idsProductos);
  } else {
    rows = db
      .prepare('SELECT id_producto, cantidad_actual FROM stock_bodega')
      .all<StockPorProductoRow>();
  }

  for (const row of rows) {
    const prev = map.get(row.id_producto) ?? ZERO;
    map.set(row.id_producto, add(prev, row.cantidad_actual));
  }

  const result = new Map<number, string>();
  for (const [idProducto, total] of map.entries()) {
    result.set(idProducto, normalizeZero(total).toFixed());
  }
  return result;
}

function mapProductoRow(row: ProductoRow, stockGlobal: string): ProductoListadoDTO {
  return {
    id: row.id,
    sku: row.sku,
    codigoBarras: row.codigo_barras,
    nombre: row.nombre,
    descripcion: row.descripcion,
    marca: row.marca,
    imagenPath: row.imagen_path,
    idCategoria: row.id_categoria,
    categoriaNombre: row.categoria_nombre,
    idUnidad: row.id_unidad,
    unidadNombre: row.unidad_nombre,
    unidadAbreviatura: row.unidad_abreviatura,
    permiteDecimales: row.permite_decimales === 1,
    stockMin: row.stock_min,
    stockMax: row.stock_max,
    costoPromedio: row.costo_promedio,
    precioVenta: row.precio_venta,
    stockGlobal,
    tieneMovimientos: row.tiene_movimientos === 1,
    activo: row.activo === 1,
    creadoEn: row.creado_en,
    actualizadoEn: row.actualizado_en
  };
}

function obtenerProductoListadoPorId(db: AppDatabase, id: number): ProductoListadoDTO {
  const row = db.prepare(`${SELECT_PRODUCTOS_BASE} WHERE p.id = ?`).get<ProductoRow>(id);
  if (!row) {
    throw new DomainError('NO_ENCONTRADO', 'El producto solicitado no existe.');
  }
  const stocks = calcularStocksGlobales(db, [id]);
  return mapProductoRow(row, stocks.get(id) ?? '0');
}

function validarCategoriaYUnidad(
  db: AppDatabase,
  idCategoria: number,
  idUnidad: number,
  permitirInactivosDe?: { idCategoria: number; idUnidad: number }
): void {
  const cat = db
    .prepare('SELECT id, activa FROM categorias WHERE id = ?')
    .get<{ id: number; activa: number }>(idCategoria);

  if (!cat) {
    throw new DomainError('NO_ENCONTRADO', 'La categoría seleccionada no existe.', [
      { campo: 'idCategoria', mensaje: 'Categoría no encontrada.' }
    ]);
  }
  if (cat.activa !== 1 && permitirInactivosDe?.idCategoria !== idCategoria) {
    throw new DomainError(
      'REGLA_NEGOCIO',
      'La categoría seleccionada está inactiva. Seleccione una categoría activa.',
      [{ campo: 'idCategoria', mensaje: 'La categoría seleccionada está inactiva.' }]
    );
  }

  const uni = db
    .prepare('SELECT id, activa FROM unidades_medida WHERE id = ?')
    .get<{ id: number; activa: number }>(idUnidad);

  if (!uni) {
    throw new DomainError('NO_ENCONTRADO', 'La unidad de medida seleccionada no existe.', [
      { campo: 'idUnidad', mensaje: 'Unidad de medida no encontrada.' }
    ]);
  }
  if (uni.activa !== 1 && permitirInactivosDe?.idUnidad !== idUnidad) {
    throw new DomainError(
      'REGLA_NEGOCIO',
      'La unidad de medida seleccionada está inactiva. Seleccione una unidad activa.',
      [{ campo: 'idUnidad', mensaje: 'La unidad seleccionada está inactiva.' }]
    );
  }
}

function validarLimitesStock(stockMinStr: string, stockMaxStr: string): {
  stockMin: string;
  stockMax: string;
} {
  const minDec = normalizeZero(toDecimal(stockMinStr));
  const maxDec = normalizeZero(toDecimal(stockMaxStr));

  if (minDec.lt(0)) {
    throw new DomainError('VALIDACION', 'El stock mínimo debe ser mayor o igual a cero.', [
      { campo: 'stockMin', mensaje: 'Debe ser mayor o igual a cero.' }
    ]);
  }
  if (maxDec.lt(0)) {
    throw new DomainError('VALIDACION', 'El stock máximo debe ser mayor o igual a cero.', [
      { campo: 'stockMax', mensaje: 'Debe ser mayor o igual a cero.' }
    ]);
  }
  if (maxDec.gt(0) && maxDec.lt(minDec)) {
    throw new DomainError(
      'VALIDACION',
      'El stock máximo debe ser 0 o mayor o igual al stock mínimo.',
      [{ campo: 'stockMax', mensaje: 'Debe ser 0 o mayor o igual al stock mínimo.' }]
    );
  }

  return {
    stockMin: minDec.toFixed(),
    stockMax: maxDec.toFixed()
  };
}

export function listarProductos(
  db: AppDatabase,
  filtro?: ListarProductosFiltro
): ProductoListadoDTO[] {
  const condiciones: string[] = [];
  const params: SqlParam[] = [];

  if (filtro?.soloActivos === true) {
    condiciones.push('p.activo = 1');
  } else if (filtro?.soloActivos === false) {
    condiciones.push('p.activo = 0');
  }

  if (filtro?.idCategoria) {
    condiciones.push('(p.id_categoria = ? OR c.id_padre = ?)');
    params.push(filtro.idCategoria, filtro.idCategoria);
  }

  if (filtro?.busqueda && filtro.busqueda.trim().length > 0) {
    const like = `%${filtro.busqueda.trim()}%`;
    condiciones.push(
      '(p.sku LIKE ? COLLATE NOCASE OR p.nombre LIKE ? COLLATE NOCASE OR COALESCE(p.codigo_barras, \'\') LIKE ? COLLATE NOCASE OR COALESCE(p.marca, \'\') LIKE ? COLLATE NOCASE)'
    );
    params.push(like, like, like, like);
  }

  const whereClause = condiciones.length > 0 ? `WHERE ${condiciones.join(' AND ')}` : '';
  const rows = db
    .prepare(
      `${SELECT_PRODUCTOS_BASE}
      ${whereClause}
      ORDER BY p.nombre COLLATE NOCASE ASC, p.sku COLLATE NOCASE ASC`
    )
    .all<ProductoRow>(...params);

  if (rows.length === 0) {
    return [];
  }

  const stocks = calcularStocksGlobales(
    db,
    rows.map((r) => r.id)
  );

  return rows.map((row) => mapProductoRow(row, stocks.get(row.id) ?? '0'));
}

export function obtenerProducto(db: AppDatabase, id: number): ProductoDetalleDTO {
  const base = obtenerProductoListadoPorId(db, id);

  const stockRows = db
    .prepare(
      `SELECT
        b.id AS id_bodega,
        b.nombre AS bodega_nombre,
        COALESCE(sb.cantidad_actual, '0') AS cantidad_actual
      FROM bodegas b
      LEFT JOIN stock_bodega sb
        ON sb.id_bodega = b.id AND sb.id_producto = ?
      WHERE b.activa = 1 OR (sb.cantidad_actual IS NOT NULL AND CAST(sb.cantidad_actual AS REAL) != 0)
      ORDER BY b.es_principal DESC, b.nombre COLLATE NOCASE ASC`
    )
    .all<{ id_bodega: number; bodega_nombre: string; cantidad_actual: string }>(id);

  return {
    ...base,
    stockPorBodega: stockRows.map((s) => ({
      idBodega: s.id_bodega,
      bodegaNombre: s.bodega_nombre,
      cantidadActual: normalizeZero(toDecimal(s.cantidad_actual)).toFixed()
    }))
  };
}

export function buscarRapidoProductos(
  db: AppDatabase,
  input: { termino: string; idBodega?: number }
): ProductoBusquedaRapidaDTO[] {
  const termino = input.termino.trim();
  if (!termino) {
    return [];
  }

  const like = `%${termino}%`;
  const rows = db
    .prepare(
      `SELECT
        p.id,
        p.sku,
        p.codigo_barras,
        p.nombre,
        u.abreviatura AS unidad_abreviatura,
        u.permite_decimales,
        p.costo_promedio,
        p.precio_venta,
        CASE
          WHEN LOWER(COALESCE(p.codigo_barras, '')) = LOWER(?) OR LOWER(p.sku) = LOWER(?) THEN 1
          ELSE 0
        END AS coincidencia_exacta
      FROM productos p
      INNER JOIN unidades_medida u ON u.id = p.id_unidad
      WHERE p.activo = 1
        AND (
          LOWER(COALESCE(p.codigo_barras, '')) = LOWER(?)
          OR LOWER(p.sku) = LOWER(?)
          OR p.sku LIKE ? COLLATE NOCASE
          OR COALESCE(p.codigo_barras, '') LIKE ? COLLATE NOCASE
          OR p.nombre LIKE ? COLLATE NOCASE
        )
      ORDER BY coincidencia_exacta DESC, p.nombre COLLATE NOCASE ASC
      LIMIT 25`
    )
    .all<{
      id: number;
      sku: string;
      codigo_barras: string | null;
      nombre: string;
      unidad_abreviatura: string;
      permite_decimales: number;
      costo_promedio: string;
      precio_venta: string;
      coincidencia_exacta: number;
    }>(termino, termino, termino, termino, like, like, like);

  if (rows.length === 0) {
    return [];
  }

  const ids = rows.map((r) => r.id);
  let stockMap: Map<number, string>;

  if (input.idBodega !== undefined) {
    stockMap = new Map<number, string>();
    const placeholders = ids.map(() => '?').join(', ');
    const bodegaStocks = db
      .prepare(
        `SELECT id_producto, cantidad_actual
        FROM stock_bodega
        WHERE id_bodega = ? AND id_producto IN (${placeholders})`
      )
      .all<StockPorProductoRow>(input.idBodega, ...ids);

    for (const s of bodegaStocks) {
      stockMap.set(s.id_producto, normalizeZero(toDecimal(s.cantidad_actual)).toFixed());
    }
  } else {
    stockMap = calcularStocksGlobales(db, ids);
  }

  return rows.map((r) => ({
    id: r.id,
    sku: r.sku,
    codigoBarras: r.codigo_barras,
    nombre: r.nombre,
    unidadAbreviatura: r.unidad_abreviatura,
    permiteDecimales: r.permite_decimales === 1,
    costoPromedio: r.costo_promedio,
    precioVenta: r.precio_venta,
    stockDisponible: stockMap.get(r.id) ?? '0',
    coincidenciaExacta: r.coincidencia_exacta === 1
  }));
}

export function crearProducto(db: AppDatabase, input: CrearProductoInput): ProductoListadoDTO {
  validarCategoriaYUnidad(db, input.idCategoria, input.idUnidad);
  const { stockMin, stockMax } = validarLimitesStock(input.stockMin, input.stockMax);
  const costoPromedio = formatCosto(input.costoPromedio ?? '0');
  const precioVenta = formatCosto(input.precioVenta);

  const res = db
    .prepare(
      `INSERT INTO productos (
        sku,
        codigo_barras,
        nombre,
        descripcion,
        marca,
        imagen_path,
        id_categoria,
        id_unidad,
        stock_min,
        stock_max,
        costo_promedio,
        precio_venta,
        activo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
    )
    .run(
      input.sku.trim(),
      input.codigoBarras ?? null,
      input.nombre.trim(),
      input.descripcion ?? null,
      input.marca ?? null,
      input.imagenPath ?? null,
      input.idCategoria,
      input.idUnidad,
      stockMin,
      stockMax,
      costoPromedio,
      precioVenta
    );

  return obtenerProductoListadoPorId(db, res.lastInsertRowid);
}

export function actualizarProducto(
  db: AppDatabase,
  input: ActualizarProductoInput
): ProductoListadoDTO {
  const actual = db
    .prepare(
      `SELECT id, id_categoria, id_unidad, costo_promedio
      FROM productos
      WHERE id = ?`
    )
    .get<{
      id: number;
      id_categoria: number;
      id_unidad: number;
      costo_promedio: string;
    }>(input.id);

  if (!actual) {
    throw new DomainError('NO_ENCONTRADO', 'El producto que intenta editar no existe.');
  }

  validarCategoriaYUnidad(db, input.idCategoria, input.idUnidad, {
    idCategoria: actual.id_categoria,
    idUnidad: actual.id_unidad
  });

  const { stockMin, stockMax } = validarLimitesStock(input.stockMin, input.stockMax);
  const precioVenta = formatCosto(input.precioVenta);

  const tieneMovimientos = Boolean(
    db
      .prepare('SELECT 1 AS existe FROM movimientos_detalle WHERE id_producto = ? LIMIT 1')
      .get<{ existe: number }>(input.id)
  );

  // Integridad contable: si ya existen movimientos, el costo promedio queda bloqueado en solo lectura
  let costoPromedioFinal = actual.costo_promedio;
  if (!tieneMovimientos && input.costoPromedio !== undefined) {
    costoPromedioFinal = formatCosto(input.costoPromedio);
  }

  db.prepare(
    `UPDATE productos
    SET
      sku = ?,
      codigo_barras = ?,
      nombre = ?,
      descripcion = ?,
      marca = ?,
      imagen_path = ?,
      id_categoria = ?,
      id_unidad = ?,
      stock_min = ?,
      stock_max = ?,
      costo_promedio = ?,
      precio_venta = ?,
      actualizado_en = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    WHERE id = ?`
  ).run(
    input.sku.trim(),
    input.codigoBarras ?? null,
    input.nombre.trim(),
    input.descripcion ?? null,
    input.marca ?? null,
    input.imagenPath ?? null,
    input.idCategoria,
    input.idUnidad,
    stockMin,
    stockMax,
    costoPromedioFinal,
    precioVenta,
    input.id
  );

  return obtenerProductoListadoPorId(db, input.id);
}

export function cambiarEstadoProducto(
  db: AppDatabase,
  input: { id: number; activo: boolean }
): ProductoListadoDTO {
  const existe = db
    .prepare('SELECT id FROM productos WHERE id = ?')
    .get<{ id: number }>(input.id);

  if (!existe) {
    throw new DomainError('NO_ENCONTRADO', 'El producto solicitado no existe.');
  }

  db.prepare(
    `UPDATE productos
    SET activo = ?, actualizado_en = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    WHERE id = ?`
  ).run(input.activo ? 1 : 0, input.id);

  return obtenerProductoListadoPorId(db, input.id);
}

export function eliminarProducto(db: AppDatabase, id: number): { eliminado: true } {
  const existe = db.prepare('SELECT id FROM productos WHERE id = ?').get<{ id: number }>(id);
  if (!existe) {
    throw new DomainError('NO_ENCONTRADO', 'El producto que intenta eliminar no existe.');
  }

  const tieneMovimientos = db
    .prepare('SELECT 1 AS existe FROM movimientos_detalle WHERE id_producto = ? LIMIT 1')
    .get<{ existe: number }>(id);

  if (tieneMovimientos) {
    throw new DomainError(
      'INTEGRIDAD_REFERENCIAL',
      'No se puede eliminar este producto porque tiene movimientos registrados en su historial. Desactívelo en su lugar.'
    );
  }

  const tieneTomas = db
    .prepare('SELECT 1 AS existe FROM tomas_fisicas_detalle WHERE id_producto = ? LIMIT 1')
    .get<{ existe: number }>(id);

  if (tieneTomas) {
    throw new DomainError(
      'INTEGRIDAD_REFERENCIAL',
      'No se puede eliminar este producto porque participa en tomas físicas registradas. Desactívelo en su lugar.'
    );
  }

  const stocks = db
    .prepare('SELECT cantidad_actual FROM stock_bodega WHERE id_producto = ?')
    .all<{ cantidad_actual: string }>(id);

  const tieneStockNoCero = stocks.some((s) => !toDecimal(s.cantidad_actual).isZero());
  if (tieneStockNoCero) {
    throw new DomainError(
      'INTEGRIDAD_REFERENCIAL',
      'No se puede eliminar este producto porque aún tiene existencias en bodega. Desactívelo en su lugar.'
    );
  }

  const tx = db.transaction(() => {
    db.prepare('DELETE FROM stock_bodega WHERE id_producto = ?').run(id);
    db.prepare('DELETE FROM productos WHERE id = ?').run(id);
  });
  tx();

  return { eliminado: true };
}

export async function seleccionarImagenProducto(): Promise<{ rutaRelativa: string } | null> {
  const result = await dialog.showOpenDialog({
    title: 'Seleccionar fotografía del producto',
    properties: ['openFile'],
    filters: [
      {
        name: 'Imágenes',
        extensions: ['png', 'jpg', 'jpeg', 'webp']
      }
    ]
  });

  if (result.canceled || result.filePaths.length === 0) {
    return null;
  }

  const sourcePath = result.filePaths[0];
  const ext = path.extname(sourcePath).toLowerCase() || '.png';
  const allowedExts = new Set(['.png', '.jpg', '.jpeg', '.webp']);
  if (!allowedExts.has(ext)) {
    throw new DomainError(
      'ARCHIVO_INVALIDO',
      'Formato de imagen no soportado. Use archivos PNG, JPG, JPEG o WEBP.'
    );
  }

  const paths = getAppPaths();
  ensureAppDirectories(paths);

  const fileName = `prod-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
  const destPath = path.join(paths.productosMediaDir, fileName);
  fs.copyFileSync(sourcePath, destPath);

  return {
    rutaRelativa: `productos/${fileName}`
  };
}
