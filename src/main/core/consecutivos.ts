import { DEFAULTS_SISTEMA } from '../../shared/constants/defaults';
import type { TipoConsecutivo } from '../../shared/constants/enums';
import type { AppDatabase } from '../db/connection';
import { DomainError } from './errors';

interface ConfigPrefijosRow {
  prefijo_entrada: string;
  prefijo_salida: string;
  prefijo_ajuste: string;
  prefijo_traslado: string;
  prefijo_toma_fisica: string;
}

interface ConsecutivoRow {
  ultimo_numero: number;
}

function obtenerPrefijo(config: ConfigPrefijosRow, tipo: TipoConsecutivo): string {
  switch (tipo) {
    case 'ENTRADA':
      return config.prefijo_entrada;
    case 'SALIDA':
      return config.prefijo_salida;
    case 'AJUSTE':
      return config.prefijo_ajuste;
    case 'TRASLADO':
      return config.prefijo_traslado;
    case 'TOMA_FISICA':
      return config.prefijo_toma_fisica;
    case 'ANULACION':
      return DEFAULTS_SISTEMA.PREFIJO_ANULACION;
  }
}

/**
 * Debe invocarse únicamente dentro de una transacción ACID activa.
 * Incrementa consecutivos.ultimo_numero + 1 y retorna el prefijo + correlativo (mín. 4 dígitos).
 */
export function generarConsecutivoTx(db: AppDatabase, tipo: TipoConsecutivo): string {
  const config = db
    .prepare(
      `SELECT prefijo_entrada, prefijo_salida, prefijo_ajuste, prefijo_traslado, prefijo_toma_fisica
       FROM configuracion
       WHERE id = 1`
    )
    .get<ConfigPrefijosRow>();

  if (!config) {
    throw new DomainError(
      'ERROR_INTERNO',
      'No se encontró la configuración del sistema para generar consecutivos.'
    );
  }

  const updateRes = db
    .prepare('UPDATE consecutivos SET ultimo_numero = ultimo_numero + 1 WHERE tipo = ?')
    .run(tipo);

  if (updateRes.changes === 0) {
    db.prepare('INSERT INTO consecutivos (tipo, ultimo_numero) VALUES (?, 1)').run(tipo);
  }

  const row = db
    .prepare('SELECT ultimo_numero FROM consecutivos WHERE tipo = ?')
    .get<ConsecutivoRow>(tipo);

  if (!row) {
    throw new DomainError(
      'ERROR_INTERNO',
      `No fue posible obtener el consecutivo para el tipo ${tipo}.`
    );
  }

  const prefijo = obtenerPrefijo(config, tipo);
  const correlativo = String(row.ultimo_numero).padStart(
    DEFAULTS_SISTEMA.CONSECUTIVO_DIGITOS_MIN,
    '0'
  );

  return `${prefijo}${correlativo}`;
}
