import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import {
  COLOR_EMPRESA_DEFAULT_ID,
  PALETA_COLORES_EMPRESA
} from '../../../shared/constants/paleta-colores';
import type { TipoTercero } from '../../../shared/constants/enums';
import type {
  ArchivoExcelResult,
  EntidadExcel,
  ErrorFilaImportacion,
  ImportarExcelResult,
  ResumenHojaImportacion
} from '../../../shared/types/importacion.types';
import { toDecimal } from '../../core/decimal';
import { DomainError } from '../../core/errors';
import { MotorContable } from '../../core/movimientos-engine';
import type { AppDatabase } from '../../db/connection';
import {
  actualizarEmpresa,
  crearEmpresa,
  listarEmpresas
} from '../empresas/empresas.service';
import {
  actualizarBodega,
  crearBodega,
  listarBodegas
} from '../maestros/bodegas.service';
import { crearCategoria, listarCategorias } from '../maestros/categorias.service';
import {
  actualizarProducto,
  crearProducto,
  listarProductos
} from '../maestros/productos.service';
import {
  actualizarTercero,
  crearTercero,
  listarTerceros
} from '../maestros/terceros.service';
import { crearUnidad, listarUnidades } from '../maestros/unidades.service';

const COLOR_IDS_VALIDOS = new Set<string>(PALETA_COLORES_EMPRESA.map((c) => c.id));

interface SheetColumnDef {
  key: string;
  header: string;
  width: number;
}

const SHEET_NAMES: Record<Exclude<EntidadExcel, 'todo'>, string> = {
  empresas: 'Empresas',
  categorias: 'Categorias',
  unidades: 'Unidades',
  bodegas: 'Bodegas',
  terceros: 'Terceros',
  productos: 'Productos',
  inventario: 'Inventario_Inicial'
};

const COLUMNS_BY_ENTIDAD: Record<Exclude<EntidadExcel, 'todo'>, SheetColumnDef[]> = {
  empresas: [
    { key: 'nombre', header: 'nombre', width: 32 },
    { key: 'nit', header: 'nit', width: 20 },
    { key: 'color_id', header: 'color_id', width: 20 }
  ],
  categorias: [
    { key: 'nombre', header: 'nombre', width: 30 },
    { key: 'categoria_padre', header: 'categoria_padre', width: 30 }
  ],
  unidades: [
    { key: 'nombre', header: 'nombre', width: 24 },
    { key: 'abreviatura', header: 'abreviatura', width: 16 },
    { key: 'permite_decimales', header: 'permite_decimales', width: 20 }
  ],
  bodegas: [
    { key: 'nombre', header: 'nombre', width: 28 },
    { key: 'ubicacion', header: 'ubicacion', width: 26 },
    { key: 'descripcion', header: 'descripcion', width: 34 },
    { key: 'es_principal', header: 'es_principal', width: 16 }
  ],
  terceros: [
    { key: 'tipo', header: 'tipo', width: 16 },
    { key: 'documento', header: 'documento', width: 20 },
    { key: 'nombre', header: 'nombre', width: 34 },
    { key: 'telefono', header: 'telefono', width: 18 },
    { key: 'email', header: 'email', width: 28 },
    { key: 'direccion', header: 'direccion', width: 34 }
  ],
  productos: [
    { key: 'sku', header: 'sku', width: 16 },
    { key: 'codigo_barras', header: 'codigo_barras', width: 18 },
    { key: 'nombre', header: 'nombre', width: 32 },
    { key: 'categoria', header: 'categoria', width: 26 },
    { key: 'unidad', header: 'unidad', width: 14 },
    { key: 'marca', header: 'marca', width: 18 },
    { key: 'descripcion', header: 'descripcion', width: 32 },
    { key: 'stock_min', header: 'stock_min', width: 14 },
    { key: 'stock_max', header: 'stock_max', width: 14 },
    { key: 'costo_promedio', header: 'costo_promedio', width: 18 },
    { key: 'precio_venta', header: 'precio_venta', width: 18 }
  ],
  inventario: [
    { key: 'sku', header: 'sku', width: 18 },
    { key: 'bodega', header: 'bodega', width: 24 },
    { key: 'cantidad', header: 'cantidad', width: 14 },
    { key: 'costo_unitario', header: 'costo_unitario', width: 18 },
    { key: 'observacion', header: 'observacion', width: 34 }
  ]
};

