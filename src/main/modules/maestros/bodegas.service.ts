import type {
  ActualizarBodegaInput,
  BodegaDTO,
  CrearBodegaInput
} from '../../../shared/types/maestros.types';
import { toDecimal } from '../../core/decimal';
import { DomainError } from '../../core/errors';
import type { AppDatabase } from '../../db/connection';

interface BodegaRow {
  id: number;
  nombre: string;
  ubicacion: string | null;
  descripcion: string | null;
  es_principal: number;
  activa: number;
  creado_en: string;
}

function mapBodegaRow(row: BodegaRow): BodegaDTO {
  return {
    id: row.id,
    nombre: row.nombre,
    ubicacion: row.ubicacion,
    descripcion: row.descripcion,
    esPrincipal: row.es_principal === 1,
    activa: row.activa === 1,
    creadoEn: row.creado_en
  };
}

function obtenerBodegaPorId(db: AppDatabase, id: number): BodegaDTO {
  const row = db
    .prepare(
      'SELECT id, nombre, ubicacion, descripcion, es_principal, activa, creado_en FROM bodegas WHERE id = ?'
    )
    .get<BodegaRow>(id);

  if (!row) {
    throw new DomainError('NO_ENCONTRADO', 'La bodega solicitada no existe.');
  }

  return mapBodegaRow(row);
}

export function listarBodegas(
  db: AppDatabase,
  input?: { soloActivas?: boolean }
): BodegaDTO[] {
  const whereClause = input?.soloActivas ? 'WHERE activa = 1' : '';
  const rows = db
    .prepare(
      `SELECT id, nombre, ubicacion, descripcion, es_principal, activa, creado_en
      FROM bodegas
      ${whereClause}
      ORDER BY es_principal DESC, nombre COLLATE NOCASE ASC`
    )
    .all<BodegaRow>();

  return rows.map(mapBodegaRow);
}

export function crearBodega(db: AppDatabase, input: CrearBodegaInput): BodegaDTO {
  const esPrincipal = input.esPrincipal === true;

  const tx = db.transaction(() => {
    if (esPrincipal) {
      db.prepare('UPDATE bodegas SET es_principal = 0 WHERE es_principal = 1').run();
    }

    const res = db
      .prepare(
        `INSERT INTO bodegas (nombre, ubicacion, descripcion, es_principal, activa)
        VALUES (?, ?, ?, ?, 1)`
      )
      .run(
        input.nombre.trim(),
        input.ubicacion ?? null,
        input.descripcion ?? null,
        esPrincipal ? 1 : 0
      );

    return res.lastInsertRowid;
  });

  const newId = tx();
  return obtenerBodegaPorId(db, newId);
}

export function actualizarBodega(db: AppDatabase, input: ActualizarBodegaInput): BodegaDTO {
  const actual = db
    .prepare('SELECT id, es_principal, activa FROM bodegas WHERE id = ?')
    .get<{ id: number; es_principal: number; activa: number }>(input.id);

  if (!actual) {
    throw new DomainError('NO_ENCONTRADO', 'La bodega que intenta editar no existe.');
  }

  const esPrincipal = input.esPrincipal ?? actual.es_principal === 1;

  if (esPrincipal && actual.activa !== 1) {
    throw new DomainError(
      'REGLA_NEGOCIO',
      'No puede marcar una bodega inactiva como bodega principal.'
    );
  }

  const tx = db.transaction(() => {
    if (esPrincipal) {
      db.prepare('UPDATE bodegas SET es_principal = 0 WHERE id != ? AND es_principal = 1').run(
        input.id
      );
    }

    db.prepare(
      `UPDATE bodegas
      SET nombre = ?, ubicacion = ?, descripcion = ?, es_principal = ?
      WHERE id = ?`
    ).run(
      input.nombre.trim(),
      input.ubicacion ?? null,
      input.descripcion ?? null,
      esPrincipal ? 1 : 0,
      input.id
    );
  });

  tx();
  return obtenerBodegaPorId(db, input.id);
}

