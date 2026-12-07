import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { closeDb, getDb } from '../../src/main/db/connection';
import { setActiveCompanyId, setAppBaseDir } from '../../src/main/db/paths';
import { crearEmpresa, initEmpresas, listarEmpresas } from '../../src/main/modules/empresas/empresas.service';
import {
  exportarDatosExcel,
  generarPlantillaExcel,
  importarDesdeExcel
} from '../../src/main/modules/importacion/excel-import-export.service';
import { consultarKardex } from '../../src/main/modules/kardex/kardex.service';
import { listarBodegas } from '../../src/main/modules/maestros/bodegas.service';
import { listarCategorias } from '../../src/main/modules/maestros/categorias.service';
import { listarProductos } from '../../src/main/modules/maestros/productos.service';
import { listarTerceros } from '../../src/main/modules/maestros/terceros.service';
import { listarUnidades } from '../../src/main/modules/maestros/unidades.service';

describe('Importación y Exportación Masiva Excel (.xlsx)', () => {
  let tempRoot: string;

  beforeEach(() => {
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'inv-excel-io-'));
    closeDb();
    setActiveCompanyId(null);
    setAppBaseDir(tempRoot);
    initEmpresas();
    crearEmpresa({
      nombre: 'Empresa Base Excel',
      nit: '900000001-1',
      colorId: 'azul-niebla',
      seleccionarAlCrear: true
    });
  });

  afterEach(() => {
    closeDb();
    setActiveCompanyId(null);
    setAppBaseDir(null);
    fs.rmSync(tempRoot, { recursive: true, force: true });
  });

  it('genera la plantilla completa, la importa con integridad contable en Kardex y vuelve a exportar todo', async () => {
    const plantillaPath = path.join(tempRoot, 'plantilla_completa.xlsx');
    const expPath = path.join(tempRoot, 'exportacion_completa.xlsx');

    // 1. Generar plantilla completa multi-hoja
    const tplRes = await generarPlantillaExcel('todo', plantillaPath);
    expect(tplRes.cancelado).toBe(false);
    expect(fs.existsSync(plantillaPath)).toBe(true);

    const wbTpl = new ExcelJS.Workbook();
    await wbTpl.xlsx.readFile(plantillaPath);
    const sheetNames = wbTpl.worksheets.map((w) => w.name);
    expect(sheetNames).toEqual([
      'Empresas',
      'Categorias',
      'Unidades',
      'Bodegas',
      'Terceros',
      'Productos',
      'Inventario_Inicial',
      'Instrucciones'
    ]);

    // 2. Importar el libro completo directamente en la empresa activa
    const impRes = await importarDesdeExcel(getDb, 'todo', plantillaPath);
    const db = getDb();
    expect(impRes.cancelado).toBe(false);
    expect(impRes.errores).toHaveLength(0);
    expect(impRes.movimientosGenerados).toEqual(['AJU-0001']);

    // Verificar todas las entidades creadas
    expect(listarEmpresas().empresas.some((e) => e.nombre === 'Comercializadora Ejemplo S.A.S.')).toBe(true);
    expect(listarCategorias(db).some((c) => c.nombre === 'Herramientas Manuales' && c.nombrePadre === 'Ferretería')).toBe(true);
    expect(listarUnidades(db).some((u) => u.abreviatura === 'DOC')).toBe(true);
    expect(listarBodegas(db).some((b) => b.nombre === 'Bodega Norte')).toBe(true);
    expect(listarTerceros(db)).toHaveLength(2);

    const productos = listarProductos(db);
    expect(productos).toHaveLength(1);
    expect(productos[0].sku).toBe('FER-001');
    expect(productos[0].stockGlobal).toBe('20');
    expect(Number(productos[0].costoPromedio)).toBe(18000);

    // Verificar trazabilidad contable en el Kardex
    const kardex = consultarKardex(db, { idProducto: productos[0].id });
    expect(kardex.filas).toHaveLength(1);
    expect(kardex.filas[0].consecutivo).toBe('AJU-0001');
    expect(kardex.filas[0].entradaCantidad).toBe('20');
    expect(kardex.filas[0].saldoCantidad).toBe('20');

    // 3. Exportar todo nuevamente y validar contenido del Excel
    const expRes = await exportarDatosExcel(db, 'todo', expPath);
    expect(expRes.cancelado).toBe(false);
    expect((expRes.totalRegistros ?? 0) > 5).toBe(true);
    expect(fs.existsSync(expPath)).toBe(true);

    const wbExp = new ExcelJS.Workbook();
    await wbExp.xlsx.readFile(expPath);
    const prodSheet = wbExp.getWorksheet('Productos');
    expect(prodSheet).toBeDefined();
    expect(prodSheet?.rowCount).toBe(2); // Encabezado + 1 producto
    const invSheet = wbExp.getWorksheet('Inventario_Inicial');
    expect(invSheet?.rowCount).toBe(2); // Encabezado + 1 existencia
  });
});