const EJEMPLOS_PLANTILLA: Record<
  Exclude<EntidadExcel, 'todo'>,
  Array<Record<string, string | number>>
> = {
  empresas: [
    { nombre: 'Comercializadora Ejemplo S.A.S.', nit: '900123456-7', color_id: 'salvia' }
  ],
  categorias: [
    { nombre: 'Ferretería', categoria_padre: '' },
    { nombre: 'Herramientas Manuales', categoria_padre: 'Ferretería' }
  ],
  unidades: [
    { nombre: 'Docena', abreviatura: 'DOC', permite_decimales: 'NO' }
  ],
  bodegas: [
    {
      nombre: 'Bodega Norte',
      ubicacion: 'Zona Industrial',
      descripcion: 'Bodega secundaria de despacho',
      es_principal: 'NO'
    }
  ],
  terceros: [
    {
      tipo: 'PROVEEDOR',
      documento: '900888777-1',
      nombre: 'Distribuidora Nacional S.A.',
      telefono: '3001234567',
      email: 'ventas@distribuidora.com',
      direccion: 'Calle 10 # 20-30'
    },
    {
      tipo: 'CLIENTE',
      documento: '1020304050',
      nombre: 'Carlos Pérez',
      telefono: '3109876543',
      email: 'carlos@correo.com',
      direccion: 'Carrera 15 # 40-12'
    }
  ],
  productos: [
    {
      sku: 'FER-001',
      codigo_barras: '7701234567890',
      nombre: 'Martillo Carpintero 16oz',
      categoria: 'Ferretería',
      unidad: 'UND',
      marca: 'Stanley',
      descripcion: 'Mango ergonómico en fibra',
      stock_min: 5,
      stock_max: 50,
      costo_promedio: 18000,
      precio_venta: 28000
    }
  ],
  inventario: [
    {
      sku: 'FER-001',
      bodega: 'Bodega Principal',
      cantidad: 20,
      costo_unitario: 18000,
      observacion: 'Inventario inicial de apertura'
    }
  ]
};

function fechaStamp(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
}

function getElectronDialog(): typeof import('electron').dialog | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const electron = require('electron') as typeof import('electron');
    return electron?.dialog ?? null;
  } catch {
    return null;
  }
}

async function solicitarGuardarExcel(
  nombreSugerido: string,
  rutaDestino?: string
): Promise<string | null> {
  if (rutaDestino) {
    return rutaDestino;
  }
  const dialog = getElectronDialog();
  if (!dialog) {
    throw new DomainError(
      'ERROR_INTERNO',
      'No fue posible abrir el diálogo de guardado fuera de Electron.'
    );
  }
  const res = await dialog.showSaveDialog({
    title: 'Guardar archivo Excel',
    defaultPath: `${nombreSugerido}_${fechaStamp()}.xlsx`,
    filters: [{ name: 'Libro de Excel (*.xlsx)', extensions: ['xlsx'] }]
  });
  if (res.canceled || !res.filePath) {
    return null;
  }
  return res.filePath;
}

async function solicitarAbrirExcel(rutaOrigen?: string): Promise<string | null> {
  if (rutaOrigen) {
    return rutaOrigen;
  }
  const dialog = getElectronDialog();
  if (!dialog) {
    throw new DomainError(
      'ERROR_INTERNO',
      'No fue posible abrir el selector de archivos fuera de Electron.'
    );
  }
  const res = await dialog.showOpenDialog({
    title: 'Seleccionar archivo Excel (.xlsx) para importar',
    properties: ['openFile'],
    filters: [{ name: 'Libro de Excel (*.xlsx)', extensions: ['xlsx'] }]
  });
  if (res.canceled || res.filePaths.length === 0) {
    return null;
  }
  return res.filePaths[0];
}

function estilizarHojaDatos(
  sheet: ExcelJS.Worksheet,
  columns: SheetColumnDef[],
  rows: Array<Record<string, string | number | null>>
): void {
  sheet.columns = columns.map((c) => ({
    key: c.key,
    header: c.header,
    width: c.width
  }));

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FF1E293B' }, size: 11 };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFE2E8F0' }
  };
  headerRow.alignment = { vertical: 'middle', horizontal: 'left' };
  headerRow.height = 24;

  for (const row of rows) {
    sheet.addRow(row);
  }

  sheet.views = [{ state: 'frozen', ySplit: 1 }];
}

