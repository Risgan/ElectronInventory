import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({
  app: {
    getPath: () => os.tmpdir()
  },
  dialog: {
    showOpenDialog: vi.fn(),
    showSaveDialog: vi.fn()
  },
  BrowserWindow: {
    getFocusedWindow: () => null
  }
}));

import { createMemoryDatabase, type AppDatabase } from '../../src/main/db/connection';
import { actualizarPerfilEmpresa } from '../../src/main/modules/configuracion/configuracion.service';
import {
  generarArchivoCsv,
  generarArchivoExcel,
  type TabularExportSpec
} from '../../src/main/modules/exportacion/excel-csv-builder';
import {
  exportarComprobanteMovimiento,
  exportarHistoricoMovimientos,
  exportarInventarioValorizado,
  exportarKardex,
  exportarPlanillaTomaFisica,
  exportarReabastecimiento
} from '../../src/main/modules/exportacion/exportacion.service';
import { construirHtmlPdf } from '../../src/main/modules/exportacion/pdf-builder';
import { listarBodegas } from '../../src/main/modules/maestros/bodegas.service';
import { crearCategoria } from '../../src/main/modules/maestros/categorias.service';
import { crearProducto } from '../../src/main/modules/maestros/productos.service';
import { crearTercero } from '../../src/main/modules/maestros/terceros.service';
import { listarUnidades } from '../../src/main/modules/maestros/unidades.service';
import { registrarEntrada, registrarSalida } from '../../src/main/modules/operaciones/operaciones.service';
import { actualizarConteoToma, crearTomaFisica } from '../../src/main/modules/toma-fisica/toma-fisica.service';

async function leerYValidarExcelSinMerges(rutaArchivo: string): Promise<ExcelJS.Worksheet> {
  expect(fs.existsSync(rutaArchivo)).toBe(true);
  expect(fs.statSync(rutaArchivo).size).toBeGreaterThan(0);

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(rutaArchivo);

  expect(wb.worksheets).toHaveLength(1);
  const sheet = wb.worksheets[0];

  // Regla CA-M6-04: CERO celdas combinadas
  expect(sheet.hasMerges).toBe(false);
  const merges = (sheet.model as { merges?: string[] }).merges ?? [];
  expect(merges).toHaveLength(0);

  return sheet;
}

function leerYValidarCsvConBom(rutaArchivo: string): string[] {
  expect(fs.existsSync(rutaArchivo)).toBe(true);
  const rawBuf = fs.readFileSync(rutaArchivo);
  expect(rawBuf.length).toBeGreaterThan(3);

  // Verificar BOM UTF-8 exacto: EF BB BF
  expect(rawBuf[0]).toBe(0xef);
  expect(rawBuf[1]).toBe(0xbb);
  expect(rawBuf[2]).toBe(0xbf);

  const text = rawBuf.toString('utf8');
  expect(text.startsWith('\uFEFF')).toBe(true);

  return text
    .slice(1)
    .split(/\r?\n/)
    .filter((line) => line.length > 0);
}

