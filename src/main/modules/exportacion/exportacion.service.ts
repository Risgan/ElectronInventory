import type { FormatoExportacion, TipoMovimiento } from '../../../shared/constants/enums';
import type {
  ExportacionResult,
  ExportarComprobanteInput,
  ExportarHistoricoMovimientosInput,
  ExportarInventarioValorizadoInput,
  ExportarKardexInput,
  ExportarPlanillaTomaFisicaInput,
  ExportarReabastecimientoInput
} from '../../../shared/types/exportacion.types';
import {
  ZERO,
  add,
  formatCantidad,
  formatMoneda,
  toDecimal
} from '../../core/decimal';
import { DomainError } from '../../core/errors';
import type { AppDatabase } from '../../db/connection';
import { consultarKardex } from '../kardex/kardex.service';
import {
  generarReporteHistoricoMovimientos,
  generarReporteInventarioValorizado,
  generarReporteReabastecimiento
} from '../reportes/reportes.service';
import {
  generarArchivoCsv,
  generarArchivoExcel,
  type TabularExportSpec
} from './excel-csv-builder';
import {
  cargarLogoBase64,
  construirHtmlPdf,
  renderizarHtmlAPdf,
  type EmpresaHeaderInfo,
  type PdfColumn,
  type PdfDocumentSpec
} from './pdf-builder';

interface ConfiguracionCompletaRow {
  empresa_nombre: string;
  empresa_nit: string | null;
  empresa_direccion: string | null;
  empresa_telefono: string | null;
  empresa_logo_path: string | null;
  moneda_codigo: string;
  moneda_simbolo: string;
  decimales_cantidad: number;
  decimales_moneda: number;
}

interface MovimientoHeaderRow {
  id: number;
  consecutivo: string;
  tipo: TipoMovimiento;
  subtipo: string | null;
  fecha: string;
  numero_referencia: string | null;
  observacion: string | null;
  estado: 'ACTIVO' | 'ANULADO';
  tercero_nombre: string | null;
  tercero_documento: string | null;
  bodega_origen_nombre: string | null;
  bodega_destino_nombre: string | null;
  consecutivo_anulado: string | null;
}

interface MovimientoLineaRow {
  id: number;
  producto_sku: string;
  producto_nombre: string;
  unidad_abreviatura: string;
  permite_decimales: number;
  bodega_nombre: string;
  direccion: 'ENTRADA' | 'SALIDA';
  cantidad: string;
  costo_unitario: string;
  precio_unitario: string | null;
  valor_total: string;
}

interface TomaFisicaHeaderRow {
  id: number;
  consecutivo: string;
  bodega_nombre: string;
  categoria_nombre: string | null;
  fecha_inicio: string;
  fecha_cierre: string | null;
  estado: 'EN_PROGRESO' | 'CONCILIADA' | 'CANCELADA';
  ocultar_stock_teorico: number;
  observacion: string | null;
}

