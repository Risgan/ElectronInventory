import type {
  ActualizarCategoriaInput,
  CategoriaDTO,
  CrearCategoriaInput
} from '../../../shared/types/maestros.types';
import { DomainError } from '../../core/errors';
import type { AppDatabase } from '../../db/connection';

interface CategoriaRow {
  id: number;
  nombre: string;
  id_padre: number | null;
  nombre_padre: string | null;
  activa: number;
  creado_en: string;
}

function mapCategoriaRow(row: CategoriaRow): CategoriaDTO {
  return {
    id: row.id,
    nombre: row.nombre,
    idPadre: row.id_padre,
    nombrePadre: row.nombre_padre,
    activa: row.activa === 1,
    creadoEn: row.creado_en
  };
}

function obtenerCategoriaPorId(db: AppDatabase, id: number): CategoriaDTO {
  const row = db
    .prepare(
      `SELECT
        c.id,
        c.nombre,
        c.id_padre,
        p.nombre AS nombre_padre,
        c.activa,
        c.creado_en
      FROM categorias c
      LEFT JOIN categorias p ON p.id = c.id_padre
      WHERE c.id = ?`
    )
    .get<CategoriaRow>(id);

  if (!row) {
    throw new DomainError('NO_ENCONTRADO', 'La categoría solicitada no existe.');
  }

  return mapCategoriaRow(row);
}

function validarPadreCategoria(db: AppDatabase, idPadre: number, idActual?: number): void {
  if (idActual !== undefined && idPadre === idActual) {
    throw new DomainError('VALIDACION', 'Una categoría no puede ser padre de sí misma.', [
      { campo: 'idPadre', mensaje: 'Seleccione una categoría padre diferente.' }
    ]);
  }

  const padre = db
    .prepare('SELECT id, id_padre, activa FROM categorias WHERE id = ?')
    .get<{ id: number; id_padre: number | null; activa: number }>(idPadre);

  if (!padre) {
    throw new DomainError('NO_ENCONTRADO', 'La categoría padre seleccionada no existe.', [
      { campo: 'idPadre', mensaje: 'La categoría padre no existe.' }
    ]);
  }

  if (padre.activa !== 1) {
    throw new DomainError(
      'REGLA_NEGOCIO',
      'La categoría padre seleccionada está inactiva. Active la categoría padre o elija otra.',
      [{ campo: 'idPadre', mensaje: 'La categoría padre está inactiva.' }]
    );
  }

  if (padre.id_padre !== null) {
    throw new DomainError(
      'REGLA_NEGOCIO',
      'Solo se permiten máximo 2 niveles de categorías (Categoría → Subcategoría).',
      [{ campo: 'idPadre', mensaje: 'No se permite crear un tercer nivel de categorías.' }]
    );
  }
}

export function listarCategorias(
  db: AppDatabase,
  input?: { soloActivas?: boolean }
): CategoriaDTO[] {
  const whereClause = input?.soloActivas ? 'WHERE c.activa = 1' : '';
  const rows = db
    .prepare(
      `SELECT
        c.id,
        c.nombre,
        c.id_padre,
        p.nombre AS nombre_padre,
        c.activa,
        c.creado_en
      FROM categorias c
      LEFT JOIN categorias p ON p.id = c.id_padre
      ${whereClause}
      ORDER BY COALESCE(p.nombre, c.nombre) COLLATE NOCASE ASC,
               CASE WHEN c.id_padre IS NULL THEN 0 ELSE 1 END ASC,
               c.nombre COLLATE NOCASE ASC`
    )
    .all<CategoriaRow>();

  return rows.map(mapCategoriaRow);
}

export function crearCategoria(db: AppDatabase, input: CrearCategoriaInput): CategoriaDTO {
  const idPadre = input.idPadre ?? null;
  if (idPadre !== null) {
    validarPadreCategoria(db, idPadre);
  }

  const res = db
    .prepare('INSERT INTO categorias (nombre, id_padre, activa) VALUES (?, ?, 1)')
    .run(input.nombre.trim(), idPadre);

  return obtenerCategoriaPorId(db, res.lastInsertRowid);
}

export function actualizarCategoria(
  db: AppDatabase,
  input: ActualizarCategoriaInput
): CategoriaDTO {
  const actual = db
    .prepare('SELECT id, id_padre FROM categorias WHERE id = ?')
    .get<{ id: number; id_padre: number | null }>(input.id);

  if (!actual) {
    throw new DomainError('NO_ENCONTRADO', 'La categoría que intenta editar no existe.');
  }

  const idPadre = input.idPadre ?? null;
  if (idPadre !== null) {
    validarPadreCategoria(db, idPadre, input.id);

    const tieneHijas = db
      .prepare('SELECT 1 AS existe FROM categorias WHERE id_padre = ? LIMIT 1')
      .get<{ existe: number }>(input.id);

    if (tieneHijas) {
      throw new DomainError(
        'REGLA_NEGOCIO',
        'Esta categoría tiene subcategorías asociadas y no puede convertirse en subcategoría (máximo 2 niveles).',
        [{ campo: 'idPadre', mensaje: 'No puede asignarse un padre a una categoría con subcategorías.' }]
      );
    }
  }

  db.prepare('UPDATE categorias SET nombre = ?, id_padre = ? WHERE id = ?').run(
    input.nombre.trim(),
    idPadre,
    input.id
  );

  return obtenerCategoriaPorId(db, input.id);
}

export function cambiarEstadoCategoria(
  db: AppDatabase,
  input: { id: number; activa: boolean }
): CategoriaDTO {
  const existe = db
    .prepare('SELECT id FROM categorias WHERE id = ?')
    .get<{ id: number }>(input.id);

  if (!existe) {
    throw new DomainError('NO_ENCONTRADO', 'La categoría solicitada no existe.');
  }

  db.prepare('UPDATE categorias SET activa = ? WHERE id = ?').run(input.activa ? 1 : 0, input.id);

  return obtenerCategoriaPorId(db, input.id);
}

export function eliminarCategoria(db: AppDatabase, id: number): { eliminado: true } {
  const existe = db.prepare('SELECT id FROM categorias WHERE id = ?').get<{ id: number }>(id);
  if (!existe) {
    throw new DomainError('NO_ENCONTRADO', 'La categoría que intenta eliminar no existe.');
  }

  const tieneHijas = db
    .prepare('SELECT 1 AS existe FROM categorias WHERE id_padre = ? LIMIT 1')
    .get<{ existe: number }>(id);
  if (tieneHijas) {
    throw new DomainError(
      'INTEGRIDAD_REFERENCIAL',
      'No se puede eliminar la categoría porque tiene subcategorías asociadas. Desactívela en su lugar.'
    );
  }

  const tieneProductos = db
    .prepare('SELECT 1 AS existe FROM productos WHERE id_categoria = ? LIMIT 1')
    .get<{ existe: number }>(id);
  if (tieneProductos) {
    throw new DomainError(
      'INTEGRIDAD_REFERENCIAL',
      'No se puede eliminar la categoría porque tiene productos asociados. Desactívela en su lugar.'
    );
  }

  const tieneTomas = db
    .prepare('SELECT 1 AS existe FROM tomas_fisicas WHERE id_categoria = ? LIMIT 1')
    .get<{ existe: number }>(id);
  if (tieneTomas) {
    throw new DomainError(
      'INTEGRIDAD_REFERENCIAL',
      'No se puede eliminar la categoría porque está referenciada en tomas físicas. Desactívela en su lugar.'
    );
  }

  db.prepare('DELETE FROM categorias WHERE id = ?').run(id);
  return { eliminado: true };
}
