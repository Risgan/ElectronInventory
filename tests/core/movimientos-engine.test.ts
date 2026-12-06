import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DomainError } from '../../src/main/core/errors';
import { MotorContable } from '../../src/main/core/movimientos-engine';
import { type AppDatabase, createMemoryDatabase } from '../../src/main/db/connection';

interface FixtureBasico {
  db: AppDatabase;
  motor: MotorContable;
  idBodegaA: number;
  idBodegaB: number;
  idProveedor: number;
  idCliente: number;
  idProductoUnd: number;
  idProductoKg: number;
}

function crearFixture(): FixtureBasico {
  const db = createMemoryDatabase();
  const motor = new MotorContable(db);

  const idBodegaA = db
    .prepare('SELECT id FROM bodegas WHERE es_principal = 1')
    .get<{ id: number }>()!.id;

  const idBodegaB = db
    .prepare("INSERT INTO bodegas (nombre, ubicacion, es_principal, activa) VALUES ('Bodega Norte', 'Norte', 0, 1)")
    .run().lastInsertRowid;

  const idCategoria = db
    .prepare("INSERT INTO categorias (nombre, id_padre) VALUES ('General', NULL)")
    .run().lastInsertRowid;

  const idUnidadUnd = db
    .prepare("SELECT id FROM unidades_medida WHERE abreviatura = 'UND'")
    .get<{ id: number }>()!.id;

  const idUnidadKg = db
    .prepare("SELECT id FROM unidades_medida WHERE abreviatura = 'KG'")
    .get<{ id: number }>()!.id;

  const idProveedor = db
    .prepare("INSERT INTO terceros (tipo, documento, nombre) VALUES ('PROVEEDOR', '900111222', 'Proveedor Uno')")
    .run().lastInsertRowid;

  const idCliente = db
    .prepare("INSERT INTO terceros (tipo, documento, nombre) VALUES ('CLIENTE', '100200300', 'Cliente Uno')")
    .run().lastInsertRowid;

  const idProductoUnd = db
    .prepare(
      `INSERT INTO productos (sku, nombre, id_categoria, id_unidad, stock_min, stock_max, precio_venta)
       VALUES ('SKU-UND-01', 'Taladro Percutor', ?, ?, '5', '20', '250000')`
    )
    .run(idCategoria, idUnidadUnd).lastInsertRowid;

  const idProductoKg = db
    .prepare(
      `INSERT INTO productos (sku, nombre, id_categoria, id_unidad, stock_min, stock_max, precio_venta)
       VALUES ('SKU-KG-01', 'Café en Grano', ?, ?, '10', '100', '45000')`
    )
    .run(idCategoria, idUnidadKg).lastInsertRowid;

  return {
    db,
    motor,
    idBodegaA,
    idBodegaB,
    idProveedor,
    idCliente,
    idProductoUnd,
    idProductoKg
  };
}

