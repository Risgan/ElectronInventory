import type { TipoTercero } from '../../../shared/constants/enums';
import type {
  ActualizarTerceroInput,
  CrearTerceroInput,
  ListarTercerosFiltro,
  TerceroDTO
} from '../../../shared/types/maestros.types';
import { DomainError } from '../../core/errors';
import type { AppDatabase, SqlParam } from '../../db/connection';

interface TerceroRow {
  id: number;
  tipo: TipoTercero;
  documento: string;
  nombre: string;
  telefono: string | null;
  email: string | null;
  direccion: string | null;
  activo: number;
  tiene_movimientos: number;
  creado_en: string;
}

const SELECT_TERCEROS_BASE = `
  SELECT
    t.id,
    t.tipo,
    t.documento,
    t.nombre,
    t.telefono,
    t.email,
    t.direccion,
    t.activo,
    EXISTS (
      SELECT 1 FROM movimientos m WHERE m.id_tercero = t.id
    ) AS tiene_movimientos,
    t.creado_en
  FROM terceros t
`;

function mapTerceroRow(row: TerceroRow): TerceroDTO {
  return {
    id: row.id,
    tipo: row.tipo,
    documento: row.documento,
    nombre: row.nombre,
    telefono: row.telefono,
    email: row.email,
    direccion: row.direccion,
    activo: row.activo === 1,
    tieneMovimientos: row.tiene_movimientos === 1,
    creadoEn: row.creado_en
  };
}

function obtenerTerceroPorId(db: AppDatabase, id: number): TerceroDTO {
  const row = db.prepare(`${SELECT_TERCEROS_BASE} WHERE t.id = ?`).get<TerceroRow>(id);
  if (!row) {
    throw new DomainError('NO_ENCONTRADO', 'El tercero solicitado no existe.');
  }
  return mapTerceroRow(row);
}

export function listarTerceros(
  db: AppDatabase,
  filtro?: ListarTercerosFiltro
): TerceroDTO[] {
  const condiciones: string[] = [];
  const params: SqlParam[] = [];

  if (filtro?.soloActivos === true) {
    condiciones.push('t.activo = 1');
  } else if (filtro?.soloActivos === false) {
    condiciones.push('t.activo = 0');
  }

  if (filtro?.tipo) {
    condiciones.push('t.tipo = ?');
    params.push(filtro.tipo);
  }

  if (filtro?.busqueda && filtro.busqueda.trim().length > 0) {
    const like = `%${filtro.busqueda.trim()}%`;
    condiciones.push(
      '(t.documento LIKE ? COLLATE NOCASE OR t.nombre LIKE ? COLLATE NOCASE OR COALESCE(t.email, \'\') LIKE ? COLLATE NOCASE)'
    );
    params.push(like, like, like);
  }

  const whereClause = condiciones.length > 0 ? `WHERE ${condiciones.join(' AND ')}` : '';
  const rows = db
    .prepare(
      `${SELECT_TERCEROS_BASE}
      ${whereClause}
      ORDER BY t.nombre COLLATE NOCASE ASC`
    )
    .all<TerceroRow>(...params);

  return rows.map(mapTerceroRow);
}

export function crearTercero(db: AppDatabase, input: CrearTerceroInput): TerceroDTO {
  const res = db
    .prepare(
      `INSERT INTO terceros (tipo, documento, nombre, telefono, email, direccion, activo)
      VALUES (?, ?, ?, ?, ?, ?, 1)`
    )
    .run(
      input.tipo,
      input.documento.trim(),
      input.nombre.trim(),
      input.telefono ?? null,
      input.email ?? null,
      input.direccion ?? null
    );

  return obtenerTerceroPorId(db, res.lastInsertRowid);
}

export function actualizarTercero(db: AppDatabase, input: ActualizarTerceroInput): TerceroDTO {
  const existe = db
    .prepare('SELECT id FROM terceros WHERE id = ?')
    .get<{ id: number }>(input.id);

  if (!existe) {
    throw new DomainError('NO_ENCONTRADO', 'El tercero que intenta editar no existe.');
  }

  db.prepare(
    `UPDATE terceros
    SET tipo = ?, documento = ?, nombre = ?, telefono = ?, email = ?, direccion = ?
    WHERE id = ?`
  ).run(
    input.tipo,
    input.documento.trim(),
    input.nombre.trim(),
    input.telefono ?? null,
    input.email ?? null,
    input.direccion ?? null,
    input.id
  );

  return obtenerTerceroPorId(db, input.id);
}

export function cambiarEstadoTercero(
  db: AppDatabase,
  input: { id: number; activo: boolean }
): TerceroDTO {
  const existe = db
    .prepare('SELECT id FROM terceros WHERE id = ?')
    .get<{ id: number }>(input.id);

  if (!existe) {
    throw new DomainError('NO_ENCONTRADO', 'El tercero solicitado no existe.');
  }

  db.prepare('UPDATE terceros SET activo = ? WHERE id = ?').run(input.activo ? 1 : 0, input.id);
  return obtenerTerceroPorId(db, input.id);
}

export function eliminarTercero(db: AppDatabase, id: number): { eliminado: true } {
  const existe = db.prepare('SELECT id FROM terceros WHERE id = ?').get<{ id: number }>(id);
  if (!existe) {
    throw new DomainError('NO_ENCONTRADO', 'El tercero que intenta eliminar no existe.');
  }

  const tieneMovimientos = db
    .prepare('SELECT 1 AS existe FROM movimientos WHERE id_tercero = ? LIMIT 1')
    .get<{ existe: number }>(id);

  if (tieneMovimientos) {
    throw new DomainError(
      'INTEGRIDAD_REFERENCIAL',
      'No se puede eliminar este tercero porque tiene movimientos asociados. Desactívelo en su lugar.'
    );
  }

  db.prepare('DELETE FROM terceros WHERE id = ?').run(id);
  return { eliminado: true };
}