export function cambiarEstadoBodega(
  db: AppDatabase,
  input: { id: number; activa: boolean }
): BodegaDTO {
  const actual = db
    .prepare('SELECT id, activa, es_principal FROM bodegas WHERE id = ?')
    .get<{ id: number; activa: number; es_principal: number }>(input.id);

  if (!actual) {
    throw new DomainError('NO_ENCONTRADO', 'La bodega solicitada no existe.');
  }

  if (!input.activa && actual.activa === 1) {
    const otrasActivas = db
      .prepare('SELECT id FROM bodegas WHERE activa = 1 AND id != ? ORDER BY id ASC')
      .all<{ id: number }>(input.id);

    if (otrasActivas.length === 0) {
      throw new DomainError(
        'REGLA_NEGOCIO',
        'No se puede desactivar la única bodega activa del sistema.'
      );
    }

    const tx = db.transaction(() => {
      db.prepare('UPDATE bodegas SET activa = 0, es_principal = 0 WHERE id = ?').run(input.id);
      if (actual.es_principal === 1) {
        db.prepare('UPDATE bodegas SET es_principal = 1 WHERE id = ?').run(otrasActivas[0].id);
      }
    });
    tx();
  } else {
    db.prepare('UPDATE bodegas SET activa = ? WHERE id = ?').run(input.activa ? 1 : 0, input.id);
  }

  return obtenerBodegaPorId(db, input.id);
}

export function eliminarBodega(db: AppDatabase, id: number): { eliminado: true } {
  const actual = db
    .prepare('SELECT id, activa, es_principal FROM bodegas WHERE id = ?')
    .get<{ id: number; activa: number; es_principal: number }>(id);

  if (!actual) {
    throw new DomainError('NO_ENCONTRADO', 'La bodega que intenta eliminar no existe.');
  }

  if (actual.activa === 1) {
    const otrasActivas = db
      .prepare('SELECT id FROM bodegas WHERE activa = 1 AND id != ? ORDER BY id ASC')
      .all<{ id: number }>(id);

    if (otrasActivas.length === 0) {
      throw new DomainError(
        'REGLA_NEGOCIO',
        'No se puede eliminar la única bodega activa del sistema.'
      );
    }
  }

  const tieneMovimientos = db
    .prepare(
      `SELECT 1 AS existe FROM movimientos
      WHERE id_bodega_origen = ? OR id_bodega_destino = ?
      LIMIT 1`
    )
    .get<{ existe: number }>(id, id);

  if (tieneMovimientos) {
    throw new DomainError(
      'INTEGRIDAD_REFERENCIAL',
      'No se puede eliminar esta bodega porque tiene movimientos registrados. Desactívela en su lugar.'
    );
  }

  const tieneDetalle = db
    .prepare('SELECT 1 AS existe FROM movimientos_detalle WHERE id_bodega = ? LIMIT 1')
    .get<{ existe: number }>(id);

  if (tieneDetalle) {
    throw new DomainError(
      'INTEGRIDAD_REFERENCIAL',
      'No se puede eliminar esta bodega porque tiene historial en detalle de movimientos. Desactívela en su lugar.'
    );
  }

  const tieneTomas = db
    .prepare('SELECT 1 AS existe FROM tomas_fisicas WHERE id_bodega = ? LIMIT 1')
    .get<{ existe: number }>(id);

  if (tieneTomas) {
    throw new DomainError(
      'INTEGRIDAD_REFERENCIAL',
      'No se puede eliminar esta bodega porque tiene tomas físicas registradas. Desactívela en su lugar.'
    );
  }

  const stocks = db
    .prepare('SELECT cantidad_actual FROM stock_bodega WHERE id_bodega = ?')
    .all<{ cantidad_actual: string }>(id);

  const tieneStock = stocks.some((s) => !toDecimal(s.cantidad_actual).isZero());
  if (tieneStock) {
    throw new DomainError(
      'INTEGRIDAD_REFERENCIAL',
      'No se puede eliminar esta bodega porque tiene existencias distintas de cero. Desactívela en su lugar.'
    );
  }

  const tx = db.transaction(() => {
    db.prepare('DELETE FROM stock_bodega WHERE id_bodega = ?').run(id);
    db.prepare('DELETE FROM bodegas WHERE id = ?').run(id);

    if (actual.es_principal === 1) {
      const primeraActiva = db
        .prepare('SELECT id FROM bodegas WHERE activa = 1 ORDER BY id ASC LIMIT 1')
        .get<{ id: number }>();
      if (primeraActiva) {
        db.prepare('UPDATE bodegas SET es_principal = 1 WHERE id = ?').run(primeraActiva.id);
      }
    }
  });

  tx();
  return { eliminado: true };
}
