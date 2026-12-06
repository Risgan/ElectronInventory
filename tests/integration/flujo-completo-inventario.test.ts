import os from 'node:os';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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

import { add, toDecimal, ZERO } from '../../src/main/core/decimal';
import { DomainError } from '../../src/main/core/errors';
import { createMemoryDatabase, type AppDatabase } from '../../src/main/db/connection';
import { actualizarParametros, actualizarPerfilEmpresa, obtenerConfiguracion } from '../../src/main/modules/configuracion/configuracion.service';
import { obtenerResumenDashboard } from '../../src/main/modules/dashboard/dashboard.service';
import { consultarKardex } from '../../src/main/modules/kardex/kardex.service';
import {
  actualizarBodega,
  cambiarEstadoBodega,
  crearBodega,
  eliminarBodega,
  listarBodegas
} from '../../src/main/modules/maestros/bodegas.service';
import {
  actualizarCategoria,
  cambiarEstadoCategoria,
  crearCategoria,
  eliminarCategoria,
  listarCategorias
} from '../../src/main/modules/maestros/categorias.service';
import {
  actualizarProducto,
  buscarRapidoProductos,
  cambiarEstadoProducto,
  crearProducto,
  eliminarProducto,
  listarProductos,
  obtenerProducto
} from '../../src/main/modules/maestros/productos.service';
import {
  actualizarTercero,
  cambiarEstadoTercero,
  crearTercero,
  eliminarTercero,
  listarTerceros
} from '../../src/main/modules/maestros/terceros.service';
import {
  actualizarUnidad,
  crearUnidad,
  eliminarUnidad,
  listarUnidades
} from '../../src/main/modules/maestros/unidades.service';
import {
  anularMovimiento,
  consultarStockBodega,
  listarMovimientos,
  obtenerDetalleMovimiento,
  registrarAjuste,
  registrarEntrada,
  registrarSalida,
  registrarTraslado
} from '../../src/main/modules/operaciones/operaciones.service';
import {
  generarReporteHistoricoMovimientos,
  generarReporteInventarioValorizado,
  generarReporteReabastecimiento
} from '../../src/main/modules/reportes/reportes.service';
import {
  actualizarConteoToma,
  conciliarTomaFisica,
  crearTomaFisica,
  obtenerTomaFisica
} from '../../src/main/modules/toma-fisica/toma-fisica.service';

function expectDomainError(fn: () => unknown, codigoEsperado: string): DomainError {
  try {
    fn();
  } catch (err) {
    expect(err).toBeInstanceOf(DomainError);
    const domainErr = err as DomainError;
    expect(domainErr.codigo).toBe(codigoEsperado);
    return domainErr;
  }
  throw new Error(`Se esperaba DomainError(${codigoEsperado}) pero la operación no falló.`);
}

function verificarConciliacionStockVsKardex(db: AppDatabase, idProducto: number): void {
  const stocks = db
    .prepare('SELECT cantidad_actual FROM stock_bodega WHERE id_producto = ?')
    .all<{ cantidad_actual: string }>(idProducto);

  let sumaBodegas = ZERO;
  for (const s of stocks) {
    sumaBodegas = add(sumaBodegas, s.cantidad_actual);
  }

  const ultimoDetalle = db
    .prepare(
      `SELECT saldo_posterior_global
       FROM movimientos_detalle
       WHERE id_producto = ?
       ORDER BY id DESC
       LIMIT 1`
    )
    .get<{ saldo_posterior_global: string }>(idProducto);

  expect(ultimoDetalle).toBeDefined();
  expect(sumaBodegas.eq(toDecimal(ultimoDetalle!.saldo_posterior_global))).toBe(true);

  const kardexConsolidado = consultarKardex(db, { idProducto });
  expect(kardexConsolidado.filas.length).toBeGreaterThan(0);
  const ultimaFilaKardex = kardexConsolidado.filas[kardexConsolidado.filas.length - 1];
  expect(sumaBodegas.eq(toDecimal(ultimaFilaKardex.saldoCantidad))).toBe(true);
}