function agregarHojaInstrucciones(workbook: ExcelJS.Workbook): void {
  const sheet = workbook.addWorksheet('Instrucciones');
  sheet.columns = [
    { key: 'seccion', header: 'Hoja / Campo', width: 26 },
    { key: 'detalle', header: 'Cómo diligenciar', width: 78 }
  ];
  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF0F172A' }
  };

  const notas = [
    ['Regla general', 'NO cambies los nombres de la fila 1 (encabezados) ni combines celdas. Reemplaza las filas de ejemplo por tus datos reales.'],
    ['Empresas', 'nombre (obligatorio), nit (opcional), color_id (opcional; usa uno de los 24 colores pasteles listados abajo).'],
    ['Categorias', 'nombre (obligatorio), categoria_padre (opcional, para crear subcategorías de nivel 2).'],
    ['Unidades', 'nombre y abreviatura (obligatorios), permite_decimales: SI o NO.'],
    ['Bodegas', 'nombre (obligatorio), ubicacion y descripcion (opcionales), es_principal: SI o NO.'],
    ['Terceros', 'tipo: PROVEEDOR, CLIENTE o AMBOS; documento y nombre obligatorios; telefono, email y direccion opcionales.'],
    ['Productos', 'sku y nombre obligatorios; categoria (se crea automáticamente si no existe); unidad (abreviatura o nombre, ej. UND, KG); stock_min, stock_max, costo_promedio y precio_venta numéricos (>= 0).'],
    ['Inventario_Inicial', 'sku (producto existente), bodega (opcional, por defecto Bodega Principal), cantidad (> 0), costo_unitario (>= 0), observacion (opcional). Registra un movimiento formal de Ajuste de Entrada en el Kardex.'],
    ['Colores válidos (color_id)', PALETA_COLORES_EMPRESA.map((c) => c.id).join(', ')]
  ];

  for (const [seccion, detalle] of notas) {
    sheet.addRow({ seccion, detalle });
  }
}

function getEntidadesObjetivo(entidad: EntidadExcel): Array<Exclude<EntidadExcel, 'todo'>> {
  if (entidad === 'todo') {
    return ['empresas', 'categorias', 'unidades', 'bodegas', 'terceros', 'productos', 'inventario'];
  }
  return [entidad];
}

// ============================================================================
// 1. DESCARGAR PLANTILLA EXCEL (.xlsx)
// ============================================================================
export async function generarPlantillaExcel(
  entidad: EntidadExcel,
  rutaDestino?: string
): Promise<ArchivoExcelResult> {
  const nombreArchivo =
    entidad === 'todo' ? 'Plantilla_Completa_Inventario' : `Plantilla_${SHEET_NAMES[entidad]}`;
  const ruta = await solicitarGuardarExcel(nombreArchivo, rutaDestino);
  if (!ruta) {
    return { cancelado: true };
  }

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Inventario Electron';
  workbook.created = new Date();

  const entidades = getEntidadesObjetivo(entidad);
  for (const ent of entidades) {
    const sheet = workbook.addWorksheet(SHEET_NAMES[ent]);
    estilizarHojaDatos(sheet, COLUMNS_BY_ENTIDAD[ent], EJEMPLOS_PLANTILLA[ent]);
  }
  agregarHojaInstrucciones(workbook);

  const dir = path.dirname(ruta);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  await workbook.xlsx.writeFile(ruta);

  return {
    cancelado: false,
    rutaArchivo: ruta
  };
}

