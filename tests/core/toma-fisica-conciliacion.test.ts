import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MotorContable } from '../../src/main/core/movimientos-engine';
import { type AppDatabase, createMemoryDatabase } from '../../src/main/db/connection';

describe('MotorContable — Conciliación de Toma Física', () => {
  let db: AppDatabase;
  let motor: MotorContable;
  let idBodega: number;
  let idProveedor: number;
  let idProdSobrante: number;
  let idProdFaltante: number;
  let idProdNoAprobado: number;

  beforeEach(() => {
    db = createMemoryDatabase();
    motor = new MotorContable(db);

    idBodega = db.prepare('SELECT id FROM bodegas WHERE es_principal = 1').get<{ id: number }>()!.id;
    const idCategoria = db
      .prepare("INSERT INTO categorias (nombre, id_padre) VALUES ('Ferretería', NULL)")
      .run().lastInsertRowid;
    const idUnidad = db
      .prepare("SELECT id FROM unidades_medida WHERE abreviatura = 'UND'")
      .get<{ id: number }>()!.id;

    idProveedor = db
      .prepare("INSERT INTO terceros (tipo, documento, nombre) VALUES ('PROVEEDOR', '900888777', 'Prov Toma')")
      .run().lastInsertRowid;

    idProdSobrante = db
      .prepare(
        `INSERT INTO productos (sku, nombre, id_categoria, id_unidad)
         VALUES ('TF-01', 'Martillo', ?, ?)`
      )
      .run(idCategoria, idUnidad).lastInsertRowid;

    idProdFaltante = db
      .prepare(
        `INSERT INTO productos (sku, nombre, id_categoria, id_unidad)
         VALUES ('TF-02', 'Destornillador', ?, ?)`
      )
      .run(idCategoria, idUnidad).lastInsertRowid;

    idProdNoAprobado = db
      .prepare(
        `INSERT INTO productos (sku, nombre, id_categoria, id_unidad)
         VALUES ('TF-03', 'Alicate', ?, ?)`
      )
      .run(idCategoria, idUnidad).lastInsertRowid;

    motor.registrarEntrada({
      idTercero: idProveedor,
      idBodegaDestino: idBodega,
      fecha: '2026-03-01T09:00:00.000Z',
      items: [
        { idProducto: idProdSobrante, cantidad: '10', costoUnitario: '5000' },
        { idProducto: idProdFaltante, cantidad: '10', costoUnitario: '3000' },
        { idProducto: idProdNoAprobado, cantidad: '10', costoUnitario: '4000' }
      ]
    });
  });

  afterEach(() => {
    db.close();
  });

  it('genera AJUSTE_ENTRADA y AJUSTE_SALIDA con subtipo TOMA_FISICA solo para ítems aprobados', () => {
    const idToma = db
      .prepare(
        `INSERT INTO tomas_fisicas (consecutivo, id_bodega, estado, ocultar_stock_teorico)
         VALUES ('TF-0001', ?, 'EN_PROGRESO', 0)`
      )
      .run(idBodega).lastInsertRowid;

    // Sobrante +3 (aprobado)
    db.prepare(
      `INSERT INTO tomas_fisicas_detalle
       (id_toma_fisica, id_producto, stock_teorico, stock_fisico, diferencia, costo_unitario_momento, valor_diferencia, aprobado)
       VALUES (?, ?, '10', '13', '3', '5000', '15000', 1)`
    ).run(idToma, idProdSobrante);

    // Faltante -2 (aprobado)
    db.prepare(
      `INSERT INTO tomas_fisicas_detalle
       (id_toma_fisica, id_producto, stock_teorico, stock_fisico, diferencia, costo_unitario_momento, valor_diferencia, aprobado)
       VALUES (?, ?, '10', '8', '-2', '3000', '-6000', 1)`
    ).run(idToma, idProdFaltante);

    // Diferencia -4 pero NO aprobado (debe ignorarse)
    db.prepare(
      `INSERT INTO tomas_fisicas_detalle
       (id_toma_fisica, id_producto, stock_teorico, stock_fisico, diferencia, costo_unitario_momento, valor_diferencia, aprobado)
       VALUES (?, ?, '10', '6', '-4', '4000', '-16000', 0)`
    ).run(idToma, idProdNoAprobado);

    const res = motor.conciliarTomaFisica({
      idTomaFisica: idToma,
      observacion: 'Cierre inventario mensual'
    });

    expect(res.estado).toBe('CONCILIADA');
    expect(res.idMovimientoAjusteEntrada).not.toBeNull();
    expect(res.idMovimientoAjusteSalida).not.toBeNull();
    expect(res.totalItemsSobrantes).toBe(1);
    expect(res.totalItemsFaltantes).toBe(1);

    const s1 = db
      .prepare('SELECT cantidad_actual FROM stock_bodega WHERE id_producto = ? AND id_bodega = ?')
      .get<{ cantidad_actual: string }>(idProdSobrante, idBodega);
    const s2 = db
      .prepare('SELECT cantidad_actual FROM stock_bodega WHERE id_producto = ? AND id_bodega = ?')
      .get<{ cantidad_actual: string }>(idProdFaltante, idBodega);
    const s3 = db
      .prepare('SELECT cantidad_actual FROM stock_bodega WHERE id_producto = ? AND id_bodega = ?')
      .get<{ cantidad_actual: string }>(idProdNoAprobado, idBodega);

    expect(s1?.cantidad_actual).toBe('13');
    expect(s2?.cantidad_actual).toBe('8');
    expect(s3?.cantidad_actual).toBe('10');

    // No se puede volver a conciliar
    expect(() => motor.conciliarTomaFisica({ idTomaFisica: idToma })).toThrow(/EN_PROGRESO/);
  });

  it('concilia sin generar movimientos cuando no hay diferencias aprobadas', () => {
    const idToma = db
      .prepare(
        `INSERT INTO tomas_fisicas (consecutivo, id_bodega, estado)
         VALUES ('TF-0002', ?, 'EN_PROGRESO')`
      )
      .run(idBodega).lastInsertRowid;

    db.prepare(
      `INSERT INTO tomas_fisicas_detalle
       (id_toma_fisica, id_producto, stock_teorico, stock_fisico, diferencia, costo_unitario_momento, valor_diferencia, aprobado)
       VALUES (?, ?, '10', '10', '0', '5000', '0', 1)`
    ).run(idToma, idProdSobrante);

    const res = motor.conciliarTomaFisica({ idTomaFisica: idToma });

    expect(res.estado).toBe('CONCILIADA');
    expect(res.idMovimientoAjusteEntrada).toBeNull();
    expect(res.idMovimientoAjusteSalida).toBeNull();
    expect(res.totalItemsSobrantes).toBe(0);
    expect(res.totalItemsFaltantes).toBe(0);
  });
});