interface TomaFisicaItemRow {
  sku: string;
  codigo_barras: string | null;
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

const ETIQUETAS_TIPO_MOVIMIENTO: Record<TipoMovimiento, string> = {
  ENTRADA: 'Entrada de Inventario',
  SALIDA: 'Salida de Inventario',
  AJUSTE_ENTRADA: 'Ajuste de Entrada',
  AJUSTE_SALIDA: 'Ajuste de Salida',
  TRASLADO: 'Traslado entre Bodegas',
  ANULACION: 'Anulación (Contra-asiento)'
};

function obtenerConfigEmpresa(db: AppDatabase): {
  empresa: EmpresaHeaderInfo;
  decimalesCantidad: number;
  decimalesMoneda: number;
} {
  const row = db
    .prepare(
      `SELECT
        empresa_nombre,
        empresa_nit,
        empresa_direccion,
        empresa_telefono,
        empresa_logo_path,
        moneda_codigo,
        moneda_simbolo,
        decimales_cantidad,
        decimales_moneda
      FROM configuracion
      WHERE id = 1`
    )
    .get<ConfiguracionCompletaRow>();

  const empresa: EmpresaHeaderInfo = {
    nombre: row?.empresa_nombre ?? 'Mi Empresa',
    nit: row?.empresa_nit ?? null,
    direccion: row?.empresa_direccion ?? null,
    telefono: row?.empresa_telefono ?? null,
    logoDataUri: cargarLogoBase64(row?.empresa_logo_path ?? null),
    monedaCodigo: row?.moneda_codigo ?? 'COP',
    monedaSimbolo: row?.moneda_simbolo ?? '$'
  };

  return {
    empresa,
    decimalesCantidad: row?.decimales_cantidad ?? 2,
    decimalesMoneda: row?.decimales_moneda ?? 2
  };
}

function fmtMonedaPdf(value: string | number, simbolo: string, decimales: number): string {
  const dec = toDecimal(value);
  const rounded = Number(formatMoneda(dec, decimales));
  const isNeg = rounded < 0;
  const formatted = new Intl.NumberFormat('es-CO', {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales
  }).format(Math.abs(rounded));
  return isNeg ? `-${simbolo} ${formatted}` : `${simbolo} ${formatted}`;
}

function fmtCantidadPdf(value: string | number, decimales: number): string {
  const dec = toDecimal(value);
  const rounded = Number(formatCantidad(dec, decimales));
  return new Intl.NumberFormat('es-CO', {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales
  }).format(rounded);
}

function fmtFechaHora(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso.slice(0, 10);
  }
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fmtSoloFecha(iso: string | null | undefined): string {
  if (!iso) return '—';
  const solo = iso.slice(0, 10);
  const parts = solo.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return solo;
}

function sanitizeFilename(base: string): string {
  return base.replace(/[<>:"/\\|?*]+/g, '_').replace(/\s+/g, '_');
}

function fechaStampArchivo(): string {
  const now = new Date();
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
}

async function solicitarRutaGuardado(
  nombreBase: string,
  formato: FormatoExportacion,
  rutaDestino?: string
): Promise<string | null> {
  if (rutaDestino) {
    return rutaDestino;
  }

  let electronMod: typeof import('electron') | undefined;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    electronMod = require('electron') as typeof import('electron');
  } catch {
    electronMod = undefined;
  }

  if (!electronMod?.dialog) {
    throw new DomainError(
      'ERROR_INTERNO',
      'No fue posible abrir el diálogo de guardado fuera del entorno Electron.'
    );
  }

  const ext = formato === 'PDF' ? 'pdf' : formato === 'XLSX' ? 'xlsx' : 'csv';
  const filterName =
    formato === 'PDF'
      ? 'Documento PDF (*.pdf)'
      : formato === 'XLSX'
        ? 'Libro de Excel (*.xlsx)'
        : 'Archivo CSV (*.csv)';

  const defaultPath = `${sanitizeFilename(nombreBase)}_${fechaStampArchivo()}.${ext}`;
  const focusedWindow = electronMod.BrowserWindow?.getFocusedWindow() ?? undefined;

  const dialogOptions = {
    title: 'Guardar exportación',
    defaultPath,
    filters: [{ name: filterName, extensions: [ext] }]
  };

  const result = focusedWindow
    ? await electronMod.dialog.showSaveDialog(focusedWindow, dialogOptions)
    : await electronMod.dialog.showSaveDialog(dialogOptions);

  if (result.canceled || !result.filePath) {
    return null;
  }

  return result.filePath;
}

async function ejecutarExportacion(
  formato: FormatoExportacion,
  ruta: string,
  empresa: EmpresaHeaderInfo,
  pdfSpec: PdfDocumentSpec,
  tabularSpec: TabularExportSpec
): Promise<ExportacionResult> {
  if (formato === 'PDF') {
    const html = construirHtmlPdf(empresa, pdfSpec);
    await renderizarHtmlAPdf(html, ruta, pdfSpec.orientacion === 'landscape');
  } else if (formato === 'XLSX') {
    await generarArchivoExcel(tabularSpec, ruta);
  } else {
    await generarArchivoCsv(tabularSpec, ruta);
  }

  return {
    cancelado: false,
    rutaArchivo: ruta
  };
}

// ============================================================================
// 1. Exportar Comprobante de Movimiento
// ============================================================================
export async function exportarComprobanteMovimiento(
  db: AppDatabase,
  input: ExportarComprobanteInput,
  rutaDestino?: string
): Promise<ExportacionResult> {
  const { empresa, decimalesCantidad, decimalesMoneda } = obtenerConfigEmpresa(db);

  const mov = db
    .prepare(
      `SELECT
        m.id,
        m.consecutivo,
        m.tipo,
        m.subtipo,
        m.fecha,
        m.numero_referencia,
        m.observacion,
        m.estado,
        t.nombre AS tercero_nombre,
        t.documento AS tercero_documento,
        bo.nombre AS bodega_origen_nombre,
        bd.nombre AS bodega_destino_nombre,
        ma.consecutivo AS consecutivo_anulado
      FROM movimientos m
      LEFT JOIN terceros t ON t.id = m.id_tercero
      LEFT JOIN bodegas bo ON bo.id = m.id_bodega_origen
      LEFT JOIN bodegas bd ON bd.id = m.id_bodega_destino
      LEFT JOIN movimientos ma ON ma.id = m.id_movimiento_anulado
      WHERE m.id = ?`
    )
    .get<MovimientoHeaderRow>(input.idMovimiento);

  if (!mov) {
    throw new DomainError('NO_ENCONTRADO', 'El movimiento seleccionado no existe.');
  }

  const lineas = db
    .prepare(
      `SELECT
        md.id,
        p.sku AS producto_sku,
        p.nombre AS producto_nombre,
        u.abreviatura AS unidad_abreviatura,
        u.permite_decimales,
        b.nombre AS bodega_nombre,
        md.direccion,
        md.cantidad,
        md.costo_unitario,
        md.precio_unitario,
        md.valor_total
      FROM movimientos_detalle md
      INNER JOIN productos p ON p.id = md.id_producto
      INNER JOIN unidades_medida u ON u.id = p.id_unidad
      INNER JOIN bodegas b ON b.id = md.id_bodega
      WHERE md.id_movimiento = ?
      ORDER BY md.id ASC`
    )
    .all<MovimientoLineaRow>(mov.id);

  const ruta = await solicitarRutaGuardado(
    `Comprobante_${mov.consecutivo}`,
    input.formato,
    rutaDestino
  );
  if (!ruta) {
    return { cancelado: true };
  }

  let totalUnidades = ZERO;
  let totalValor = ZERO;

  // En traslados cada producto genera 2 líneas (SALIDA origen + ENTRADA destino)
  const lineasParaTotal =
    mov.tipo === 'TRASLADO' ? lineas.filter((l) => l.direccion === 'SALIDA') : lineas;

  for (const l of lineasParaTotal) {
    totalUnidades = add(totalUnidades, l.cantidad);
    totalValor = add(totalValor, l.valor_total);
  }

  const titulo = ETIQUETAS_TIPO_MOVIMIENTO[mov.tipo] ?? 'Comprobante de Movimiento';
  const metadatos: Array<{ label: string; value: string }> = [
    { label: 'Tipo', value: mov.subtipo ? `${mov.tipo} (${mov.subtipo})` : mov.tipo },
    { label: 'Estado', value: mov.estado === 'ANULADO' ? 'ANULADO' : 'ACTIVO' }
  ];

  if (mov.tercero_nombre) {
    metadatos.push({
      label: 'Tercero',
      value: mov.tercero_documento
        ? `${mov.tercero_nombre} (${mov.tercero_documento})`
        : mov.tercero_nombre
    });
  }
  if (mov.bodega_origen_nombre) {
    metadatos.push({ label: 'Bodega Origen', value: mov.bodega_origen_nombre });
  }
  if (mov.bodega_destino_nombre) {
    metadatos.push({ label: 'Bodega Destino', value: mov.bodega_destino_nombre });
  }
  if (mov.numero_referencia) {
    metadatos.push({ label: 'Referencia', value: mov.numero_referencia });
  }
  if (mov.consecutivo_anulado) {
    metadatos.push({ label: 'Anula documento', value: mov.consecutivo_anulado });
  }

  const pdfSpec: PdfDocumentSpec = {
    titulo,
    consecutivo: mov.consecutivo,
    fechaDocumento: fmtFechaHora(mov.fecha),
    orientacion: 'portrait',
    metadatos,
    columnas: [
      { key: 'sku', label: 'SKU', width: '12%', mono: true },
      { key: 'producto', label: 'Producto' },
      { key: 'bodega', label: 'Bodega', width: '16%' },
      { key: 'direccion', label: 'Dir.', align: 'center', width: '9%' },
      { key: 'unidad', label: 'Und.', align: 'center', width: '7%' },
      { key: 'cantidad', label: 'Cantidad', align: 'right', width: '11%' },
      { key: 'costoUnitario', label: 'Costo Unit.', align: 'right', width: '14%' },
      { key: 'valorTotal', label: 'Valor Total', align: 'right', width: '15%' }
    ],
    filas: lineas.map((l) => {
      const decCant = l.permite_decimales === 1 ? decimalesCantidad : 0;
      return {
        sku: l.producto_sku,
        producto: l.producto_nombre,
        bodega: l.bodega_nombre,
        direccion: l.direccion,
        unidad: l.unidad_abreviatura,
        cantidad: fmtCantidadPdf(l.cantidad, decCant),
        costoUnitario: fmtMonedaPdf(l.costo_unitario, empresa.monedaSimbolo, decimalesMoneda),
        valorTotal: fmtMonedaPdf(l.valor_total, empresa.monedaSimbolo, decimalesMoneda)
      };
    }),
    totales: [
      {
        label: 'Total Unidades',
        value: fmtCantidadPdf(totalUnidades.toFixed(), decimalesCantidad)
      },
      {
        label: 'VALOR TOTAL DEL DOCUMENTO',
        value: fmtMonedaPdf(totalValor.toFixed(), empresa.monedaSimbolo, decimalesMoneda),
        destacado: true
      }
    ],
    observacion: mov.observacion
  };

  const tabularSpec: TabularExportSpec = {
    sheetName: `Comprobante ${mov.consecutivo}`,
    decimalesCantidad,
    decimalesMoneda,
    monedaSimbolo: empresa.monedaSimbolo,
    columns: [
      { key: 'consecutivo', header: 'Consecutivo', type: 'text', width: 16 },
      { key: 'fecha', header: 'Fecha', type: 'date', width: 20 },
      { key: 'tipo', header: 'Tipo', type: 'text', width: 16 },
      { key: 'subtipo', header: 'Subtipo', type: 'text', width: 16 },
      { key: 'estado', header: 'Estado', type: 'text', width: 12 },
      { key: 'tercero', header: 'Tercero', type: 'text', width: 24 },
      { key: 'bodega', header: 'Bodega', type: 'text', width: 20 },
      { key: 'direccion', header: 'Dirección', type: 'text', width: 12 },
      { key: 'sku', header: 'SKU', type: 'text', width: 16 },
      { key: 'producto', header: 'Producto', type: 'text', width: 32 },
      { key: 'unidad', header: 'Unidad', type: 'text', width: 10 },
      { key: 'cantidad', header: 'Cantidad', type: 'number', width: 14 },
      { key: 'costoUnitario', header: 'Costo Unitario', type: 'currency', width: 16 },
      { key: 'precioUnitario', header: 'Precio Unitario', type: 'currency', width: 16 },
      { key: 'valorTotal', header: 'Valor Total', type: 'currency', width: 18 }
    ],
    rows: lineas.map((l) => ({
      consecutivo: mov.consecutivo,
      fecha: fmtFechaHora(mov.fecha),
      tipo: mov.tipo,
      subtipo: mov.subtipo ?? '',
      estado: mov.estado,
      tercero: mov.tercero_nombre ?? '',
      bodega: l.bodega_nombre,
      direccion: l.direccion,
      sku: l.producto_sku,
      producto: l.producto_nombre,
      unidad: l.unidad_abreviatura,
      cantidad: l.cantidad,
      costoUnitario: l.costo_unitario,
      precioUnitario: l.precio_unitario ?? null,
      valorTotal: l.valor_total
    }))
  };

  return ejecutarExportacion(input.formato, ruta, empresa, pdfSpec, tabularSpec);
}

// ============================================================================
// 2. Exportar Kardex (Landscape en PDF por sus 12 columnas)
// ============================================================================
export async function exportarKardex(
  db: AppDatabase,
  input: ExportarKardexInput,
  rutaDestino?: string
): Promise<ExportacionResult> {
  const { empresa, decimalesCantidad, decimalesMoneda } = obtenerConfigEmpresa(db);
  const { filtro } = input;
  const kardex = consultarKardex(db, filtro);
  const prod = kardex.producto;

  const nombreBase = prod ? `Kardex_${prod.sku}` : 'Kardex_General';
  const ruta = await solicitarRutaGuardado(nombreBase, input.formato, rutaDestino);
  if (!ruta) {
    return { cancelado: true };
  }

  const decCantDefault = prod ? (prod.permiteDecimales ? decimalesCantidad : 0) : decimalesCantidad;

  const rangoTexto =
    filtro.fechaDesde || filtro.fechaHasta
      ? `${filtro.fechaDesde ? fmtSoloFecha(filtro.fechaDesde) : 'Inicio'} a ${filtro.fechaHasta ? fmtSoloFecha(filtro.fechaHasta) : 'Hoy'}`
      : 'Todo el historial';

  const esGeneral = prod === null;

  const pdfSpec: PdfDocumentSpec = {
    titulo: esGeneral ? 'Kardex General de Inventario' : 'Kardex de Inventario',
    subtitulo: prod ? `${prod.sku} — ${prod.nombre}` : 'Todos los productos',
    orientacion: 'landscape',
    metadatos: prod
      ? [
          { label: 'SKU', value: prod.sku },
          { label: 'Producto', value: prod.nombre },
          { label: 'Categoría', value: prod.categoriaNombre },
          { label: 'Unidad', value: prod.unidadAbreviatura },
          { label: 'Bodega', value: kardex.bodegaNombre },
          { label: 'Periodo', value: rangoTexto }
        ]
      : [
          { label: 'Alcance', value: 'Todos los productos' },
          { label: 'Bodega', value: kardex.bodegaNombre },
          { label: 'Periodo', value: rangoTexto },
          { label: 'Registros', value: String(kardex.filas.length) }
        ],
    columnas: [
      { key: 'fecha', label: 'Fecha y Hora', width: '10%' },
      ...(esGeneral ? [{ key: 'producto', label: 'Producto', width: '14%' }] : []),
      { key: 'consecutivo', label: 'Documento', width: '9%', mono: true },
      { key: 'detalle', label: 'Detalle / Tercero', width: esGeneral ? '14%' : '17%' },
      { key: 'entCant', label: 'Ent. Cant.', align: 'right' },
      { key: 'entCosto', label: 'Ent. C. Unit.', align: 'right' },
      { key: 'entValor', label: 'Ent. Valor', align: 'right' },
      { key: 'salCant', label: 'Sal. Cant.', align: 'right' },
      { key: 'salCosto', label: 'Sal. C. Unit.', align: 'right' },
      { key: 'salValor', label: 'Sal. Valor', align: 'right' },
      { key: 'saldoCant', label: 'Saldo Cant.', align: 'right' },
      { key: 'saldoCosto', label: 'Costo Prom.', align: 'right' },
      { key: 'saldoValor', label: 'Valor Saldo', align: 'right' }
    ],
    filas: kardex.filas.map((f) => {
      const decFila = f.permiteDecimales ? decimalesCantidad : 0;
      return {
        fecha: fmtFechaHora(f.fecha),
        producto: `${f.productoSku} — ${f.productoNombre}`,
        consecutivo: f.consecutivo,
        detalle: f.estadoMovimiento === 'ANULADO' ? `${f.detalleTercero} [ANULADO]` : f.detalleTercero,
        entCant: f.entradaCantidad ? fmtCantidadPdf(f.entradaCantidad, decFila) : '—',
        entCosto: f.entradaCostoUnitario
          ? fmtMonedaPdf(f.entradaCostoUnitario, empresa.monedaSimbolo, decimalesMoneda)
          : '—',
        entValor: f.entradaValorTotal
          ? fmtMonedaPdf(f.entradaValorTotal, empresa.monedaSimbolo, decimalesMoneda)
          : '—',
        salCant: f.salidaCantidad ? fmtCantidadPdf(f.salidaCantidad, decFila) : '—',
        salCosto: f.salidaCostoUnitario
          ? fmtMonedaPdf(f.salidaCostoUnitario, empresa.monedaSimbolo, decimalesMoneda)
          : '—',
        salValor: f.salidaValorTotal
          ? fmtMonedaPdf(f.salidaValorTotal, empresa.monedaSimbolo, decimalesMoneda)
          : '—',
        saldoCant: fmtCantidadPdf(f.saldoCantidad, decFila),
        saldoCosto: fmtMonedaPdf(f.saldoCostoPromedio, empresa.monedaSimbolo, decimalesMoneda),
        saldoValor: fmtMonedaPdf(f.saldoValorTotal, empresa.monedaSimbolo, decimalesMoneda)
      };
    })
  };

  const tabularSpec: TabularExportSpec = {
    sheetName: prod ? `Kardex ${prod.sku}` : 'Kardex General',
    decimalesCantidad: decCantDefault,
    decimalesMoneda,
    monedaSimbolo: empresa.monedaSimbolo,
    columns: [
      { key: 'fecha', header: 'Fecha y Hora', type: 'date', width: 18 },
      ...(esGeneral
        ? [
            { key: 'sku', header: 'SKU', type: 'text' as const, width: 14 },
            { key: 'producto', header: 'Producto', type: 'text' as const, width: 26 }
          ]
        : []),
      { key: 'consecutivo', header: 'Documento', type: 'text', width: 14 },
      { key: 'detalle', header: 'Detalle / Tercero', type: 'text', width: 30 },
      { key: 'entCant', header: 'Entrada Cantidad', type: 'number', width: 15 },
      { key: 'entCosto', header: 'Entrada Costo Unitario', type: 'currency', width: 18 },
      { key: 'entValor', header: 'Entrada Valor Total', type: 'currency', width: 18 },
      { key: 'salCant', header: 'Salida Cantidad', type: 'number', width: 15 },
      { key: 'salCosto', header: 'Salida Costo Unitario', type: 'currency', width: 18 },
      { key: 'salValor', header: 'Salida Valor Total', type: 'currency', width: 18 },
      { key: 'saldoCant', header: 'Saldo Cantidad', type: 'number', width: 15 },
      { key: 'saldoCosto', header: 'Saldo Costo Promedio', type: 'currency', width: 18 },
      { key: 'saldoValor', header: 'Saldo Valor Total', type: 'currency', width: 18 }
    ],
    rows: kardex.filas.map((f) => ({
      fecha: fmtFechaHora(f.fecha),
      sku: f.productoSku,
      producto: f.productoNombre,
      consecutivo: f.consecutivo,
      detalle: f.estadoMovimiento === 'ANULADO' ? `${f.detalleTercero} [ANULADO]` : f.detalleTercero,
      entCant: f.entradaCantidad,
      entCosto: f.entradaCostoUnitario,
      entValor: f.entradaValorTotal,
      salCant: f.salidaCantidad,
      salCosto: f.salidaCostoUnitario,
      salValor: f.salidaValorTotal,
      saldoCant: f.saldoCantidad,
      saldoCosto: f.saldoCostoPromedio,
      saldoValor: f.saldoValorTotal
    }))
  };

  return ejecutarExportacion(input.formato, ruta, empresa, pdfSpec, tabularSpec);
}

// ============================================================================
// 3. Exportar Planilla de Toma Física
// ============================================================================
export async function exportarPlanillaTomaFisica(
  db: AppDatabase,
  input: ExportarPlanillaTomaFisicaInput,
  rutaDestino?: string
): Promise<ExportacionResult> {
  const { empresa, decimalesCantidad, decimalesMoneda } = obtenerConfigEmpresa(db);

  const toma = db
    .prepare(
      `SELECT
        tf.id,
        tf.consecutivo,
        b.nombre AS bodega_nombre,
        c.nombre AS categoria_nombre,
        tf.fecha_inicio,
        tf.fecha_cierre,
        tf.estado,
        tf.ocultar_stock_teorico,
        tf.observacion
      FROM tomas_fisicas tf
      INNER JOIN bodegas b ON b.id = tf.id_bodega
      LEFT JOIN categorias c ON c.id = tf.id_categoria
      WHERE tf.id = ?`
    )
    .get<TomaFisicaHeaderRow>(input.idTomaFisica);

  if (!toma) {
    throw new DomainError('NO_ENCONTRADO', 'La toma física seleccionada no existe.');
  }

  const items = db
    .prepare(
      `SELECT
        p.sku,
        p.codigo_barras,
        p.nombre AS producto_nombre,
        c.nombre AS categoria_nombre,
        u.abreviatura AS unidad_abreviatura,
        u.permite_decimales,
        tfd.stock_teorico,
        tfd.stock_fisico,
        tfd.diferencia,
        tfd.costo_unitario_momento,
        tfd.valor_diferencia,
        tfd.aprobado
      FROM tomas_fisicas_detalle tfd
      INNER JOIN productos p ON p.id = tfd.id_producto
      INNER JOIN categorias c ON c.id = p.id_categoria
      INNER JOIN unidades_medida u ON u.id = p.id_unidad
      WHERE tfd.id_toma_fisica = ?
      ORDER BY p.nombre ASC`
    )
    .all<TomaFisicaItemRow>(toma.id);

  const ruta = await solicitarRutaGuardado(
    `Planilla_TomaFisica_${toma.consecutivo}`,
    input.formato,
    rutaDestino
  );
  if (!ruta) {
    return { cancelado: true };
  }

  const ocultarTeorico = toma.ocultar_stock_teorico === 1;

  const metadatos: Array<{ label: string; value: string }> = [
    { label: 'Bodega', value: toma.bodega_nombre },
    { label: 'Categoría', value: toma.categoria_nombre ?? 'Todas las categorías' },
    { label: 'Estado', value: toma.estado },
    { label: 'Modo Conteo', value: ocultarTeorico ? 'Conteo ciego (teórico oculto)' : 'Estándar' },
    { label: 'Total Productos', value: String(items.length) }
  ];

  let pdfCols: PdfColumn[];
  let pdfRows: Array<Record<string, string>>;
  let pdfTotales: PdfDocumentSpec['totales'];

  if (ocultarTeorico) {
    pdfCols = [
      { key: 'sku', label: 'SKU', width: '13%', mono: true },
      { key: 'codigoBarras', label: 'Cód. Barras', width: '16%', mono: true },
      { key: 'producto', label: 'Producto' },
      { key: 'categoria', label: 'Categoría', width: '16%' },
      { key: 'unidad', label: 'Und.', align: 'center', width: '7%' },
      { key: 'conteoFisico', label: 'Conteo Físico', align: 'center', width: '16%' }
    ];
    pdfRows = items.map((item) => {
      const decCant = item.permite_decimales === 1 ? decimalesCantidad : 0;
      return {
        sku: item.sku,
        codigoBarras: item.codigo_barras ?? '—',
        producto: item.producto_nombre,
        categoria: item.categoria_nombre,
        unidad: item.unidad_abreviatura,
        conteoFisico:
          item.stock_fisico !== null
            ? fmtCantidadPdf(item.stock_fisico, decCant)
            : '________________'
      };
    });
  } else {
    let valorNetoDif = ZERO;
    for (const item of items) {
      if (item.valor_diferencia !== null) {
        valorNetoDif = add(valorNetoDif, item.valor_diferencia);
      }
    }

    pdfCols = [
      { key: 'sku', label: 'SKU', width: '11%', mono: true },
      { key: 'producto', label: 'Producto' },
      { key: 'unidad', label: 'Und.', align: 'center', width: '6%' },
      { key: 'stockTeorico', label: 'Teórico', align: 'right', width: '10%' },
      { key: 'stockFisico', label: 'Físico', align: 'right', width: '11%' },
      { key: 'diferencia', label: 'Diferencia', align: 'right', width: '11%' },
      { key: 'costoUnit', label: 'Costo Unit.', align: 'right', width: '12%' },
      { key: 'valorDif', label: 'Valor Dif.', align: 'right', width: '13%' }
    ];
    pdfRows = items.map((item) => {
      const decCant = item.permite_decimales === 1 ? decimalesCantidad : 0;
      return {
        sku: item.sku,
        producto: item.producto_nombre,
        unidad: item.unidad_abreviatura,
        stockTeorico: fmtCantidadPdf(item.stock_teorico, decCant),
        stockFisico:
          item.stock_fisico !== null ? fmtCantidadPdf(item.stock_fisico, decCant) : '________',
        diferencia:
          item.diferencia !== null ? fmtCantidadPdf(item.diferencia, decCant) : '—',
        costoUnit: fmtMonedaPdf(
          item.costo_unitario_momento,
          empresa.monedaSimbolo,
          decimalesMoneda
        ),
        valorDif:
          item.valor_diferencia !== null
            ? fmtMonedaPdf(item.valor_diferencia, empresa.monedaSimbolo, decimalesMoneda)
            : '—'
      };
    });
    pdfTotales = [
      {
        label: 'Valor Neto de Diferencias',
        value: fmtMonedaPdf(valorNetoDif.toFixed(), empresa.monedaSimbolo, decimalesMoneda),
        destacado: true
      }
    ];
  }

  const pdfSpec: PdfDocumentSpec = {
    titulo: 'Planilla de Toma Física',
    consecutivo: toma.consecutivo,
    fechaDocumento: fmtFechaHora(toma.fecha_inicio),
    orientacion: 'portrait',
    metadatos,
    columnas: pdfCols,
    filas: pdfRows,
    totales: pdfTotales,
    observacion: toma.observacion,
    firmas: ['Realizó Conteo', 'Verificó Bodega', 'Aprobó Conciliación']
  };

  const tabularSpec: TabularExportSpec = ocultarTeorico
    ? {
        sheetName: `Planilla ${toma.consecutivo}`,
        decimalesCantidad,
        decimalesMoneda,
        monedaSimbolo: empresa.monedaSimbolo,
        columns: [
          { key: 'sku', header: 'SKU', type: 'text', width: 16 },
          { key: 'codigoBarras', header: 'Código de Barras', type: 'text', width: 18 },
          { key: 'producto', header: 'Producto', type: 'text', width: 34 },
          { key: 'categoria', header: 'Categoría', type: 'text', width: 20 },
          { key: 'unidad', header: 'Unidad', type: 'text', width: 10 },
          { key: 'conteoFisico', header: 'Conteo Físico', type: 'number', width: 16 }
        ],
        rows: items.map((item) => ({
          sku: item.sku,
          codigoBarras: item.codigo_barras ?? '',
          producto: item.producto_nombre,
          categoria: item.categoria_nombre,
          unidad: item.unidad_abreviatura,
          conteoFisico: item.stock_fisico
        }))
      }
    : {
        sheetName: `Planilla ${toma.consecutivo}`,
        decimalesCantidad,
        decimalesMoneda,
        monedaSimbolo: empresa.monedaSimbolo,
        columns: [
          { key: 'sku', header: 'SKU', type: 'text', width: 16 },
          { key: 'codigoBarras', header: 'Código de Barras', type: 'text', width: 18 },
          { key: 'producto', header: 'Producto', type: 'text', width: 32 },
          { key: 'categoria', header: 'Categoría', type: 'text', width: 20 },
          { key: 'unidad', header: 'Unidad', type: 'text', width: 10 },
          { key: 'stockTeorico', header: 'Stock Teórico', type: 'number', width: 15 },
          { key: 'stockFisico', header: 'Stock Físico', type: 'number', width: 15 },
          { key: 'diferencia', header: 'Diferencia', type: 'number', width: 15 },
          { key: 'costoUnit', header: 'Costo Unitario', type: 'currency', width: 16 },
          { key: 'valorDif', header: 'Valor Diferencia', type: 'currency', width: 18 },
          { key: 'aprobado', header: 'Aprobado', type: 'text', width: 12 }
        ],
        rows: items.map((item) => ({
          sku: item.sku,
          codigoBarras: item.codigo_barras ?? '',
          producto: item.producto_nombre,
          categoria: item.categoria_nombre,
          unidad: item.unidad_abreviatura,
          stockTeorico: item.stock_teorico,
          stockFisico: item.stock_fisico,
          diferencia: item.diferencia,
          costoUnit: item.costo_unitario_momento,
          valorDif: item.valor_diferencia,
          aprobado: item.aprobado === 1 ? 'Sí' : 'No'
        }))
      };

  return ejecutarExportacion(input.formato, ruta, empresa, pdfSpec, tabularSpec);
}

// ============================================================================
// 4. Exportar Inventario Valorizado Actual
// ============================================================================
export async function exportarInventarioValorizado(
  db: AppDatabase,
  input: ExportarInventarioValorizadoInput,
  rutaDestino?: string
): Promise<ExportacionResult> {
  const { empresa, decimalesCantidad, decimalesMoneda } = obtenerConfigEmpresa(db);
  const reporte = generarReporteInventarioValorizado(db, input.filtro);

  const ruta = await solicitarRutaGuardado('Inventario_Valorizado', input.formato, rutaDestino);
  if (!ruta) {
    return { cancelado: true };
  }

  const pdfSpec: PdfDocumentSpec = {
    titulo: 'Inventario Valorizado Actual',
    orientacion: 'portrait',
    metadatos: [
      { label: 'Bodega', value: reporte.bodegaNombre },
      { label: 'Categoría', value: reporte.categoriaNombre },
      { label: 'Referencias', value: String(reporte.totales.totalProductos) }
    ],
    columnas: [
      { key: 'sku', label: 'SKU', width: '11%', mono: true },
      { key: 'nombre', label: 'Producto' },
      { key: 'categoria', label: 'Categoría', width: '13%' },
      { key: 'unidad', label: 'Und.', align: 'center', width: '6%' },
      { key: 'stock', label: 'Stock', align: 'right', width: '9%' },
      { key: 'costoProm', label: 'Costo Prom.', align: 'right', width: '12%' },
      { key: 'costoTotal', label: 'Costo Total', align: 'right', width: '13%' },
      { key: 'precioVenta', label: 'Precio Venta', align: 'right', width: '12%' },
      { key: 'utilidad', label: 'Utilidad Proy.', align: 'right', width: '13%' }
    ],
    filas: reporte.filas.map((f) => ({
      sku: f.sku,
      nombre: f.nombre,
      categoria: f.categoriaNombre,
      unidad: f.unidadAbreviatura,
      stock: fmtCantidadPdf(f.stockActual, decimalesCantidad),
      costoProm: fmtMonedaPdf(f.costoPromedio, empresa.monedaSimbolo, decimalesMoneda),
      costoTotal: fmtMonedaPdf(f.costoTotal, empresa.monedaSimbolo, decimalesMoneda),
      precioVenta: fmtMonedaPdf(f.precioVenta, empresa.monedaSimbolo, decimalesMoneda),
      utilidad: fmtMonedaPdf(f.utilidadProyectada, empresa.monedaSimbolo, decimalesMoneda)
    })),
    totales: [
      {
        label: 'Total Unidades Físicas',
        value: fmtCantidadPdf(reporte.totales.totalUnidades, decimalesCantidad)
      },
      {
        label: 'Costo Total del Inventario',
        value: fmtMonedaPdf(reporte.totales.totalCosto, empresa.monedaSimbolo, decimalesMoneda)
      },
      {
        label: 'Valor Potencial a Venta',
        value: fmtMonedaPdf(
          reporte.totales.totalValorVenta,
          empresa.monedaSimbolo,
          decimalesMoneda
        )
      },
      {
        label: 'Utilidad Proyectada Total',
        value: fmtMonedaPdf(
          reporte.totales.totalUtilidadProyectada,
          empresa.monedaSimbolo,
          decimalesMoneda
        ),
        destacado: true
      }
    ]
  };

  const tabularSpec: TabularExportSpec = {
    sheetName: 'Inventario Valorizado',
    decimalesCantidad,
    decimalesMoneda,
    monedaSimbolo: empresa.monedaSimbolo,
    columns: [
      { key: 'sku', header: 'SKU', type: 'text', width: 16 },
      { key: 'nombre', header: 'Producto', type: 'text', width: 32 },
      { key: 'categoria', header: 'Categoría', type: 'text', width: 20 },
      { key: 'unidad', header: 'Unidad', type: 'text', width: 10 },
      { key: 'stockActual', header: 'Stock Actual', type: 'number', width: 14 },
      { key: 'costoPromedio', header: 'Costo Promedio', type: 'currency', width: 16 },
      { key: 'costoTotal', header: 'Costo Total', type: 'currency', width: 18 },
      { key: 'precioVenta', header: 'Precio Venta', type: 'currency', width: 16 },
      { key: 'valorVenta', header: 'Valor a Venta', type: 'currency', width: 18 },
      { key: 'utilidadProyectada', header: 'Utilidad Proyectada', type: 'currency', width: 20 }
    ],
    rows: reporte.filas.map((f) => ({
      sku: f.sku,
      nombre: f.nombre,
      categoria: f.categoriaNombre,
      unidad: f.unidadAbreviatura,
      stockActual: f.stockActual,
      costoPromedio: f.costoPromedio,
      costoTotal: f.costoTotal,
      precioVenta: f.precioVenta,
      valorVenta: f.valorVenta,
      utilidadProyectada: f.utilidadProyectada
    }))
  };

  return ejecutarExportacion(input.formato, ruta, empresa, pdfSpec, tabularSpec);
}

// ============================================================================
// 5. Exportar Reporte de Reabastecimiento
// ============================================================================
export async function exportarReabastecimiento(
  db: AppDatabase,
  input: ExportarReabastecimientoInput,
  rutaDestino?: string
): Promise<ExportacionResult> {
  const { empresa, decimalesCantidad, decimalesMoneda } = obtenerConfigEmpresa(db);
  const reporte = generarReporteReabastecimiento(db, input.filtro);

  const ruta = await solicitarRutaGuardado('Reporte_Reabastecimiento', input.formato, rutaDestino);
  if (!ruta) {
    return { cancelado: true };
  }

  const pdfSpec: PdfDocumentSpec = {
    titulo: 'Reporte de Reabastecimiento',
    subtitulo: 'Productos por debajo del stock mínimo',
    orientacion: 'portrait',
    metadatos: [
      { label: 'Bodega', value: reporte.bodegaNombre },
      { label: 'Categoría', value: reporte.categoriaNombre },
      { label: 'Productos a Pedir', value: String(reporte.totales.totalProductos) }
    ],
    columnas: [
      { key: 'sku', label: 'SKU', width: '11%', mono: true },
      { key: 'nombre', label: 'Producto' },
      { key: 'categoria', label: 'Categoría', width: '14%' },
      { key: 'unidad', label: 'Und.', align: 'center', width: '6%' },
      { key: 'stockActual', label: 'Stock Act.', align: 'right', width: '10%' },
      { key: 'stockMin', label: 'Stock Mín.', align: 'right', width: '10%' },
      { key: 'stockMax', label: 'Stock Máx.', align: 'right', width: '10%' },
      { key: 'cantidadSugerida', label: 'Cant. Sugerida', align: 'right', width: '11%' },
      { key: 'costoEstimado', label: 'Costo Est.', align: 'right', width: '13%' }
    ],
    filas: reporte.filas.map((f) => ({
      sku: f.sku,
      nombre: f.nombre,
      categoria: f.categoriaNombre,
      unidad: f.unidadAbreviatura,
      stockActual: fmtCantidadPdf(f.stockActual, decimalesCantidad),
      stockMin: fmtCantidadPdf(f.stockMin, decimalesCantidad),
      stockMax: fmtCantidadPdf(f.stockMax, decimalesCantidad),
      cantidadSugerida: fmtCantidadPdf(f.cantidadSugerida, decimalesCantidad),
      costoEstimado: fmtMonedaPdf(f.costoEstimadoPedido, empresa.monedaSimbolo, decimalesMoneda)
    })),
    totales: [
      {
        label: 'Total Unidades Sugeridas a Pedir',
        value: fmtCantidadPdf(reporte.totales.totalUnidadesSugeridas, decimalesCantidad)
      },
      {
        label: 'Costo Estimado de Reabastecimiento',
        value: fmtMonedaPdf(
          reporte.totales.totalCostoEstimado,
          empresa.monedaSimbolo,
          decimalesMoneda
        ),
        destacado: true
      }
    ],
    mensajeVacio: 'Todos los productos activos se encuentran por encima de su stock mínimo.'
  };

  const tabularSpec: TabularExportSpec = {
    sheetName: 'Reabastecimiento',
    decimalesCantidad,
    decimalesMoneda,
    monedaSimbolo: empresa.monedaSimbolo,
    columns: [
      { key: 'sku', header: 'SKU', type: 'text', width: 16 },
      { key: 'nombre', header: 'Producto', type: 'text', width: 32 },
      { key: 'categoria', header: 'Categoría', type: 'text', width: 20 },
      { key: 'unidad', header: 'Unidad', type: 'text', width: 10 },
      { key: 'stockActual', header: 'Stock Actual', type: 'number', width: 14 },
      { key: 'stockMin', header: 'Stock Mínimo', type: 'number', width: 14 },
      { key: 'stockMax', header: 'Stock Máximo', type: 'number', width: 14 },
      { key: 'cantidadSugerida', header: 'Cantidad Sugerida a Pedir', type: 'number', width: 22 },
      { key: 'costoPromedio', header: 'Costo Promedio', type: 'currency', width: 16 },
      { key: 'costoEstimadoPedido', header: 'Costo Estimado Pedido', type: 'currency', width: 20 }
    ],
    rows: reporte.filas.map((f) => ({
      sku: f.sku,
      nombre: f.nombre,
      categoria: f.categoriaNombre,
      unidad: f.unidadAbreviatura,
      stockActual: f.stockActual,
      stockMin: f.stockMin,
      stockMax: f.stockMax,
      cantidadSugerida: f.cantidadSugerida,
      costoPromedio: f.costoPromedio,
      costoEstimadoPedido: f.costoEstimadoPedido
    }))
  };

  return ejecutarExportacion(input.formato, ruta, empresa, pdfSpec, tabularSpec);
}

// ============================================================================
// 6. Exportar Histórico de Movimientos por Periodo
// ============================================================================
export async function exportarHistoricoMovimientos(
  db: AppDatabase,
  input: ExportarHistoricoMovimientosInput,
  rutaDestino?: string
): Promise<ExportacionResult> {
  const { empresa, decimalesCantidad, decimalesMoneda } = obtenerConfigEmpresa(db);
  const reporte = generarReporteHistoricoMovimientos(db, input.filtro);

  const ruta = await solicitarRutaGuardado(
    `Historico_Movimientos_${reporte.agruparPor}`,
    input.formato,
    rutaDestino
  );
  if (!ruta) {
    return { cancelado: true };
  }

  const etiquetaCriterio =
    reporte.agruparPor === 'FECHA'
      ? 'Fecha'
      : reporte.agruparPor === 'CATEGORIA'
        ? 'Categoría'
        : 'Proveedor / Tercero';

  const pdfSpec: PdfDocumentSpec = {
    titulo: 'Histórico de Movimientos por Periodo',
    subtitulo: `Agrupado por ${etiquetaCriterio} (excluye documentos anulados)`,
    orientacion: 'portrait',
    metadatos: [
      { label: 'Desde', value: fmtSoloFecha(reporte.fechaDesde) },
      { label: 'Hasta', value: fmtSoloFecha(reporte.fechaHasta) },
      { label: 'Agrupación', value: etiquetaCriterio }
    ],
    columnas: [
      { key: 'grupo', label: etiquetaCriterio },
      { key: 'entCant', label: 'Cant. Entradas', align: 'right', width: '13%' },
      { key: 'entVal', label: 'Valor Entradas', align: 'right', width: '15%' },
      { key: 'salCant', label: 'Cant. Salidas', align: 'right', width: '13%' },
      { key: 'salVal', label: 'Valor Salidas', align: 'right', width: '15%' },
      { key: 'balCant', label: 'Balance Cant.', align: 'right', width: '13%' },
      { key: 'balVal', label: 'Balance Valor', align: 'right', width: '15%' }
    ],
    filas: reporte.filas.map((f) => ({
      grupo: f.etiquetaGrupo,
      entCant: fmtCantidadPdf(f.entradasCantidad, decimalesCantidad),
      entVal: fmtMonedaPdf(f.entradasValor, empresa.monedaSimbolo, decimalesMoneda),
      salCant: fmtCantidadPdf(f.salidasCantidad, decimalesCantidad),
      salVal: fmtMonedaPdf(f.salidasValor, empresa.monedaSimbolo, decimalesMoneda),
      balCant: fmtCantidadPdf(f.balanceCantidad, decimalesCantidad),
      balVal: fmtMonedaPdf(f.balanceValor, empresa.monedaSimbolo, decimalesMoneda)
    })),
    totales: [
      {
        label: 'Total Entradas',
        value: `${fmtCantidadPdf(reporte.totales.entradasCantidad, decimalesCantidad)} und. · ${fmtMonedaPdf(reporte.totales.entradasValor, empresa.monedaSimbolo, decimalesMoneda)}`
      },
      {
        label: 'Total Salidas',
        value: `${fmtCantidadPdf(reporte.totales.salidasCantidad, decimalesCantidad)} und. · ${fmtMonedaPdf(reporte.totales.salidasValor, empresa.monedaSimbolo, decimalesMoneda)}`
      },
      {
        label: 'Balance Neto del Periodo',
        value: `${fmtCantidadPdf(reporte.totales.balanceCantidad, decimalesCantidad)} und. · ${fmtMonedaPdf(reporte.totales.balanceValor, empresa.monedaSimbolo, decimalesMoneda)}`,
        destacado: true
      }
    ]
  };

  const tabularSpec: TabularExportSpec = {
    sheetName: 'Histórico Movimientos',
    decimalesCantidad,
    decimalesMoneda,
    monedaSimbolo: empresa.monedaSimbolo,
    columns: [
      { key: 'etiquetaGrupo', header: etiquetaCriterio, type: 'text', width: 28 },
      { key: 'entradasCantidad', header: 'Cantidad Entradas', type: 'number', width: 18 },
      { key: 'entradasValor', header: 'Valor Entradas', type: 'currency', width: 18 },
      { key: 'salidasCantidad', header: 'Cantidad Salidas', type: 'number', width: 18 },
      { key: 'salidasValor', header: 'Valor Salidas', type: 'currency', width: 18 },
      { key: 'balanceCantidad', header: 'Balance Cantidad', type: 'number', width: 18 },
      { key: 'balanceValor', header: 'Balance Valor', type: 'currency', width: 18 }
    ],
    rows: reporte.filas.map((f) => ({
      etiquetaGrupo: f.etiquetaGrupo,
      entradasCantidad: f.entradasCantidad,
      entradasValor: f.entradasValor,
      salidasCantidad: f.salidasCantidad,
      salidasValor: f.salidasValor,
      balanceCantidad: f.balanceCantidad,
      balanceValor: f.balanceValor
    }))
  };

  return ejecutarExportacion(input.formato, ruta, empresa, pdfSpec, tabularSpec);
}