describe('Integración — Motor de Exportación Excel (.xlsx), CSV (UTF-8 BOM) y plantilla PDF', () => {
  let tempDir: string;
  let db: AppDatabase;

  beforeAll(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'inv-qa-export-'));
  });

  afterAll(() => {
    if (tempDir && fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  beforeEach(() => {
    db = createMemoryDatabase();
  });

  afterEach(() => {
    db.close();
  });

  it('excel-csv-builder genera .xlsx sin celdas combinadas con encabezados en fila 1 y .csv con BOM UTF-8 y escape RFC 4180', async () => {
    const spec: TabularExportSpec = {
      sheetName: 'Prueba: QA / [Datos]',
      decimalesCantidad: 2,
      decimalesMoneda: 2,
      monedaSimbolo: '$',
      columns: [
        { key: 'sku', header: 'SKU', type: 'text' },
        { key: 'nombre', header: 'Producto', type: 'text' },
        { key: 'stock', header: 'Stock', type: 'number' },
        { key: 'costo', header: 'Costo Promedio', type: 'currency' }
      ],
      rows: [
        { sku: 'A-001', nombre: 'Cable UTP, Cat 6 "Pro"', stock: '12.50', costo: '1850.75' },
        { sku: 'A-002', nombre: 'Conector RJ45', stock: 100, costo: 350 }
      ]
    };

    const xlsxPath = path.join(tempDir, 'builder-directo.xlsx');
    const csvPath = path.join(tempDir, 'builder-directo.csv');

    await generarArchivoExcel(spec, xlsxPath);
    await generarArchivoCsv(spec, csvPath);

    // Verificar Excel
    const sheet = await leerYValidarExcelSinMerges(xlsxPath);
    expect(sheet.getRow(1).values).toEqual([undefined, 'SKU', 'Producto', 'Stock', 'Costo Promedio']);

    const row2 = sheet.getRow(2);
    expect(row2.getCell(1).value).toBe('A-001');
    expect(row2.getCell(2).value).toBe('Cable UTP, Cat 6 "Pro"');
    expect(row2.getCell(3).value).toBe(12.5);
    expect(typeof row2.getCell(3).value).toBe('number');
    expect(row2.getCell(4).value).toBe(1850.75);
    expect(typeof row2.getCell(4).value).toBe('number');

    const row3 = sheet.getRow(3);
    expect(row3.getCell(1).value).toBe('A-002');
    expect(row3.getCell(3).value).toBe(100);
    expect(row3.getCell(4).value).toBe(350);

    // Verificar CSV UTF-8 BOM y escape de comas/comillas
    const csvLines = leerYValidarCsvConBom(csvPath);
    expect(csvLines).toHaveLength(3);
    expect(csvLines[0]).toBe('SKU,Producto,Stock,Costo Promedio');
    expect(csvLines[1]).toBe('A-001,"Cable UTP, Cat 6 ""Pro""",12.5,1850.75');
    expect(csvLines[2]).toBe('A-002,Conector RJ45,100,350');
  });

  it('exportacion.service exporta reportes, Kardex, comprobante y planilla de toma física a .xlsx y .csv reales íntegros', async () => {
    actualizarPerfilEmpresa(db, {
      empresaNombre: 'Comercializadora Andina S.A.S.',
      empresaNit: '900123987-5',
      empresaDireccion: 'Av. Principal 100',
      empresaTelefono: '6017778899',
      empresaLogoPath: null,
      monedaCodigo: 'COP',
      monedaSimbolo: '$'
    });

    const cat = crearCategoria(db, { nombre: 'Iluminación' });
    const unidadUnd = listarUnidades(db, { soloActivas: true }).find((u) => u.abreviatura === 'UND')!;
    const bodega = listarBodegas(db, { soloActivas: true })[0];
    const prov = crearTercero(db, {
      tipo: 'PROVEEDOR',
      documento: '901000111',
      nombre: 'ElectroLum S.A.'
    });
    const cli = crearTercero(db, {
      tipo: 'CLIENTE',
      documento: '801000222',
      nombre: 'Obras Civiles S.A.'
    });

    const prod = crearProducto(db, {
      sku: 'LED-18W',
      codigoBarras: '7709998887776',
      nombre: 'Panel LED 18W Luz Blanca',
      idCategoria: cat.id,
      idUnidad: unidadUnd.id,
      stockMin: '15',
      stockMax: '50',
      precioVenta: '32000'
    });

    const hoyIso = new Date().toISOString();
    const hoySoloFecha = hoyIso.slice(0, 10);

    const ent = registrarEntrada(db, {
      idTercero: prov.id,
      idBodegaDestino: bodega.id,
      fecha: hoyIso,
      numeroReferencia: 'FAC-LED-01',
      items: [{ idProducto: prod.id, cantidad: '20', costoUnitario: '18000' }]
    });

    registrarSalida(db, {
      subtipo: 'VENTA',
      idTercero: cli.id,
      idBodegaOrigen: bodega.id,
      fecha: hoyIso,
      items: [{ idProducto: prod.id, cantidad: '10', precioUnitario: '32000' }]
    }); // Queda en 10 (< stockMin 15 -> aparece en reabastecimiento con sugerido 40)

    const toma = crearTomaFisica(db, {
      idBodega: bodega.id,
      ocultarStockTeorico: false,
      observacion: 'Auditoría iluminación'
    });
    actualizarConteoToma(db, {
      idTomaFisica: toma.id,
      items: [{ idDetalle: toma.items[0].id, stockFisico: '9', aprobado: true }]
    });

    // 1. Inventario Valorizado (.xlsx y .csv)
    const invXlsx = path.join(tempDir, 'inventario-valorizado.xlsx');
    const invCsv = path.join(tempDir, 'inventario-valorizado.csv');
    const resInvXlsx = await exportarInventarioValorizado(db, { filtro: {}, formato: 'XLSX' }, invXlsx);
    const resInvCsv = await exportarInventarioValorizado(db, { filtro: {}, formato: 'CSV' }, invCsv);
    expect(resInvXlsx).toEqual({ cancelado: false, rutaArchivo: invXlsx });
    expect(resInvCsv).toEqual({ cancelado: false, rutaArchivo: invCsv });

    const sheetInv = await leerYValidarExcelSinMerges(invXlsx);
    expect(sheetInv.getRow(1).getCell(1).value).toBe('SKU');
    expect(sheetInv.getRow(1).getCell(10).value).toBe('Utilidad Proyectada');
    expect(sheetInv.getRow(2).getCell(1).value).toBe('LED-18W');
    expect(sheetInv.getRow(2).getCell(5).value).toBe(10); // Stock Actual
    expect(sheetInv.getRow(2).getCell(6).value).toBe(18000); // Costo Promedio
    expect(sheetInv.getRow(2).getCell(7).value).toBe(180000); // Costo Total
    expect(sheetInv.getRow(2).getCell(10).value).toBe(140000); // Utilidad Proyectada (32000-18000)*10

    const linesInv = leerYValidarCsvConBom(invCsv);
    expect(linesInv[0]).toContain('SKU,Producto,Categoría,Unidad,Stock Actual');
    expect(linesInv[1]).toContain('LED-18W,Panel LED 18W Luz Blanca,Iluminación,UND,10,18000,180000,32000,320000,140000');

    // 2. Reabastecimiento (.xlsx y .csv)
    const reabXlsx = path.join(tempDir, 'reabastecimiento.xlsx');
    const reabCsv = path.join(tempDir, 'reabastecimiento.csv');
    await exportarReabastecimiento(db, { filtro: {}, formato: 'XLSX' }, reabXlsx);
    await exportarReabastecimiento(db, { filtro: {}, formato: 'CSV' }, reabCsv);

    const sheetReab = await leerYValidarExcelSinMerges(reabXlsx);
    expect(sheetReab.getRow(1).getCell(8).value).toBe('Cantidad Sugerida a Pedir');
    expect(sheetReab.getRow(2).getCell(1).value).toBe('LED-18W');
    expect(sheetReab.getRow(2).getCell(8).value).toBe(40); // 50 - 10
    expect(sheetReab.getRow(2).getCell(10).value).toBe(720000); // 40 * 18000
    expect(leerYValidarCsvConBom(reabCsv)).toHaveLength(2);

    // 3. Histórico de Movimientos (.xlsx y .csv)
    const histXlsx = path.join(tempDir, 'historico.xlsx');
    const histCsv = path.join(tempDir, 'historico.csv');
    await exportarHistoricoMovimientos(
      db,
      {
        filtro: { fechaDesde: hoySoloFecha, fechaHasta: hoySoloFecha, agruparPor: 'CATEGORIA' },
        formato: 'XLSX'
      },
      histXlsx
    );
    await exportarHistoricoMovimientos(
      db,
      {
        filtro: { fechaDesde: hoySoloFecha, fechaHasta: hoySoloFecha, agruparPor: 'CATEGORIA' },
        formato: 'CSV'
      },
      histCsv
    );

    const sheetHist = await leerYValidarExcelSinMerges(histXlsx);
    expect(sheetHist.getRow(1).getCell(1).value).toBe('Categoría');
    expect(sheetHist.getRow(2).getCell(1).value).toBe('Iluminación');
    expect(sheetHist.getRow(2).getCell(2).value).toBe(20); // Entradas
    expect(sheetHist.getRow(2).getCell(4).value).toBe(10); // Salidas
    expect(sheetHist.getRow(2).getCell(6).value).toBe(10); // Balance
    expect(leerYValidarCsvConBom(histCsv)).toHaveLength(2);

    // 4. Kardex (.xlsx y .csv)
    const kardexXlsx = path.join(tempDir, 'kardex.xlsx');
    const kardexCsv = path.join(tempDir, 'kardex.csv');
    await exportarKardex(db, { filtro: { idProducto: prod.id }, formato: 'XLSX' }, kardexXlsx);
    await exportarKardex(db, { filtro: { idProducto: prod.id }, formato: 'CSV' }, kardexCsv);

    const sheetKardex = await leerYValidarExcelSinMerges(kardexXlsx);
    expect(sheetKardex.getRow(1).getCell(2).value).toBe('Documento');
    expect(sheetKardex.getRow(2).getCell(2).value).toBe('ENT-0001');
    expect(sheetKardex.getRow(2).getCell(10).value).toBe(20); // Saldo tras entrada
    expect(sheetKardex.getRow(3).getCell(2).value).toBe('SAL-0001');
    expect(sheetKardex.getRow(3).getCell(10).value).toBe(10); // Saldo tras salida
    expect(leerYValidarCsvConBom(kardexCsv)).toHaveLength(3);

    // 5. Comprobante de Movimiento (.xlsx y .csv)
    const compXlsx = path.join(tempDir, 'comprobante.xlsx');
    const compCsv = path.join(tempDir, 'comprobante.csv');
    await exportarComprobanteMovimiento(
      db,
      { idMovimiento: ent.id, formato: 'XLSX' },
      compXlsx
    );
    await exportarComprobanteMovimiento(
      db,
      { idMovimiento: ent.id, formato: 'CSV' },
      compCsv
    );

    const sheetComp = await leerYValidarExcelSinMerges(compXlsx);
    expect(sheetComp.getRow(1).getCell(1).value).toBe('Consecutivo');
    expect(sheetComp.getRow(2).getCell(1).value).toBe('ENT-0001');
    expect(sheetComp.getRow(2).getCell(12).value).toBe(20);
    expect(sheetComp.getRow(2).getCell(15).value).toBe(360000);
    expect(leerYValidarCsvConBom(compCsv)).toHaveLength(2);

    // 6. Planilla Toma Física (.xlsx y .csv)
    const tomaXlsx = path.join(tempDir, 'planilla-toma.xlsx');
    const tomaCsv = path.join(tempDir, 'planilla-toma.csv');
    await exportarPlanillaTomaFisica(
      db,
      { idTomaFisica: toma.id, formato: 'XLSX' },
      tomaXlsx
    );
    await exportarPlanillaTomaFisica(
      db,
      { idTomaFisica: toma.id, formato: 'CSV' },
      tomaCsv
    );

    const sheetToma = await leerYValidarExcelSinMerges(tomaXlsx);
    expect(sheetToma.getRow(1).getCell(6).value).toBe('Stock Teórico');
    expect(sheetToma.getRow(2).getCell(6).value).toBe(10);
    expect(sheetToma.getRow(2).getCell(7).value).toBe(9);
    expect(sheetToma.getRow(2).getCell(8).value).toBe(-1);
    expect(leerYValidarCsvConBom(tomaCsv)).toHaveLength(2);

    // 7. Plantilla HTML para PDF (encabezado empresa, NIT, tabla, firmas en español)
    const htmlPdf = construirHtmlPdf(
      {
        nombre: 'Comercializadora Andina S.A.S.',
        nit: '900123987-5',
        direccion: 'Av. Principal 100',
        telefono: '6017778899',
        logoDataUri: null,
        monedaCodigo: 'COP',
        monedaSimbolo: '$'
      },
      {
        titulo: 'Kardex de Inventario',
        orientacion: 'landscape',
        metadatos: [{ label: 'SKU', value: 'LED-18W' }],
        columnas: [
          { key: 'doc', label: 'Documento' },
          { key: 'saldo', label: 'Saldo', align: 'right' }
        ],
        filas: [{ doc: 'ENT-0001', saldo: '20' }]
      }
    );
    expect(htmlPdf).toContain('Comercializadora Andina S.A.S.');
    expect(htmlPdf).toContain('900123987-5');
    expect(htmlPdf).toContain('Kardex de Inventario');
    expect(htmlPdf).toContain('Elaboró');
    expect(htmlPdf).toContain('Revisó / Bodega');
    expect(htmlPdf).toContain('Aprobó / Recibió');
  });
});
