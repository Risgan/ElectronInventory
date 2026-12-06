import type {
  ActualizarUnidadInput,
  CrearUnidadInput,
  UnidadMedidaDTO
} from '../../../shared/types/maestros.types';
import { DomainError } from '../../core/errors';
import type { AppDatabase } from '../../db/connection';

interface UnidadRow {
  id: number;
  nombre: string;
  abreviatura: string;
  permite_decimales: number;
  activa: number;
}

function mapUnidadRow(row: UnidadRow): UnidadMedidaDTO {
  return {
    id: row.id,
    nombre: row.nombre,
    abreviatura: row.abreviatura,
    permiteDecimales: row.permite_decimales === 1,
    activa: row.activa === 1
  };
}

function obtenerUnidadPorId(db: AppDatabase, id: number): UnidadMedidaDTO {
  const row = db
    .prepare(
      'SELECT id, nombre, abreviatura, permite_decimales, activa FROM unidades_medida WHERE id = ?'
    )
    .get<UnidadRow>(id);

  if (!row) {
    throw new DomainError('NO_ENCONTRADO', 'La unidad de medida solicitada no existe.');
  }

  return mapUnidadRow(row);
}

export function listarUnidades(
  db: AppDatabase,
  input?: { soloActivas?: boolean }
): UnidadMedidaDTO[] {
  const whereClause = input?.soloActivas ? 'WHERE activa = 1' : '';
  const rows = db
    .prepare(
      `SELECT id, nombre, abreviatura, permite_decimales, activa
      FROM unidades_medida
      ${whereClause}
      ORDER BY nombre COLLATE NOCASE ASC`
    )
    .all<UnidadRow>();

  return rows.map(mapUnidadRow);
}

export function crearUnidad(db: AppDatabase, input: CrearUnidadInput): UnidadMedidaDTO {
  const res = db
    .prepare(
      `INSERT INTO unidades_medida (nombre, abreviatura, permite_decimales, activa)
      VALUES (?, ?, ?, 1)`
    )
    .run(input.nombre.trim(), input.abreviatura.trim().toUpperCase(), input.permiteDecimales ? 1 : 0);

  return obtenerUnidadPorId(db, res.lastInsertRowid);
}

export function actualizarUnidad(db: AppDatabase, input: ActualizarUnidadInput): UnidadMedidaDTO {
  const existe = db
    .prepare('SELECT id FROM unidades_medida WHERE id = ?')
    .get<{ id: number }>(input.id);

  if (!existe) {
    throw new DomainError('NO_ENCONTRADO', 'La unidad de medida que intenta editar no existe.');
  }

  db.prepare(
    `UPDATE unidades_medida
    SET nombre = ?, abreviatura = ?, permite_decimales = ?
    WHERE id = ?`
  ).run(
    input.nombre.trim(),
    input.abreviatura.trim().toUpperCase(),
    input.permiteDecimales ? 1 : 0,
    input.id
  );

  return obtenerUnidadPorId(db, input.id);
}

export function cambiarEstadoUnidad(
  db: AppDatabase,
  input: { id: number; activa: boolean }
): UnidadMedidaDTO {
  const existe = db
    .prepare('SELECT id FROM unidades_medida WHERE id = ?')
    .get<{ id: number }>(input.id);

  if (!existe) {
    throw new DomainError('NO_ENCONTRADO', 'La unidad de medida solicitada no existe.');
  }

  db.prepare('UPDATE unidades_medida SET activa = ? WHERE id = ?').run(
    input.activa ? 1 : 0,
    input.id
  );

  return obtenerUnidadPorId(db, input.id);
}

export function eliminarUnidad(db: AppDatabase, id: number): { eliminado: true } {
  const existe = db
    .prepare('SELECT id FROM unidades_medida WHERE id = ?')
    .get<{ id: number }>(id);

  if (!existe) {
    throw new DomainError('NO_ENCONTRADO', 'La unidad de medida que intenta eliminar no existe.');
  }

  const tieneProductos = db
    .prepare('SELECT 1 AS existe FROM productos WHERE id_unidad = ? LIMIT 1')
    .get<{ existe: number }>(id);

  if (tieneProductos) {
    throw new DomainError(
      'INTEGRIDAD_REFERENCIAL',
      'No se puede eliminar la unidad de medida porque está asignada a uno o más productos. Desactívela en su lugar.'
    );
  }

  db.prepare('DELETE FROM unidades_medida WHERE id = ?').run(id);
  return { eliminado: true };
}