// ============================================================================
// 2. EXPORTAR DATOS ACTUALES A EXCEL (.xlsx) EN EL MISMO FORMATO DE PLANTILLA
// ============================================================================
function obtenerFilasExportacion(
  db: AppDatabase,
  entidad: Exclude<EntidadExcel, 'todo'>
): Array<Record<string, string | number | null>> {
  switch (entidad) {
    case 'empresas': {
      const estado = listarEmpresas();
      return estado.empresas.map((e) => ({
        nombre: e.nombre,
        nit: e.nit ?? '',
        color_id: e.colorId
      }));
    }
    case 'categorias': {
      const cats = listarCategorias(db);
      return cats.map((c) => ({
        nombre: c.nombre,
        categoria_padre: c.nombrePadre ?? ''
      }));
    }
    case 'unidades': {
      const unis = listarUnidades(db);
      return unis.map((u) => ({
        nombre: u.nombre,
        abreviatura: u.abreviatura,
        permite_decimales: u.permiteDecimales ? 'SI' : 'NO'
      }));
    }
    case 'bodegas': {
      const bods = listarBodegas(db);
      return bods.map((b) => ({
        nombre: b.nombre,
        ubicacion: b.ubicacion ?? '',
        descripcion: b.descripcion ?? '',
        es_principal: b.esPrincipal ? 'SI' : 'NO'
      }));
    }
    case 'terceros': {
      const tercs = listarTerceros(db);
      return tercs.map((t) => ({
        tipo: t.tipo,
        documento: t.documento,
        nombre: t.nombre,
        telefono: t.telefono ?? '',
        email: t.email ?? '',
        direccion: t.direccion ?? ''
      }));
    }
    case 'productos': {
      const prods = listarProductos(db);
      return prods.map((p) => ({
        sku: p.sku,
        codigo_barras: p.codigoBarras ?? '',
        nombre: p.nombre,
        categoria: p.categoriaNombre,
        unidad: p.unidadAbreviatura,
        marca: p.marca ?? '',
        descripcion: p.descripcion ?? '',
        stock_min: Number(p.stockMin),
        stock_max: Number(p.stockMax),
        costo_promedio: Number(p.costoPromedio),
        precio_venta: Number(p.precioVenta)
      }));
    }
    case 'inventario': {
      const rows = db
        .prepare(
          `SELECT
            p.sku,
            b.nombre AS bodega,
            sb.cantidad_actual AS cantidad,
            p.costo_promedio AS costo_unitario
          FROM stock_bodega sb
          INNER JOIN productos p ON p.id = sb.id_producto
          INNER JOIN bodegas b ON b.id = sb.id_bodega
          WHERE CAST(sb.cantidad_actual AS REAL) > 0
          ORDER BY b.nombre ASC, p.sku ASC`
        )
        .all<{ sku: string; bodega: string; cantidad: string; costo_unitario: string }>();
      return rows.map((r) => ({
        sku: r.sku,
        bodega: r.bodega,
        cantidad: Number(r.cantidad),
        costo_unitario: Number(r.costo_unitario),
        observacion: 'Exportación de existencias actuales'
      }));
    }
  }
}

export async function exportarDatosExcel(
  db: AppDatabase,
  entidad: EntidadExcel,
  rutaDestino?: string
): Promise<ArchivoExcelResult> {
  const nombreArchivo =
    entidad === 'todo' ? 'Exportacion_Completa_Inventario' : `Exportacion_${SHEET_NAMES[entidad]}`;
  const ruta = await solicitarGuardarExcel(nombreArchivo, rutaDestino);
  if (!ruta) {
    return { cancelado: true };
  }

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Inventario Electron';
  workbook.created = new Date();

  let totalRegistros = 0;
  for (const ent of getEntidadesObjetivo(entidad)) {
    const rows = obtenerFilasExportacion(db, ent);
    totalRegistros += rows.length;
    const sheet = workbook.addWorksheet(SHEET_NAMES[ent]);
    estilizarHojaDatos(sheet, COLUMNS_BY_ENTIDAD[ent], rows);
  }

  const dir = path.dirname(ruta);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  await workbook.xlsx.writeFile(ruta);

  return {
    cancelado: false,
    rutaArchivo: ruta,
    totalRegistros
  };
}

// ============================================================================
// 3. IMPORTAR DESDE EXCEL (.xlsx) CON VALIDACIÓN Y TRANSACCIÓN ACID
// ============================================================================
function cellToString(val: ExcelJS.CellValue): string {
  if (val === null || val === undefined) {
    return '';
  }
  if (typeof val === 'string') {
    return val.trim();
  }
  if (typeof val === 'number' || typeof val === 'boolean') {
    return String(val).trim();
  }
  if (val instanceof Date) {
    return val.toISOString();
  }
  if (typeof val === 'object') {
    if ('text' in val && typeof val.text === 'string') {
      return val.text.trim();
    }
    if ('result' in val && val.result !== undefined && val.result !== null) {
      return String(val.result).trim();
    }
    if ('richText' in val && Array.isArray(val.richText)) {
      return val.richText.map((rt) => rt.text).join('').trim();
    }
  }
  return String(val).trim();
}

function normalizeHeader(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '_');
}

