import type { AppError, AppErrorCode, AppErrorDetail } from '../../shared/types/ipc.types';

export class DomainError extends Error {
  public readonly codigo: AppErrorCode;
  public readonly detalles?: AppErrorDetail[];

  constructor(codigo: AppErrorCode, mensaje: string, detalles?: AppErrorDetail[]) {
    super(mensaje);
    this.name = 'DomainError';
    this.codigo = codigo;
    this.detalles = detalles;
  }
}

function mapUniqueConstraintMessage(rawMessage: string): string {
  if (rawMessage.includes('productos.sku')) {
    return 'El SKU ya está registrado en otro producto.';
  }
  if (rawMessage.includes('productos.codigo_barras')) {
    return 'El código de barras ya está registrado en otro producto.';
  }
  if (rawMessage.includes('terceros.documento')) {
    return 'El documento del tercero ya está registrado.';
  }
  if (rawMessage.includes('bodegas.nombre')) {
    return 'Ya existe una bodega registrada con ese nombre.';
  }
  if (rawMessage.includes('categorias.nombre') || rawMessage.includes('uq_categorias_nombre_raiz')) {
    return 'Ya existe una categoría con ese nombre en el mismo nivel.';
  }
  if (rawMessage.includes('unidades_medida.nombre')) {
    return 'Ya existe una unidad de medida con ese nombre.';
  }
  if (rawMessage.includes('unidades_medida.abreviatura')) {
    return 'Ya existe una unidad de medida con esa abreviatura.';
  }
  if (rawMessage.includes('movimientos.id_movimiento_anulado')) {
    return 'Este movimiento ya fue anulado anteriormente.';
  }
  if (rawMessage.includes('movimientos.consecutivo') || rawMessage.includes('tomas_fisicas.consecutivo')) {
    return 'El consecutivo del documento ya existe.';
  }
  if (rawMessage.includes('tomas_fisicas_detalle.id_toma_fisica')) {
    return 'El producto ya se encuentra incluido en esta toma física.';
  }
  return 'Ya existe un registro con el mismo valor único.';
}

export function mapToIpcError(err: unknown): AppError {
  if (err instanceof DomainError) {
    return {
      codigo: err.codigo,
      mensaje: err.message,
      detalles: err.detalles
    };
  }

  if (err instanceof Error) {
    const msg = err.message ?? '';
    const errWithCode = err as Error & { errstr?: string; code?: string };
    const combined = `${msg} ${errWithCode.errstr ?? ''} ${errWithCode.code ?? ''}`;

    if (
      combined.includes('UNIQUE constraint failed') ||
      combined.includes('SQLITE_CONSTRAINT_UNIQUE')
    ) {
      return {
        codigo: 'DUPLICADO',
        mensaje: mapUniqueConstraintMessage(msg)
      };
    }

    if (
      combined.includes('FOREIGN KEY constraint failed') ||
      combined.includes('SQLITE_CONSTRAINT_FOREIGNKEY')
    ) {
      return {
        codigo: 'INTEGRIDAD_REFERENCIAL',
        mensaje:
          'No se puede eliminar este registro porque tiene movimientos o registros asociados. Desactívelo en su lugar.'
      };
    }

    if (
      combined.includes('CHECK constraint failed') ||
      combined.includes('SQLITE_CONSTRAINT_CHECK')
    ) {
      return {
        codigo: 'VALIDACION',
        mensaje: 'Los datos ingresados no cumplen las restricciones de integridad del sistema.'
      };
    }
  }

  return {
    codigo: 'ERROR_INTERNO',
    mensaje: 'Ocurrió un error inesperado al procesar la operación. Intente nuevamente.'
  };
}