describe('Integración End-to-End — Flujo Completo de Inventario (M1 a M7)', () => {
  let db: AppDatabase;

  beforeEach(() => {
    db = createMemoryDatabase();
  });

  afterEach(() => {
    db.close();
  });

  it('Maestros CRUD completo: categorías 2 niveles, unidades, bodegas, terceros, productos, bloqueo DELETE con historia y costo_promedio solo lectura', () => {
    // 1. Categorías (2 niveles máximo)
    const catRaiz = crearCategoria(db, { nombre: 'Ferretería' });
    const subCat = crearCategoria(db, { nombre: 'Herramientas Manuales', idPadre: catRaiz.id });
    expect(subCat.idPadre).toBe(catRaiz.id);
    expect(subCat.nombrePadre).toBe('Ferretería');

    // Bloqueo de 3er nivel
    expectDomainError(
      () => crearCategoria(db, { nombre: 'Destornilladores', idPadre: subCat.id }),
      'REGLA_NEGOCIO'
    );

    // Bloqueo de convertir categoría con hijas en subcategoría
    const catRaiz2 = crearCategoria(db, { nombre: 'Eléctricos' });
    expectDomainError(
      () => actualizarCategoria(db, { id: catRaiz.id, nombre: 'Ferretería', idPadre: catRaiz2.id }),
      'REGLA_NEGOCIO'
    );

    // Bloqueo de DELETE en categoría con subcategorías
    expectDomainError(() => eliminarCategoria(db, catRaiz.id), 'INTEGRIDAD_REFERENCIAL');

    // Categoría sin uso se puede desactivar y luego eliminar
    const catTemp = crearCategoria(db, { nombre: 'Temporal' });
    const catDesact = cambiarEstadoCategoria(db, { id: catTemp.id, activa: false });
    expect(catDesact.activa).toBe(false);
    expect(eliminarCategoria(db, catTemp.id)).toEqual({ eliminado: true });
    expect(listarCategorias(db, { soloActivas: true }).some((c) => c.id === catRaiz.id)).toBe(true);

    // 2. Unidades de medida
    const unidadesSeed = listarUnidades(db, { soloActivas: true });
    expect(unidadesSeed.length).toBeGreaterThanOrEqual(6);
    const unidadCustom = crearUnidad(db, {
      nombre: 'Galón',
      abreviatura: 'gal',
      permiteDecimales: true
    });
    expect(unidadCustom.abreviatura).toBe('GAL');
    const unidadAct = actualizarUnidad(db, {
      id: unidadCustom.id,
      nombre: 'Galón Industrial',
      abreviatura: 'GAL',
      permiteDecimales: true
    });
    expect(unidadAct.nombre).toBe('Galón Industrial');

    // 3. Bodegas y garantía de al menos una bodega activa
    const bodegasSeed = listarBodegas(db, { soloActivas: true });
    expect(bodegasSeed).toHaveLength(1);
    const bodegaPrincipal = bodegasSeed[0];

    // No se puede desactivar ni eliminar la única bodega activa
    expectDomainError(
      () => cambiarEstadoBodega(db, { id: bodegaPrincipal.id, activa: false }),
      'REGLA_NEGOCIO'
    );
    expectDomainError(() => eliminarBodega(db, bodegaPrincipal.id), 'REGLA_NEGOCIO');

    const bodegaNorte = crearBodega(db, {
      nombre: 'Bodega Norte',
      ubicacion: 'Zona Industrial',
      esPrincipal: false
    });
    const bodegaNorteEdit = actualizarBodega(db, {
      id: bodegaNorte.id,
      nombre: 'Bodega Norte Actualizada',
      ubicacion: 'Parque Industrial',
      esPrincipal: false
    });
    expect(bodegaNorteEdit.nombre).toBe('Bodega Norte Actualizada');

    // Bodega sin uso sí se puede eliminar
    const bodegaTemp = crearBodega(db, { nombre: 'Bodega Temporal' });
    expect(eliminarBodega(db, bodegaTemp.id)).toEqual({ eliminado: true });

    // 4. Terceros
    const proveedor = crearTercero(db, {
      tipo: 'PROVEEDOR',
      documento: '900123456-1',
      nombre: 'Distribuidora Andina S.A.S.',
      email: 'ventas@andina.co'
    });
    const cliente = crearTercero(db, {
      tipo: 'CLIENTE',
      documento: '800987654-2',
      nombre: 'Constructora del Valle Ltda.'
    });
    const clienteEdit = actualizarTercero(db, {
      id: cliente.id,
      tipo: 'AMBOS',
      documento: '800987654-2',
      nombre: 'Constructora del Valle S.A.S.'
    });
    expect(clienteEdit.tipo).toBe('AMBOS');
    expect(listarTerceros(db, { busqueda: 'Andina' })).toHaveLength(1);

    // 5. Productos (sin edición manual de stock)
    const prod = crearProducto(db, {
      sku: 'MART-001',
      codigoBarras: '7701112223334',
      nombre: 'Martillo Carpintero 16oz',
      marca: 'Stanley',
      idCategoria: subCat.id,
      idUnidad: unidadAct.id,
      stockMin: '5',
      stockMax: '20',
      costoPromedio: '15000',
      precioVenta: '25000'
    });
    expect(prod.stockGlobal).toBe('0');
    expect(prod.tieneMovimientos).toBe(false);

    // Antes de tener movimientos, sí se puede ajustar costo_promedio inicial
    const prodEditSinMov = actualizarProducto(db, {
      id: prod.id,
      sku: 'MART-001',
      codigoBarras: '7701112223334',
      nombre: 'Martillo Carpintero 16oz Pro',
      marca: 'Stanley',
      idCategoria: subCat.id,
      idUnidad: unidadAct.id,
      stockMin: '5',
      stockMax: '20',
      costoPromedio: '16000',
      precioVenta: '26000'
    });
    expect(toDecimal(prodEditSinMov.costoPromedio).eq(16000)).toBe(true);

    // Bloqueo de DELETE en unidad asignada a un producto
    expectDomainError(() => eliminarUnidad(db, unidadAct.id), 'INTEGRIDAD_REFERENCIAL');

    // Registrar una entrada para crear historia en producto, tercero y bodega
    registrarEntrada(db, {
      idTercero: proveedor.id,
      idBodegaDestino: bodegaPrincipal.id,
      fecha: new Date().toISOString(),
      numeroReferencia: 'FAC-1001',
      items: [{ idProducto: prod.id, cantidad: '10', costoUnitario: '18500' }]
    });

    // Verificar que tieneMovimientos = true y costo_promedio queda en SOLO LECTURA al editar producto
    const prodConMov = obtenerProducto(db, prod.id);
    expect(prodConMov.tieneMovimientos).toBe(true);
    expect(toDecimal(prodConMov.costoPromedio).eq(18500)).toBe(true);
    expect(toDecimal(prodConMov.stockGlobal).eq(10)).toBe(true);

    const prodIntentoCambioCosto = actualizarProducto(db, {
      id: prod.id,
      sku: 'MART-001',
      codigoBarras: '7701112223334',
      nombre: 'Martillo Carpintero 16oz Pro Editado',
      marca: 'Stanley',
      idCategoria: subCat.id,
      idUnidad: unidadAct.id,
      stockMin: '5',
      stockMax: '25',
      costoPromedio: '999999', // Debe ignorarse por integridad contable
      precioVenta: '28000'
    });
    expect(toDecimal(prodIntentoCambioCosto.costoPromedio).eq(18500)).toBe(true);
    expect(toDecimal(prodIntentoCambioCosto.precioVenta).eq(28000)).toBe(true);

    // Bloqueo de DELETE físico en producto, tercero y bodega con historial
    expectDomainError(() => eliminarProducto(db, prod.id), 'INTEGRIDAD_REFERENCIAL');
    expectDomainError(() => eliminarTercero(db, proveedor.id), 'INTEGRIDAD_REFERENCIAL');
    expectDomainError(() => eliminarBodega(db, bodegaPrincipal.id), 'INTEGRIDAD_REFERENCIAL');

    // Desactivación lógica sí es permitida
    const prodDesact = cambiarEstadoProducto(db, { id: prod.id, activo: false });
    expect(prodDesact.activo).toBe(false);
    const provDesact = cambiarEstadoTercero(db, { id: proveedor.id, activo: false });
    expect(provDesact.activo).toBe(false);

    // Producto inactivo no aparece en búsqueda rápida
    expect(buscarRapidoProductos(db, { termino: 'MART-001' })).toHaveLength(0);
    expect(listarProductos(db, { soloActivos: false })).toHaveLength(1);
  });

  it('Operaciones contables: Entradas + CPP exacto, Salidas con bloqueo/permiso stock negativo, Traslados, Kardex bodega vs consolidado y Anulación de entrada', () => {
    const cat = crearCategoria(db, { nombre: 'Insumos Químicos' });
    const unidades = listarUnidades(db, { soloActivas: true });
    const unidadKg = unidades.find((u) => u.abreviatura === 'KG')!;
    const bodegaA = listarBodegas(db, { soloActivas: true })[0];
    const bodegaB = crearBodega(db, { nombre: 'Bodega Secundaria', ubicacion: 'Sur' });

    const proveedor = crearTercero(db, {
      tipo: 'PROVEEDOR',
      documento: '900111222',
      nombre: 'Químicos del Norte'
    });
    const cliente = crearTercero(db, {
      tipo: 'CLIENTE',
      documento: '800333444',
      nombre: 'Industrias Alfa'
    });

    const prod = crearProducto(db, {
      sku: 'RESINA-01',
      nombre: 'Resina Epóxica',
      idCategoria: cat.id,
      idUnidad: unidadKg.id,
      stockMin: '5',
      stockMax: '50',
      precioVenta: '45000'
    });

    const hoy = new Date().toISOString();

    // 1. Entrada 1: 10.50 KG a $10.000
    const ent1 = registrarEntrada(db, {
      idTercero: proveedor.id,
      idBodegaDestino: bodegaA.id,
      fecha: hoy,
      numeroReferencia: 'FAC-001',
      items: [{ idProducto: prod.id, cantidad: '10.5', costoUnitario: '10000' }]
    });
    expect(ent1.consecutivo).toBe('ENT-0001');

    // 2. Entrada 2: 4.50 KG a $13.333,33 -> CPP exacto = (10.5*10000 + 4.5*13333.33) / 15 = 164999.985 / 15 = 10999.999
    const ent2 = registrarEntrada(db, {
      idTercero: proveedor.id,
      idBodegaDestino: bodegaA.id,
      fecha: hoy,
      numeroReferencia: 'FAC-002',
      items: [{ idProducto: prod.id, cantidad: '4.5', costoUnitario: '13333.33' }]
    });
    expect(ent2.consecutivo).toBe('ENT-0002');

    let prodState = obtenerProducto(db, prod.id);
    expect(toDecimal(prodState.stockGlobal).eq(15)).toBe(true);
    expect(prodState.costoPromedio).toBe('10999.999');
    verificarConciliacionStockVsKardex(db, prod.id);

    // 3. Salida con bloqueo de stock negativo (configuración por defecto = 0)
    expectDomainError(
      () =>
        registrarSalida(db, {
          subtipo: 'VENTA',
          idTercero: cliente.id,
          idBodegaOrigen: bodegaA.id,
          fecha: hoy,
          items: [{ idProducto: prod.id, cantidad: '15.01', precioUnitario: '45000' }]
        }),
      'STOCK_INSUFICIENTE'
    );
    // Verificar rollback: stock sigue en 15
    expect(consultarStockBodega(db, bodegaA.id, [prod.id])[prod.id]).toBe('15');

    // 4. Salida válida de 5 KG (CPP no debe cambiar)
    const sal1 = registrarSalida(db, {
      subtipo: 'VENTA',
      idTercero: cliente.id,
      idBodegaOrigen: bodegaA.id,
      fecha: hoy,
      items: [{ idProducto: prod.id, cantidad: '5', precioUnitario: '45000' }]
    });
    expect(sal1.consecutivo).toBe('SAL-0001');
    prodState = obtenerProducto(db, prod.id);
    expect(toDecimal(prodState.stockGlobal).eq(10)).toBe(true);
    expect(prodState.costoPromedio).toBe('10999.999');

    // 5. Traslado de 6 KG de Bodega A -> Bodega B
    const tras1 = registrarTraslado(db, {
      idBodegaOrigen: bodegaA.id,
      idBodegaDestino: bodegaB.id,
      fecha: hoy,
      observacion: 'Abastecimiento sucursal',
      items: [{ idProducto: prod.id, cantidad: '6' }]
    });
    expect(tras1.consecutivo).toBe('TRA-0001');

    // Verificar stocks por bodega: A = 4, B = 6, Global = 10, CPP invariante
    expect(consultarStockBodega(db, bodegaA.id, [prod.id])[prod.id]).toBe('4');
    expect(consultarStockBodega(db, bodegaB.id, [prod.id])[prod.id]).toBe('6');
    prodState = obtenerProducto(db, prod.id);
    expect(toDecimal(prodState.stockGlobal).eq(10)).toBe(true);
    expect(prodState.costoPromedio).toBe('10999.999');

    // Verificar Kardex por bodega A vs bodega B vs Consolidado
    const kardexA = consultarKardex(db, { idProducto: prod.id, idBodega: bodegaA.id });
    const filaTrasA = kardexA.filas.find((f) => f.consecutivo === 'TRA-0001')!;
    expect(filaTrasA.esTrasladoInternoConsolidado).toBe(false);
    expect(toDecimal(filaTrasA.salidaCantidad!).eq(6)).toBe(true);
    expect(filaTrasA.entradaCantidad).toBeNull();
    expect(toDecimal(filaTrasA.saldoCantidad).eq(4)).toBe(true);

    const kardexB = consultarKardex(db, { idProducto: prod.id, idBodega: bodegaB.id });
    const filaTrasB = kardexB.filas.find((f) => f.consecutivo === 'TRA-0001')!;
    expect(filaTrasB.esTrasladoInternoConsolidado).toBe(false);
    expect(toDecimal(filaTrasB.entradaCantidad!).eq(6)).toBe(true);
    expect(filaTrasB.salidaCantidad).toBeNull();
    expect(toDecimal(filaTrasB.saldoCantidad).eq(6)).toBe(true);

    const kardexConsolidado = consultarKardex(db, { idProducto: prod.id });
    const filasTrasCons = kardexConsolidado.filas.filter((f) => f.consecutivo === 'TRA-0001');
    expect(filasTrasCons).toHaveLength(1);
    expect(filasTrasCons[0].esTrasladoInternoConsolidado).toBe(true);
    expect(filasTrasCons[0].entradaCantidad).toBeNull();
    expect(filasTrasCons[0].salidaCantidad).toBeNull();
    expect(toDecimal(filasTrasCons[0].saldoCantidad).eq(10)).toBe(true);
    expect(filasTrasCons[0].saldoCostoPromedio).toBe('10999.999');

    verificarConciliacionStockVsKardex(db, prod.id);

    // 6. Anulación de entrada con stock INSUFICIENTE en bodega destino (ent2 fue 4.5 en Bodega A, pero A solo tiene 4)
    expectDomainError(
      () =>
        anularMovimiento(db, {
          idMovimiento: ent2.id,
          observacion: 'Error de digitación en factura'
        }),
      'STOCK_INSUFICIENTE'
    );

    // Incluso habilitando stock negativo en configuración, anular entrada SIEMPRE exige stock suficiente
    const cfgActual = obtenerConfiguracion(db);
    actualizarParametros(db, {
      decimalesCantidad: cfgActual.decimalesCantidad,
      decimalesMoneda: cfgActual.decimalesMoneda,
      permitirStockNegativo: true,
      prefijoEntrada: cfgActual.prefijoEntrada,
      prefijoSalida: cfgActual.prefijoSalida,
      prefijoAjuste: cfgActual.prefijoAjuste,
      prefijoTraslado: cfgActual.prefijoTraslado,
      prefijoTomaFisica: cfgActual.prefijoTomaFisica,
      backupAutomaticoAlCerrar: cfgActual.backupAutomaticoAlCerrar,
      rutaBackups: cfgActual.rutaBackups
    });

    expectDomainError(
      () =>
        anularMovimiento(db, {
          idMovimiento: ent2.id,
          observacion: 'Intento con stock negativo habilitado'
        }),
      'STOCK_INSUFICIENTE'
    );

    // Pero una SALIDA normal sí se permite con stock negativo habilitado
    const salNeg = registrarSalida(db, {
      subtipo: 'CONSUMO_INTERNO',
      idBodegaOrigen: bodegaA.id,
      fecha: hoy,
      observacion: 'Consumo urgente',
      items: [{ idProducto: prod.id, cantidad: '6' }] // A tenía 4 -> queda en -2
    });
    expect(consultarStockBodega(db, bodegaA.id, [prod.id])[prod.id]).toBe('-2');
    verificarConciliacionStockVsKardex(db, prod.id);

    // Anulamos salNeg para devolver los 6 KG a Bodega A (A queda en 4)
    const anuSal = anularMovimiento(db, {
      idMovimiento: salNeg.id,
      observacion: 'Reversión de consumo urgente'
    });
    expect(anuSal.consecutivoAnulacion).toBe('ANU-0001');
    expect(consultarStockBodega(db, bodegaA.id, [prod.id])[prod.id]).toBe('4');

    // Devolvemos 2 KG de Bodega B a Bodega A para que A tenga 6 KG (>= 4.5 KG de ent2)
    registrarTraslado(db, {
      idBodegaOrigen: bodegaB.id,
      idBodegaDestino: bodegaA.id,
      fecha: hoy,
      items: [{ idProducto: prod.id, cantidad: '2' }]
    });
    expect(consultarStockBodega(db, bodegaA.id, [prod.id])[prod.id]).toBe('6');

    // 7. Ahora sí anulamos ent2 (4.5 KG a $13.333,33) con stock suficiente en Bodega A
    const anuEnt = anularMovimiento(db, {
      idMovimiento: ent2.id,
      observacion: 'Factura anulada por proveedor'
    });
    expect(anuEnt.consecutivoAnulacion).toBe('ANU-0002');
    expect(consultarStockBodega(db, bodegaA.id, [prod.id])[prod.id]).toBe('1.5');

    // El original queda ANULADO (nunca DELETE) y enlaza con la anulación
    const detalleOriginal = obtenerDetalleMovimiento(db, ent2.id);
    expect(detalleOriginal.estado).toBe('ANULADO');
    expect(detalleOriginal.idMovimientoAnulacion).toBe(anuEnt.idMovimientoAnulacion);

    // Doble anulación bloqueada
    expectDomainError(
      () => anularMovimiento(db, { idMovimiento: ent2.id, observacion: 'Segunda vez' }),
      'ESTADO_INVALIDO'
    );

    // Verificar conciliación final y listado de historial
    verificarConciliacionStockVsKardex(db, prod.id);
    expect(listarMovimientos(db, { estado: 'ANULADO' }).length).toBeGreaterThanOrEqual(2);
  });

  it('Toma física + conciliación, Dashboard (KPIs, alertas, top rotación, sin movimiento) y Reportes (Valorizado, Reabastecimiento, Histórico)', () => {
    const catHerr = crearCategoria(db, { nombre: 'Herramientas' });
    const catPint = crearCategoria(db, { nombre: 'Pinturas' });
    const unidadUnd = listarUnidades(db, { soloActivas: true }).find((u) => u.abreviatura === 'UND')!;
    const bodega = listarBodegas(db, { soloActivas: true })[0];

    const proveedor = crearTercero(db, {
      tipo: 'PROVEEDOR',
      documento: '900555666',
      nombre: 'Proveedor Mayorista S.A.'
    });
    const cliente = crearTercero(db, {
      tipo: 'CLIENTE',
      documento: '800777888',
      nombre: 'Cliente Comercial Ltda.'
    });

    // Productos con distintos perfiles para cubrir Dashboard y Reportes:
    // P1: Activo con stock saludable y ventas este mes (top rotación)
    const p1 = crearProducto(db, {
      sku: 'TAL-01',
      nombre: 'Taladro Percutor',
      idCategoria: catHerr.id,
      idUnidad: unidadUnd.id,
      stockMin: '5',
      stockMax: '30',
      precioVenta: '250000'
    });
    // P2: Activo en punto de reorden (0 < stock < stock_min) y sin movimiento reciente (>90 días)
    const p2 = crearProducto(db, {
      sku: 'PIN-01',
      nombre: 'Vinilo Blanco 5GL',
      idCategoria: catPint.id,
      idUnidad: unidadUnd.id,
      stockMin: '10',
      stockMax: '40',
      precioVenta: '120000'
    });
    // P3: Activo agotado (stock = 0) y sin ningún movimiento
    const p3 = crearProducto(db, {
      sku: 'BRO-01',
      nombre: 'Brocha 3 Pulgadas',
      idCategoria: catPint.id,
      idUnidad: unidadUnd.id,
      stockMin: '8',
      stockMax: '25',
      precioVenta: '15000'
    });
    // P4: Inactivo (no debe contar en Dashboard ni en Reportes)
    const p4 = crearProducto(db, {
      sku: 'OBS-01',
      nombre: 'Producto Descontinuado',
      idCategoria: catHerr.id,
      idUnidad: unidadUnd.id,
      stockMin: '2',
      stockMax: '10',
      precioVenta: '50000'
    });
    cambiarEstadoProducto(db, { id: p4.id, activo: false });

    const ahora = new Date();
    const hoyIso = ahora.toISOString();
    const hace100DiasIso = new Date(ahora.getTime() - 100 * 24 * 60 * 60 * 1000).toISOString();

    // Entrada antigua (> 90 días) para P2: 4 unidades a $80.000
    registrarEntrada(db, {
      idTercero: proveedor.id,
      idBodegaDestino: bodega.id,
      fecha: hace100DiasIso,
      numeroReferencia: 'FAC-OLD',
      items: [{ idProducto: p2.id, cantidad: '4', costoUnitario: '80000' }]
    });

    // Entrada actual para P1: 20 unidades a $150.000
    registrarEntrada(db, {
      idTercero: proveedor.id,
      idBodegaDestino: bodega.id,
      fecha: hoyIso,
      numeroReferencia: 'FAC-NEW',
      items: [{ idProducto: p1.id, cantidad: '20', costoUnitario: '150000' }]
    });

    // Salida actual para P1: 8 unidades (queda en 12)
    registrarSalida(db, {
      subtipo: 'VENTA',
      idTercero: cliente.id,
      idBodegaOrigen: bodega.id,
      fecha: hoyIso,
      items: [{ idProducto: p1.id, cantidad: '8', precioUnitario: '250000' }]
    });

    // Ajuste sin observación debe fallar (CA-M3-04)
    expectDomainError(
      () =>
        registrarAjuste(db, {
          tipo: 'AJUSTE_SALIDA',
          subtipo: 'MERMA',
          idBodega: bodega.id,
          fecha: hoyIso,
          observacion: '   ',
          items: [{ idProducto: p1.id, cantidad: '1' }]
        }),
      'VALIDACION'
    );

    // Movimiento anulado que NO debe contaminar Top Rotación ni Reporte Histórico
    const salAnulable = registrarSalida(db, {
      subtipo: 'VENTA',
      idTercero: cliente.id,
      idBodegaOrigen: bodega.id,
      fecha: hoyIso,
      items: [{ idProducto: p1.id, cantidad: '2', precioUnitario: '250000' }]
    });
    anularMovimiento(db, {
      idMovimiento: salAnulable.id,
      observacion: 'Venta cancelada por cliente'
    });

    // === TOMA FÍSICA Y CONCILIACIÓN ===
    // En bodega: P1 = 12 (contamos 14 -> sobrante +2), P2 = 4 (contamos 3 -> faltante -1), P3 = 0 (contamos 0 -> cuadrado)
    const toma = crearTomaFisica(db, {
      idBodega: bodega.id,
      ocultarStockTeorico: true,
      observacion: 'Conteo mensual QA'
    });
    expect(toma.estado).toBe('EN_PROGRESO');
    expect(toma.ocultarStockTeorico).toBe(true);
    expect(toma.items).toHaveLength(3); // Solo productos activos (P1, P2, P3)

    const itemP1 = toma.items.find((i) => i.idProducto === p1.id)!;
    const itemP2 = toma.items.find((i) => i.idProducto === p2.id)!;
    const itemP3 = toma.items.find((i) => i.idProducto === p3.id)!;

    const tomaConConteo = actualizarConteoToma(db, {
      idTomaFisica: toma.id,
      items: [
        { idDetalle: itemP1.id, stockFisico: '14', aprobado: true },
        { idDetalle: itemP2.id, stockFisico: '3', aprobado: true },
        { idDetalle: itemP3.id, stockFisico: '0', aprobado: true }
      ]
    });

    expect(tomaConConteo.resumenSobrantes.cantidadItems).toBe(1);
    expect(toDecimal(tomaConConteo.resumenSobrantes.valorTotal).eq(300000)).toBe(true); // +2 * 150.000
    expect(tomaConConteo.resumenFaltantes.cantidadItems).toBe(1);
    expect(toDecimal(tomaConConteo.resumenFaltantes.valorTotal).eq(80000)).toBe(true); // |-1| * 80.000
    expect(toDecimal(tomaConConteo.valorNetoDiferencias).eq(220000)).toBe(true); // 300.000 - 80.000

    const conciliacion = conciliarTomaFisica(db, {
      idTomaFisica: toma.id,
      observacion: 'Ajustes aprobados por auditoría'
    });
    expect(conciliacion.estado).toBe('CONCILIADA');
    expect(conciliacion.idMovimientoAjusteEntrada).not.toBeNull();
    expect(conciliacion.idMovimientoAjusteSalida).not.toBeNull();

    const tomaFinal = obtenerTomaFisica(db, toma.id);
    expect(tomaFinal.estado).toBe('CONCILIADA');
    expect(tomaFinal.fechaCierre).not.toBeNull();

    // Verificar stocks tras conciliación y cuadre exacto contra Kardex
    expect(consultarStockBodega(db, bodega.id, [p1.id, p2.id, p3.id])).toEqual({
      [p1.id]: '14',
      [p2.id]: '3',
      [p3.id]: '0'
    });
    verificarConciliacionStockVsKardex(db, p1.id);
    verificarConciliacionStockVsKardex(db, p2.id);

    // === DASHBOARD (Módulo 1) ===
    const dashboard60 = obtenerResumenDashboard(db, { diasSinMovimiento: 60 });
    expect(dashboard60.kpis.totalReferenciasActivas).toBe(3); // P4 inactivo excluido
    expect(toDecimal(dashboard60.kpis.totalUnidadesFisicas).eq(17)).toBe(true); // 14 + 3 + 0
    // Valor costo: 14*150.000 (2.100.000) + 3*80.000 (240.000) = 2.340.000
    expect(toDecimal(dashboard60.kpis.valorTotalCosto).eq(2340000)).toBe(true);
    // Valor venta: 14*250.000 (3.500.000) + 3*120.000 (360.000) = 3.860.000
    expect(toDecimal(dashboard60.kpis.valorPotencialVenta).eq(3860000)).toBe(true);

    // Alertas: P3 agotado, P2 en punto de reorden (3 <= 10)
    expect(dashboard60.agotados.map((a) => a.sku)).toEqual(['BRO-01']);
    expect(dashboard60.puntoReorden.map((r) => r.sku)).toEqual(['PIN-01']);

    // Top rotación del mes: P1 tiene 8 unidades de salida (la salida de 2 anulada se excluye)
    // P2 tiene 1 unidad de ajuste de salida por toma física hoy
    expect(dashboard60.topRotacionMes[0].sku).toBe('TAL-01');
    expect(toDecimal(dashboard60.topRotacionMes[0].cantidadSalidaMes).eq(8)).toBe(true);

    // Sin movimiento en 60/90 días: P3 nunca tuvo movimientos -> debe aparecer
    expect(dashboard60.sinMovimiento.some((s) => s.sku === 'BRO-01')).toBe(true);
    expect(dashboard60.sinMovimiento.some((s) => s.sku === 'TAL-01')).toBe(false);

    // === REPORTES (Módulo 6) ===
    // 1. Inventario Valorizado Actual
    const repVal = generarReporteInventarioValorizado(db, {});
    expect(repVal.totales.totalProductos).toBe(3);
    expect(toDecimal(repVal.totales.totalUnidades).eq(17)).toBe(true);
    expect(toDecimal(repVal.totales.totalCosto).eq(2340000)).toBe(true);
    expect(toDecimal(repVal.totales.totalValorVenta).eq(3860000)).toBe(true);
    expect(toDecimal(repVal.totales.totalUtilidadProyectada).eq(1520000)).toBe(true); // 3.860.000 - 2.340.000

    // Filtro por categoría Pinturas -> solo P2 y P3
    const repValPint = generarReporteInventarioValorizado(db, { idCategoria: catPint.id });
    expect(repValPint.filas.map((f) => f.sku).sort()).toEqual(['BRO-01', 'PIN-01']);

    // 2. Reporte de Reabastecimiento
    const repReab = generarReporteReabastecimiento(db, {});
    expect(repReab.filas.map((f) => f.sku).sort()).toEqual(['BRO-01', 'PIN-01']);
    const filaP2 = repReab.filas.find((f) => f.sku === 'PIN-01')!;
    // stockMax(40) - stockActual(3) = 37
    expect(toDecimal(filaP2.cantidadSugerida).eq(37)).toBe(true);
    const filaP3 = repReab.filas.find((f) => f.sku === 'BRO-01')!;
    // stockMax(25) - stockActual(0) = 25
    expect(toDecimal(filaP3.cantidadSugerida).eq(25)).toBe(true);

    // 3. Histórico de Movimientos (excluye anulados y traslados)
    const desde = hace100DiasIso.slice(0, 10);
    const hasta = hoyIso.slice(0, 10);

    const repHistFecha = generarReporteHistoricoMovimientos(db, {
      fechaDesde: desde,
      fechaHasta: hasta,
      agruparPor: 'FECHA'
    });
    // Entradas activas: P2(4) + P1(20) + Ajuste entrada TF P1(2) = 26
    // Salidas activas: P1(8) + Ajuste salida TF P2(1) = 9 (salAnulable de 2 está ANULADO y su ANULACION excluida)
    expect(toDecimal(repHistFecha.totales.entradasCantidad).eq(26)).toBe(true);
    expect(toDecimal(repHistFecha.totales.salidasCantidad).eq(9)).toBe(true);
    expect(toDecimal(repHistFecha.totales.balanceCantidad).eq(17)).toBe(true);

    const repHistCat = generarReporteHistoricoMovimientos(db, {
      fechaDesde: desde,
      fechaHasta: hasta,
      agruparPor: 'CATEGORIA'
    });
    expect(repHistCat.filas.map((f) => f.etiquetaGrupo).sort()).toEqual(['Herramientas', 'Pinturas']);

    const repHistProv = generarReporteHistoricoMovimientos(db, {
      fechaDesde: desde,
      fechaHasta: hasta,
      agruparPor: 'PROVEEDOR'
    });
    expect(repHistProv.filas.some((f) => f.etiquetaGrupo === 'Proveedor Mayorista S.A.')).toBe(true);

    // === CONFIGURACIÓN (Módulo 7 — Perfil empresa) ===
    const perfil = actualizarPerfilEmpresa(db, {
      empresaNombre: 'Ferretería QA S.A.S.',
      empresaNit: '900888777-3',
      empresaDireccion: 'Calle 10 # 20-30',
      empresaTelefono: '6015551234',
      empresaLogoPath: null,
      monedaCodigo: 'COP',
      monedaSimbolo: '$'
    });
    expect(perfil.empresaNombre).toBe('Ferretería QA S.A.S.');
    expect(perfil.monedaCodigo).toBe('COP');
  });
});