function parseBoolSiNo(raw: string, fallback = false): boolean {
  const norm = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  if (!norm) return fallback;
  return norm === 'si' || norm === 'true' || norm === '1' || norm === 'yes' || norm === 'x';
}

function parseDecimalSeguro(raw: string, fallback = '0'): string {
  const cleaned = raw.trim().replace(/\s+/g, '').replace(',', '.');
  if (!cleaned) return fallback;
  const dec = toDecimal(cleaned);
  return dec.toFixed();
}

interface ParsedRow {
  rowNumber: number;
  data: Record<string, string>;
}

function leerFilasHoja(sheet: ExcelJS.Worksheet): ParsedRow[] {
  const headerRow = sheet.getRow(1);
  const colToKey = new Map<number, string>();
  headerRow.eachCell((cell, colNumber) => {
    const key = normalizeHeader(cellToString(cell.value));
    if (key) {
      colToKey.set(colNumber, key);
    }
  });

  const result: ParsedRow[] = [];
  for (let r = 2; r <= sheet.rowCount; r += 1) {
    const row = sheet.getRow(r);
    const data: Record<string, string> = {};
    let hasAnyValue = false;

    for (const [colNumber, key] of colToKey.entries()) {
      const text = cellToString(row.getCell(colNumber).value);
      data[key] = text;
      if (text !== '') {
        hasAnyValue = true;
      }
    }

    if (hasAnyValue) {
      result.push({ rowNumber: r, data });
    }
  }
  return result;
}

function buscarHojaPorEntidad(
  workbook: ExcelJS.Workbook,
  entidad: Exclude<EntidadExcel, 'todo'>,
  esModoIndividual: boolean
): ExcelJS.Worksheet | undefined {
  const targetNorm = normalizeHeader(SHEET_NAMES[entidad]);
  const byName = workbook.worksheets.find((ws) => normalizeHeader(ws.name) === targetNorm);
  if (byName) {
    return byName;
  }
  if (esModoIndividual) {
    // Si el usuario subió un Excel de 1 sola hoja con otro nombre, usar la primera hoja de datos
    return workbook.worksheets.find((ws) => normalizeHeader(ws.name) !== 'instrucciones');
  }
  return undefined;
}