describe('MotorContable — Operaciones ACID, Kardex y Anulaciones', () => {
  let fx: FixtureBasico;

  beforeEach(() => {
    fx = crearFixture();
  });

  afterEach(() => {
    fx.db.close();
  });

  it('registra entradas secuenciales, recalcula CPP y congela snapshots de Kardex', () => {
    const ent1 = fx.motor.registrarEntrada({
      idTercero: fx.idProveedor,
      idBodegaDestino: fx.idBodegaA,
      fecha: '2026-03-01T10:00:00.000Z',
      numeroReferencia: 'FAC-001',
      items: [{ idProducto: fx.idProductoUnd, cantidad: '10', costoUnitario: '1000' }]
    });

    expect(ent1.consecutivo).toBe('ENT-0001');
    expect(ent1.valorTotal).toBe('10000.00');

    const ent2 = fx.motor.registrarEntrada({
      idTercero: fx.idProveedor,
      idBodegaDestino: fx.idBodegaA,
      fecha: '2026-03-02T10:00:00.000Z',
      items: [{ idProducto: fx.idProductoUnd, cantidad: '20', costoUnitario: '1300' }]
    });

    expect(ent2.consecutivo).toBe('ENT-0002');

    const prod = fx.db
      .prepare('SELECT costo_promedio FROM productos WHERE id = ?')
      .get<{ costo_promedio: string }>(fx.idProductoUnd);
    expect(prod?.costo_promedio).toBe('1200');

    const stock = fx.db
      .prepare('SELECT cantidad_actual FROM stock_bodega WHERE id_producto = ? AND id_bodega = ?')
      .get<{ cantidad_actual: string }>(fx.idProductoUnd, fx.idBodegaA);
    expect(stock?.cantidad_actual).toBe('30');

    const detalles = fx.db
      .prepare(
        `SELECT saldo_anterior_bodega, saldo_posterior_bodega, saldo_anterior_global,
                saldo_posterior_global, costo_promedio_momento
         FROM movimientos_detalle
         WHERE id_producto = ? ORDER BY id ASC`
      )
      .all<{
        saldo_anterior_bodega: string;
        saldo_posterior_bodega: string;
        saldo_anterior_global: string;
        saldo_posterior_global: string;
        costo_promedio_momento: string;
      }>(fx.idProductoUnd);

    expect(detalles).toHaveLength(2);
    expect(detalles[0]).toEqual({
      saldo_anterior_bodega: '0',
      saldo_posterior_bodega: '10',
      saldo_anterior_global: '0',
      saldo_posterior_global: '10',
      costo_promedio_momento: '1000'
    });
    expect(detalles[1]).toEqual({
      saldo_anterior_bodega: '10',
      saldo_posterior_bodega: '30',
      saldo_anterior_global: '10',
      saldo_posterior_global: '30',
      costo_promedio_momento: '1200'
    });
  });

  it('rechaza cantidades decimales en unidades enteras y permite decimales en KG', () => {
    expect(() =>
      fx.motor.registrarEntrada({
        idTercero: fx.idProveedor,
        idBodegaDestino: fx.idBodegaA,
        fecha: '2026-03-01T10:00:00.000Z',
        items: [{ idProducto: fx.idProductoUnd, cantidad: '2.5', costoUnitario: '1000' }]
      })
    ).toThrowError(DomainError);

    const entKg = fx.motor.registrarEntrada({
      idTercero: fx.idProveedor,
      idBodegaDestino: fx.idBodegaA,
      fecha: '2026-03-01T10:00:00.000Z',
      items: [{ idProducto: fx.idProductoKg, cantidad: '12.75', costoUnitario: '20000' }]
    });
    expect(entKg.valorTotal).toBe('255000.00');
  });

  it('bloquea salida cuando stock es insuficiente (incluyendo líneas repetidas) con rollback completo', () => {
    fx.motor.registrarEntrada({
      idTercero: fx.idProveedor,
      idBodegaDestino: fx.idBodegaA,
      fecha: '2026-03-01T10:00:00.000Z',
      items: [{ idProducto: fx.idProductoUnd, cantidad: '5', costoUnitario: '1000' }]
    });

    // Dos líneas de 3 unidades = 6 > 5 disponibles
    expect(() =>
      fx.motor.registrarSalida({
        subtipo: 'VENTA',
        idTercero: fx.idCliente,
        idBodegaOrigen: fx.idBodegaA,
        fecha: '2026-03-02T10:00:00.000Z',
        items: [
          { idProducto: fx.idProductoUnd, cantidad: '3', precioUnitario: '2000' },
          { idProducto: fx.idProductoUnd, cantidad: '3', precioUnitario: '2000' }
        ]
      })
    ).toThrow(/Stock insuficiente/);

    // Verificar rollback total: stock sigue en 5 y consecutivo SALIDA sigue en 0
    const stock = fx.db
      .prepare('SELECT cantidad_actual FROM stock_bodega WHERE id_producto = ? AND id_bodega = ?')
      .get<{ cantidad_actual: string }>(fx.idProductoUnd, fx.idBodegaA);
    expect(stock?.cantidad_actual).toBe('5');

    const cons = fx.db
      .prepare("SELECT ultimo_numero FROM consecutivos WHERE tipo = 'SALIDA'")
      .get<{ ultimo_numero: number }>();
    expect(cons?.ultimo_numero).toBe(0);
  });

  it('permite salida con stock negativo cuando configuracion.permitir_stock_negativo = 1', () => {
    fx.db.prepare('UPDATE configuracion SET permitir_stock_negativo = 1 WHERE id = 1').run();

    fx.motor.registrarEntrada({
      idTercero: fx.idProveedor,
      idBodegaDestino: fx.idBodegaA,
      fecha: '2026-03-01T10:00:00.000Z',
      items: [{ idProducto: fx.idProductoUnd, cantidad: '2', costoUnitario: '1000' }]
    });

    const sal = fx.motor.registrarSalida({
      subtipo: 'CONSUMO_INTERNO',
      idBodegaOrigen: fx.idBodegaA,
      fecha: '2026-03-02T10:00:00.000Z',
      items: [{ idProducto: fx.idProductoUnd, cantidad: '5' }]
    });

    expect(sal.consecutivo).toBe('SAL-0001');

    const stock = fx.db
      .prepare('SELECT cantidad_actual FROM stock_bodega WHERE id_producto = ? AND id_bodega = ?')
      .get<{ cantidad_actual: string }>(fx.idProductoUnd, fx.idBodegaA);
    expect(stock?.cantidad_actual).toBe('-3');

    // CPP no cambia en la salida
    const prod = fx.db
      .prepare('SELECT costo_promedio FROM productos WHERE id = ?')
      .get<{ costo_promedio: string }>(fx.idProductoUnd);
    expect(prod?.costo_promedio).toBe('1000');
  });

  it('exige observacion obligatoria en ajustes y procesa AJUSTE_ENTRADA / AJUSTE_SALIDA', () => {
    fx.motor.registrarEntrada({
      idTercero: fx.idProveedor,
      idBodegaDestino: fx.idBodegaA,
      fecha: '2026-03-01T10:00:00.000Z',
      items: [{ idProducto: fx.idProductoUnd, cantidad: '10', costoUnitario: '500' }]
    });

    expect(() =>
      fx.motor.registrarAjuste({
        tipo: 'AJUSTE_SALIDA',
        subtipo: 'MERMA',
        idBodega: fx.idBodegaA,
        fecha: '2026-03-02T10:00:00.000Z',
        observacion: '   ',
        items: [{ idProducto: fx.idProductoUnd, cantidad: '2' }]
      })
    ).toThrow(/observación|motivo/i);

    const aju = fx.motor.registrarAjuste({
      tipo: 'AJUSTE_SALIDA',
      subtipo: 'DANO',
      idBodega: fx.idBodegaA,
      fecha: '2026-03-02T10:00:00.000Z',
      observacion: 'Caja golpeada en recepción',
      items: [{ idProducto: fx.idProductoUnd, cantidad: '2' }]
    });

    expect(aju.consecutivo).toBe('AJU-0001');
    expect(aju.valorTotal).toBe('1000.00');

    const stock = fx.db
      .prepare('SELECT cantidad_actual FROM stock_bodega WHERE id_producto = ? AND id_bodega = ?')
      .get<{ cantidad_actual: string }>(fx.idProductoUnd, fx.idBodegaA);
    expect(stock?.cantidad_actual).toBe('8');
  });

  it('registra traslado con 1 encabezado + 2 líneas espejo sin alterar saldo global ni CPP', () => {
    fx.motor.registrarEntrada({
      idTercero: fx.idProveedor,
      idBodegaDestino: fx.idBodegaA,
      fecha: '2026-03-01T10:00:00.000Z',
      items: [{ idProducto: fx.idProductoUnd, cantidad: '15', costoUnitario: '2000' }]
    });

    const tra = fx.motor.registrarTraslado({
      idBodegaOrigen: fx.idBodegaA,
      idBodegaDestino: fx.idBodegaB,
      fecha: '2026-03-02T12:00:00.000Z',
      observacion: 'Abastecimiento sucursal norte',
      items: [{ idProducto: fx.idProductoUnd, cantidad: '6' }]
    });

    expect(tra.consecutivo).toBe('TRA-0001');
    expect(tra.valorTotal).toBe('12000.00');

    const stockA = fx.db
      .prepare('SELECT cantidad_actual FROM stock_bodega WHERE id_producto = ? AND id_bodega = ?')
      .get<{ cantidad_actual: string }>(fx.idProductoUnd, fx.idBodegaA);
    const stockB = fx.db
      .prepare('SELECT cantidad_actual FROM stock_bodega WHERE id_producto = ? AND id_bodega = ?')
      .get<{ cantidad_actual: string }>(fx.idProductoUnd, fx.idBodegaB);

    expect(stockA?.cantidad_actual).toBe('9');
    expect(stockB?.cantidad_actual).toBe('6');

    const lineas = fx.db
      .prepare(
        `SELECT id_bodega, direccion, cantidad, saldo_anterior_bodega, saldo_posterior_bodega,
                saldo_anterior_global, saldo_posterior_global, costo_promedio_momento
         FROM movimientos_detalle WHERE id_movimiento = ? ORDER BY id ASC`
      )
      .all<{
        id_bodega: number;
        direccion: string;
        cantidad: string;
        saldo_anterior_bodega: string;
        saldo_posterior_bodega: string;
        saldo_anterior_global: string;
        saldo_posterior_global: string;
        costo_promedio_momento: string;
      }>(tra.id);

    expect(lineas).toHaveLength(2);
    expect(lineas[0]).toEqual({
      id_bodega: fx.idBodegaA,
      direccion: 'SALIDA',
      cantidad: '6',
      saldo_anterior_bodega: '15',
      saldo_posterior_bodega: '9',
      saldo_anterior_global: '15',
      saldo_posterior_global: '15',
      costo_promedio_momento: '2000'
    });
    expect(lineas[1]).toEqual({
      id_bodega: fx.idBodegaB,
      direccion: 'ENTRADA',
      cantidad: '6',
      saldo_anterior_bodega: '0',
      saldo_posterior_bodega: '6',
      saldo_anterior_global: '15',
      saldo_posterior_global: '15',
      costo_promedio_momento: '2000'
    });
  });

  it('anula entrada al costo original con stock suficiente y bloquea doble anulación', () => {
    fx.motor.registrarEntrada({
      idTercero: fx.idProveedor,
      idBodegaDestino: fx.idBodegaA,
      fecha: '2026-03-01T10:00:00.000Z',
      items: [{ idProducto: fx.idProductoUnd, cantidad: '10', costoUnitario: '1000' }]
    });

    const ent2 = fx.motor.registrarEntrada({
      idTercero: fx.idProveedor,
      idBodegaDestino: fx.idBodegaA,
      fecha: '2026-03-02T10:00:00.000Z',
      items: [{ idProducto: fx.idProductoUnd, cantidad: '20', costoUnitario: '1300' }]
    });

    const anu = fx.motor.anularMovimiento({
      idMovimiento: ent2.id,
      observacion: 'Factura cargada con error de costo'
    });

    expect(anu.consecutivoAnulacion).toBe('ANU-0001');
    expect(anu.idMovimientoOriginal).toBe(ent2.id);

    // Estado del original = ANULADO (no eliminado)
    const movOrig = fx.db
      .prepare('SELECT estado FROM movimientos WHERE id = ?')
      .get<{ estado: string }>(ent2.id);
    expect(movOrig?.estado).toBe('ANULADO');

    // Stock vuelve a 10 y CPP vuelve exactamente a 1000
    const stock = fx.db
      .prepare('SELECT cantidad_actual FROM stock_bodega WHERE id_producto = ? AND id_bodega = ?')
      .get<{ cantidad_actual: string }>(fx.idProductoUnd, fx.idBodegaA);
    expect(stock?.cantidad_actual).toBe('10');

    const prod = fx.db
      .prepare('SELECT costo_promedio FROM productos WHERE id = ?')
      .get<{ costo_promedio: string }>(fx.idProductoUnd);
    expect(prod?.costo_promedio).toBe('1000');

    // Doble anulación bloqueada
    expect(() =>
      fx.motor.anularMovimiento({
        idMovimiento: ent2.id,
        observacion: 'Intento duplicado'
      })
    ).toThrow(/ya se encuentra anulado/i);

    // Anular documento de tipo ANULACION bloqueado
    expect(() =>
      fx.motor.anularMovimiento({
        idMovimiento: anu.idMovimientoAnulacion,
        observacion: 'Intento anular anulación'
      })
    ).toThrow(/tipo anulación/i);
  });

  it('bloquea anulación de entrada con stock insuficiente incluso si permitir_stock_negativo = 1', () => {
    fx.db.prepare('UPDATE configuracion SET permitir_stock_negativo = 1 WHERE id = 1').run();

    const ent = fx.motor.registrarEntrada({
      idTercero: fx.idProveedor,
      idBodegaDestino: fx.idBodegaA,
      fecha: '2026-03-01T10:00:00.000Z',
      items: [{ idProducto: fx.idProductoUnd, cantidad: '10', costoUnitario: '1000' }]
    });

    // Sacamos 4 unidades (quedan 6 < 10)
    fx.motor.registrarSalida({
      subtipo: 'VENTA',
      idTercero: fx.idCliente,
      idBodegaOrigen: fx.idBodegaA,
      fecha: '2026-03-02T10:00:00.000Z',
      items: [{ idProducto: fx.idProductoUnd, cantidad: '4', precioUnitario: '2000' }]
    });

    expect(() =>
      fx.motor.anularMovimiento({
        idMovimiento: ent.id,
        observacion: 'No debería permitir'
      })
    ).toThrow(/Stock insuficiente/);

    // Rollback intacto: el movimiento original sigue ACTIVO
    const movOrig = fx.db
      .prepare('SELECT estado FROM movimientos WHERE id = ?')
      .get<{ estado: string }>(ent.id);
    expect(movOrig?.estado).toBe('ACTIVO');
  });

  it('anula salida reingresando stock y anula traslado devolviendo existencias', () => {
    fx.motor.registrarEntrada({
      idTercero: fx.idProveedor,
      idBodegaDestino: fx.idBodegaA,
      fecha: '2026-03-01T10:00:00.000Z',
      items: [{ idProducto: fx.idProductoUnd, cantidad: '20', costoUnitario: '1500' }]
    });

    const sal = fx.motor.registrarSalida({
      subtipo: 'VENTA',
      idTercero: fx.idCliente,
      idBodegaOrigen: fx.idBodegaA,
      fecha: '2026-03-02T10:00:00.000Z',
      items: [{ idProducto: fx.idProductoUnd, cantidad: '5', precioUnitario: '2500' }]
    });

    fx.motor.anularMovimiento({
      idMovimiento: sal.id,
      observacion: 'Devolución total de venta'
    });

    const stockTrasAnulSalida = fx.db
      .prepare('SELECT cantidad_actual FROM stock_bodega WHERE id_producto = ? AND id_bodega = ?')
      .get<{ cantidad_actual: string }>(fx.idProductoUnd, fx.idBodegaA);
    expect(stockTrasAnulSalida?.cantidad_actual).toBe('20');

    // Traslado y anulación de traslado
    const tra = fx.motor.registrarTraslado({
      idBodegaOrigen: fx.idBodegaA,
      idBodegaDestino: fx.idBodegaB,
      fecha: '2026-03-03T10:00:00.000Z',
      items: [{ idProducto: fx.idProductoUnd, cantidad: '8' }]
    });

    fx.motor.anularMovimiento({
      idMovimiento: tra.id,
      observacion: 'Traslado a bodega equivocada'
    });

    const stockA = fx.db
      .prepare('SELECT cantidad_actual FROM stock_bodega WHERE id_producto = ? AND id_bodega = ?')
      .get<{ cantidad_actual: string }>(fx.idProductoUnd, fx.idBodegaA);
    const stockB = fx.db
      .prepare('SELECT cantidad_actual FROM stock_bodega WHERE id_producto = ? AND id_bodega = ?')
      .get<{ cantidad_actual: string }>(fx.idProductoUnd, fx.idBodegaB);

    expect(stockA?.cantidad_actual).toBe('20');
    expect(stockB?.cantidad_actual).toBe('0');
  });
});
