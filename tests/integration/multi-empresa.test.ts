import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PALETA_COLORES_EMPRESA } from '../../src/shared/constants/paleta-colores';
import { MotorContable } from '../../src/main/core/movimientos-engine';
import { closeDb, getDb, initDatabase } from '../../src/main/db/connection';
import { setActiveCompanyId, setAppBaseDir } from '../../src/main/db/paths';
import {
  actualizarEmpresa,
  cambiarEstadoEmpresa,
  crearEmpresa,
  initEmpresas,
  listarEmpresas,
  seleccionarEmpresa
} from '../../src/main/modules/empresas/empresas.service';
import { crearCategoria } from '../../src/main/modules/maestros/categorias.service';
import { crearProducto, listarProductos } from '../../src/main/modules/maestros/productos.service';
import { crearTercero } from '../../src/main/modules/maestros/terceros.service';
import { obtenerConfiguracion } from '../../src/main/modules/configuracion/configuracion.service';

describe('Multi-Empresa — Aislamiento total de inventarios y paleta de 24 colores', () => {
  let tempRoot: string;

  beforeEach(() => {
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'inv-multi-empresa-'));
    closeDb();
    setActiveCompanyId(null);
    setAppBaseDir(tempRoot);
  });

  afterEach(() => {
    closeDb();
    setActiveCompanyId(null);
    setAppBaseDir(null);
    fs.rmSync(tempRoot, { recursive: true, force: true });
  });

  it('expone exactamente 24 colores pasteles con IDs únicos', () => {
    expect(PALETA_COLORES_EMPRESA).toHaveLength(24);
    const ids = new Set(PALETA_COLORES_EMPRESA.map((c) => c.id));
    expect(ids.size).toBe(24);
  });

  it('migra automáticamente una BD legacy existente en data/inventario.db sin perder datos', () => {
    // Simular BD legacy previa en tempRoot/data/inventario.db
    const legacyDb = initDatabase();
    legacyDb
      .prepare("UPDATE configuracion SET empresa_nombre = 'Comercial Antigua', empresa_nit = '900111222-3' WHERE id = 1")
      .run();
    const cat = crearCategoria(legacyDb, { nombre: 'Ferretería', idPadre: null });
    crearProducto(legacyDb, {
      sku: 'LEG-01',
      nombre: 'Martillo Legacy',
      idCategoria: cat.id,
      idUnidad: 1,
      stockMin: '2',
      stockMax: '20',
      costoPromedio: '15000',
      precioVenta: '25000'
    });
    closeDb();

    // Arrancar gestor multi-empresa: debe migrar sin pérdida
    const estado = initEmpresas();
    expect(estado.empresas).toHaveLength(1);
    expect(estado.empresas[0].nombre).toBe('Comercial Antigua');
    expect(estado.empresas[0].nit).toBe('900111222-3');

    const productos = listarProductos(getDb());
    expect(productos).toHaveLength(1);
    expect(productos[0].sku).toBe('LEG-01');
  });

  it('en instalación limpia arranca sin empresas y mantiene inventarios, consecutivos y configuraciones 100% separados', () => {
    const inicial = initEmpresas();
    expect(inicial.empresas).toHaveLength(0);
    expect(inicial.empresaActivaId).toBeNull();

    // Crear Empresa A (color salvia)
    const resA = crearEmpresa({
      nombre: 'Distribuidora Alfa',
      nit: '900100100-1',
      colorId: 'salvia',
      seleccionarAlCrear: true
    });
    expect(resA.empresa.colorId).toBe('salvia');
    expect(obtenerConfiguracion(getDb()).empresaNombre).toBe('Distribuidora Alfa');

    const dbA = getDb();
    const provA = crearTercero(dbA, {
      tipo: 'PROVEEDOR',
      documento: '900555001',
      nombre: 'Proveedor Alfa'
    });
    const catA = crearCategoria(dbA, { nombre: 'Bebidas', idPadre: null });
    const prodA = crearProducto(dbA, {
      sku: 'ALFA-001',
      nombre: 'Agua Botella',
      idCategoria: catA.id,
      idUnidad: 1,
      stockMin: '5',
      stockMax: '50',
      costoPromedio: '1000',
      precioVenta: '2500'
    });

    const motorA = new MotorContable(dbA);
    const entA = motorA.registrarEntrada({
      fecha: '2026-12-05T10:00:00',
      idTercero: provA.id,
      idBodegaDestino: 1,
      items: [{ idProducto: prodA.id, cantidad: '20', costoUnitario: '1200' }]
    });
    expect(entA.consecutivo).toBe('ENT-0001');
    expect(listarProductos(dbA)).toHaveLength(1);

    // Crear Empresa B (color lavanda)
    const resB = crearEmpresa({
      nombre: 'Papelería Beta',
      nit: '800200200-2',
      colorId: 'lavanda',
      seleccionarAlCrear: true
    });
    expect(resB.empresa.colorId).toBe('lavanda');

    const dbB = getDb();
    expect(obtenerConfiguracion(dbB).empresaNombre).toBe('Papelería Beta');
    // Empresa B debe estar completamente vacía de productos
    expect(listarProductos(dbB)).toHaveLength(0);

    const provB = crearTercero(dbB, {
      tipo: 'PROVEEDOR',
      documento: '900555002',
      nombre: 'Proveedor Beta'
    });
    const catB = crearCategoria(dbB, { nombre: 'Oficina', idPadre: null });
    const prodB = crearProducto(dbB, {
      sku: 'BETA-001',
      nombre: 'Resma Carta',
      idCategoria: catB.id,
      idUnidad: 1,
      stockMin: '3',
      stockMax: '30',
      costoPromedio: '12000',
      precioVenta: '18000'
    });
    const entB = new MotorContable(dbB).registrarEntrada({
      fecha: '2026-12-05T11:00:00',
      idTercero: provB.id,
      idBodegaDestino: 1,
      items: [{ idProducto: prodB.id, cantidad: '5', costoUnitario: '12000' }]
    });
    // Consecutivos independientes: Empresa B también arranca en ENT-0001
    expect(entB.consecutivo).toBe('ENT-0001');

    // Volver a Empresa A y verificar que sus datos siguen intactos
    seleccionarEmpresa({ id: resA.empresa.id });
    const productosA = listarProductos(getDb());
    expect(productosA).toHaveLength(1);
    expect(productosA[0].sku).toBe('ALFA-001');
    expect(productosA[0].stockGlobal).toBe('20');

    // Actualizar color y nombre de Empresa A
    actualizarEmpresa({
      id: resA.empresa.id,
      nombre: 'Distribuidora Alfa S.A.S.',
      nit: '900100100-1',
      colorId: 'menta'
    });
    expect(obtenerConfiguracion(getDb()).empresaNombre).toBe('Distribuidora Alfa S.A.S.');

    // Archivar Empresa B y validar que no se puede archivar la última empresa activa
    cambiarEstadoEmpresa({ id: resB.empresa.id, activa: false });
    const estado = listarEmpresas();
    const empresaB = estado.empresas.find((e) => e.id === resB.empresa.id);
    expect(empresaB?.activa).toBe(false);

    // Intentar archivar la única empresa activa restante (Empresa A) debe fallar
    expect(() =>
      cambiarEstadoEmpresa({ id: resA.empresa.id, activa: false })
    ).toThrow(/al menos una empresa activa/i);
  });
});