export async function importarDesdeExcel(
  getDb: () => AppDatabase,
  entidad: EntidadExcel,
  rutaOrigen?: string
): Promise<ImportarExcelResult> {
  const ruta = await solicitarAbrirExcel(rutaOrigen);
  if (!ruta) {
    return { cancelado: true, resumen: [], errores: [] };
  }

  if (!fs.existsSync(ruta)) {
    throw new DomainError('NO_ENCONTRADO', 'El archivo Excel seleccionado no existe.');
  }

  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.readFile(ruta);
  } catch {
    throw new DomainError(
      'ARCHIVO_INVALIDO',
      'No se pudo leer el archivo Excel (.xlsx). Verifique que no esté dañado ni abierto con bloqueo exclusivo.'
    );
  }

  const resumen: ResumenHojaImportacion[] = [];
  const errores: ErrorFilaImportacion[] = [];
  const movimientosGenerados: string[] = [];
  const entidades = getEntidadesObjetivo(entidad);
  const esIndividual = entidad !== 'todo';

  for (const ent of entidades) {
    const sheet = buscarHojaPorEntidad(workbook, ent, esIndividual);
    if (!sheet) {
      if (esIndividual) {
        throw new DomainError(
          'ARCHIVO_INVALIDO',
          `El archivo no contiene una hoja válida para "${SHEET_NAMES[ent]}".`
        );
      }
      continue;
    }

    const nombreHoja = SHEET_NAMES[ent];
    const filas = leerFilasHoja(sheet);
    const stats: ResumenHojaImportacion = {
      hoja: nombreHoja,
      creados: 0,
      actualizados: 0,
      omitidos: 0,
      errores: 0
    };

    if (ent === 'empresas') {
      const existentes = listarEmpresas().empresas;
      for (const { rowNumber, data } of filas) {
        try {
          const nombre = data.nombre?.trim() ?? '';
          if (!nombre) {
            throw new Error('La columna "nombre" es obligatoria.');
          }
          const nit = data.nit?.trim() || null;
          const colorRaw = data.color_id?.trim().toLowerCase() ?? '';
          const colorId = COLOR_IDS_VALIDOS.has(colorRaw) ? colorRaw : COLOR_EMPRESA_DEFAULT_ID;

          const match = existentes.find((e) => e.nombre.toLowerCase() === nombre.toLowerCase());
          if (match) {
            actualizarEmpresa({ id: match.id, nombre, nit, colorId });
            stats.actualizados += 1;
          } else {
            const created = crearEmpresa({
              nombre,
              nit,
              colorId,
              seleccionarAlCrear: false
            });
            existentes.push(created.empresa);
            stats.creados += 1;
          }
        } catch (err) {
          stats.errores += 1;
          errores.push({
            hoja: nombreHoja,
            fila: rowNumber,
            mensaje: err instanceof Error ? err.message : 'Error al importar empresa.'
          });
        }
      }
      resumen.push(stats);
      continue;
    }

    // Todas las demás entidades operan en la base SQLite de la empresa activa dentro de una transacción
    // Se invoca getDb() aquí porque importar Empresas puede cerrar y reabrir la conexión activa
    const db = getDb();
    const runSheetTx = db.transaction(() => {
      if (ent === 'categorias') {
        const raices = filas.filter((f) => !(f.data.categoria_padre ?? '').trim());
        const hijas = filas.filter((f) => Boolean((f.data.categoria_padre ?? '').trim()));

        for (const { rowNumber, data } of [...raices, ...hijas]) {
          try {
            const nombre = data.nombre?.trim() ?? '';
            const padreNombre = data.categoria_padre?.trim() ?? '';
            if (!nombre) {
              throw new Error('La columna "nombre" es obligatoria.');
            }
            const actuales = listarCategorias(db);
            let idPadre: number | null = null;
            if (padreNombre) {
              const padre = actuales.find(
                (c) => c.idPadre === null && c.nombre.toLowerCase() === padreNombre.toLowerCase()
              );
              if (!padre) {
                const nuevoPadre = crearCategoria(db, { nombre: padreNombre, idPadre: null });
                idPadre = nuevoPadre.id;
              } else {
                idPadre = padre.id;
              }
            }
            const dup = actuales.find(
              (c) =>
                c.nombre.toLowerCase() === nombre.toLowerCase() &&
                (c.idPadre ?? null) === idPadre
            );
            if (dup) {
              stats.omitidos += 1;
            } else {
              crearCategoria(db, { nombre, idPadre });
              stats.creados += 1;
            }
          } catch (err) {
            stats.errores += 1;
            errores.push({
              hoja: nombreHoja,
              fila: rowNumber,
              mensaje: err instanceof Error ? err.message : 'Error al importar categoría.'
            });
          }
        }
      } else if (ent === 'unidades') {
        for (const { rowNumber, data } of filas) {
          try {
            const nombre = data.nombre?.trim() ?? '';
            const abreviatura = (data.abreviatura?.trim() ?? '').toUpperCase();
            if (!nombre || !abreviatura) {
              throw new Error('Las columnas "nombre" y "abreviatura" son obligatorias.');
            }
            const actuales = listarUnidades(db);
            const dup = actuales.find(
              (u) =>
                u.nombre.toLowerCase() === nombre.toLowerCase() ||
                u.abreviatura.toLowerCase() === abreviatura.toLowerCase()
            );
            if (dup) {
              stats.omitidos += 1;
            } else {
              crearUnidad(db, {
                nombre,
                abreviatura,
                permiteDecimales: parseBoolSiNo(data.permite_decimales ?? '', false)
              });
              stats.creados += 1;
            }
          } catch (err) {
            stats.errores += 1;
            errores.push({
              hoja: nombreHoja,
              fila: rowNumber,
              mensaje: err instanceof Error ? err.message : 'Error al importar unidad.'
            });
          }
        }
      } else if (ent === 'bodegas') {
        for (const { rowNumber, data } of filas) {
          try {
            const nombre = data.nombre?.trim() ?? '';
            if (!nombre) {
              throw new Error('La columna "nombre" es obligatoria.');
            }
            const ubicacion = data.ubicacion?.trim() || null;
            const descripcion = data.descripcion?.trim() || null;
            const esPrincipal = parseBoolSiNo(data.es_principal ?? '', false);

            const actuales = listarBodegas(db);
            const match = actuales.find((b) => b.nombre.toLowerCase() === nombre.toLowerCase());
            if (match) {
              actualizarBodega(db, {
                id: match.id,
                nombre,
                ubicacion,
                descripcion,
                esPrincipal: esPrincipal || match.esPrincipal
              });
              stats.actualizados += 1;
            } else {
              crearBodega(db, { nombre, ubicacion, descripcion, esPrincipal });
              stats.creados += 1;
            }
          } catch (err) {
            stats.errores += 1;
            errores.push({
              hoja: nombreHoja,
              fila: rowNumber,
              mensaje: err instanceof Error ? err.message : 'Error al importar bodega.'
            });
          }
        }
      } else if (ent === 'terceros') {
        for (const { rowNumber, data } of filas) {
          try {
            const tipoRaw = (data.tipo?.trim() ?? '').toUpperCase();
            const tipo: TipoTercero =
              tipoRaw === 'PROVEEDOR' || tipoRaw === 'CLIENTE' || tipoRaw === 'AMBOS'
                ? tipoRaw
                : 'AMBOS';
            const documento = data.documento?.trim() ?? '';
            const nombre = data.nombre?.trim() ?? '';
            if (!documento || !nombre) {
              throw new Error('Las columnas "documento" y "nombre" son obligatorias.');
            }
            const payload = {
              tipo,
              documento,
              nombre,
              telefono: data.telefono?.trim() || null,
              email: data.email?.trim() || null,
              direccion: data.direccion?.trim() || null
            };
            const actuales = listarTerceros(db);
            const match = actuales.find(
              (t) => t.documento.toLowerCase() === documento.toLowerCase()
            );
            if (match) {
              actualizarTercero(db, { id: match.id, ...payload });
              stats.actualizados += 1;
            } else {
              crearTercero(db, payload);
              stats.creados += 1;
            }
          } catch (err) {
            stats.errores += 1;
            errores.push({
              hoja: nombreHoja,
              fila: rowNumber,
              mensaje: err instanceof Error ? err.message : 'Error al importar tercero.'
            });
          }
        }
      } else if (ent === 'productos') {
        for (const { rowNumber, data } of filas) {
          try {
            const sku = data.sku?.trim() ?? '';
            const nombre = data.nombre?.trim() ?? '';
            if (!sku || !nombre) {
              throw new Error('Las columnas "sku" y "nombre" son obligatorias.');
            }

            // Resolver categoría (soporta "Padre / Hija" o crea categoría raíz si no existe)
            const catRaw = (data.categoria?.trim() ?? '') || 'General';
            let cats = listarCategorias(db);
            let catEncontrada = cats.find((c) => {
              const full = c.nombrePadre ? `${c.nombrePadre} / ${c.nombre}` : c.nombre;
              return (
                full.toLowerCase() === catRaw.toLowerCase() ||
                c.nombre.toLowerCase() === catRaw.toLowerCase()
              );
            });
            if (!catEncontrada) {
              const nuevaCat = crearCategoria(db, { nombre: catRaw, idPadre: null });
              cats = listarCategorias(db);
              catEncontrada = cats.find((c) => c.id === nuevaCat.id);
            }
            if (!catEncontrada) {
              throw new Error(`No se pudo resolver la categoría "${catRaw}".`);
            }

            // Resolver unidad por abreviatura o nombre (por defecto UND)
            const uniRaw = (data.unidad?.trim() ?? '') || 'UND';
            const unis = listarUnidades(db);
            const uniEncontrada =
              unis.find(
                (u) =>
                  u.abreviatura.toLowerCase() === uniRaw.toLowerCase() ||
                  u.nombre.toLowerCase() === uniRaw.toLowerCase()
              ) ?? unis[0];
            if (!uniEncontrada) {
              throw new Error(`No se encontró la unidad de medida "${uniRaw}".`);
            }

            const stockMin = parseDecimalSeguro(data.stock_min ?? '0', '0');
            const stockMax = parseDecimalSeguro(data.stock_max ?? '0', '0');
            const costoPromedio = parseDecimalSeguro(data.costo_promedio ?? '0', '0');
            const precioVenta = parseDecimalSeguro(data.precio_venta ?? '0', '0');

            const actuales = listarProductos(db);
            const match = actuales.find((p) => p.sku.toLowerCase() === sku.toLowerCase());
            if (match) {
              actualizarProducto(db, {
                id: match.id,
                sku,
                codigoBarras: data.codigo_barras?.trim() || null,
                nombre,
                marca: data.marca?.trim() || null,
                descripcion: data.descripcion?.trim() || null,
                imagenPath: match.imagenPath,
                idCategoria: catEncontrada.id,
                idUnidad: uniEncontrada.id,
                stockMin,
                stockMax,
                // Respetar regla contable: no alterar costoPromedio si el producto ya tiene movimientos
                costoPromedio: match.tieneMovimientos ? match.costoPromedio : costoPromedio,
                precioVenta
              });
              stats.actualizados += 1;
            } else {
              crearProducto(db, {
                sku,
                codigoBarras: data.codigo_barras?.trim() || null,
                nombre,
                marca: data.marca?.trim() || null,
                descripcion: data.descripcion?.trim() || null,
                idCategoria: catEncontrada.id,
                idUnidad: uniEncontrada.id,
                stockMin,
                stockMax,
                costoPromedio,
                precioVenta
              });
              stats.creados += 1;
            }
          } catch (err) {
            stats.errores += 1;
            errores.push({
              hoja: nombreHoja,
              fila: rowNumber,
              mensaje: err instanceof Error ? err.message : 'Error al importar producto.'
            });
          }
        }
      } else if (ent === 'inventario') {
        const prods = listarProductos(db);
        const bods = listarBodegas(db);
        const bodegaDefault = bods.find((b) => b.esPrincipal && b.activa) ?? bods[0];

        // Agrupar líneas válidas por bodega para emitir un ajuste formal por bodega vía MotorContable
        const itemsPorBodega = new Map<
          number,
          {
            observacion: string;
            items: Array<{ idProducto: number; cantidad: string; costoUnitario: string }>;
          }
        >();

        for (const { rowNumber, data } of filas) {
          try {
            const sku = data.sku?.trim() ?? '';
            if (!sku) {
              throw new Error('La columna "sku" es obligatoria.');
            }
            const prod = prods.find((p) => p.sku.toLowerCase() === sku.toLowerCase());
            if (!prod) {
              throw new Error(`No existe ningún producto con SKU "${sku}". Impórtalo primero en la hoja Productos.`);
            }

            const bodRaw = data.bodega?.trim() ?? '';
            const bod = bodRaw
              ? bods.find((b) => b.nombre.toLowerCase() === bodRaw.toLowerCase())
              : bodegaDefault;
            if (!bod) {
              throw new Error(`No existe la bodega "${bodRaw}".`);
            }

            const cantidad = parseDecimalSeguro(data.cantidad ?? '', '');
            if (!cantidad || toDecimal(cantidad).lte(0)) {
              throw new Error('La columna "cantidad" debe ser mayor a 0.');
            }

            const costoUnitario = parseDecimalSeguro(
              data.costo_unitario ?? prod.costoPromedio ?? '0',
              prod.costoPromedio ?? '0'
            );
            if (toDecimal(costoUnitario).lt(0)) {
              throw new Error('La columna "costo_unitario" no puede ser negativa.');
            }

            const grupo = itemsPorBodega.get(bod.id) ?? {
              observacion: data.observacion?.trim() || 'Carga masiva de inventario desde Excel',
              items: []
            };
            grupo.items.push({
              idProducto: prod.id,
              cantidad,
              costoUnitario
            });
            itemsPorBodega.set(bod.id, grupo);
            stats.creados += 1;
          } catch (err) {
            stats.errores += 1;
            errores.push({
              hoja: nombreHoja,
              fila: rowNumber,
              mensaje: err instanceof Error ? err.message : 'Error al validar línea de inventario.'
            });
          }
        }

        if (itemsPorBodega.size > 0) {
          const motor = new MotorContable(db);
          const fechaAhora = new Date().toISOString();
          for (const [idBodega, grupo] of itemsPorBodega.entries()) {
            const mov = motor.registrarAjuste({
              tipo: 'AJUSTE_ENTRADA',
              subtipo: 'SOBRANTE',
              fecha: fechaAhora,
              idBodega,
              observacion: grupo.observacion,
              items: grupo.items
            });
            movimientosGenerados.push(mov.consecutivo);
          }
        }
      }
    });

    runSheetTx();
    resumen.push(stats);
  }

  return {
    cancelado: false,
    rutaArchivo: ruta,
    resumen,
    errores,
    movimientosGenerados: movimientosGenerados.length > 0 ? movimientosGenerados : undefined
  };
}
