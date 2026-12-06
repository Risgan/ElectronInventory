import { z } from 'zod';
import {
  ESTADOS_MOVIMIENTO,
  SUBTIPOS_AJUSTE_MANUAL,
  SUBTIPOS_SALIDA,
  TIPOS_MOVIMIENTO
} from '../constants/enums';
import {
  decimalNoNegativoSchema,
  decimalPositivoSchema,
  idInputSchema,
  idPositivoOpcionalSchema,
  idPositivoSchema,
  isoFechaOpcionalSchema,
  isoFechaSchema,
  textoOpcionalSchema,
  textoRequeridoSchema
} from './common.schema';

export const registrarEntradaSchema = z.object({
  idTercero: idPositivoSchema,
  idBodegaDestino: idPositivoSchema,
  fecha: isoFechaSchema,
  numeroReferencia: textoOpcionalSchema,
  observacion: textoOpcionalSchema,
  items: z
    .array(
      z.object({
        idProducto: idPositivoSchema,
        cantidad: decimalPositivoSchema,
        costoUnitario: decimalNoNegativoSchema
      })
    )
    .min(1, 'Debe agregar al menos un producto a la entrada.')
});

export const registrarSalidaSchema = z
  .object({
    subtipo: z.enum(SUBTIPOS_SALIDA, {
      errorMap: () => ({ message: 'Seleccione un subtipo de salida válido.' })
    }),
    idTercero: idPositivoOpcionalSchema,
    idBodegaOrigen: idPositivoSchema,
    fecha: isoFechaSchema,
    numeroReferencia: textoOpcionalSchema,
    observacion: textoOpcionalSchema,
    items: z
      .array(
        z.object({
          idProducto: idPositivoSchema,
          cantidad: decimalPositivoSchema,
          precioUnitario: decimalNoNegativoSchema.nullable().optional()
        })
      )
      .min(1, 'Debe agregar al menos un producto a la salida.')
  })
  .superRefine((data, ctx) => {
    if (data.subtipo === 'VENTA' && !data.idTercero) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['idTercero'],
        message: 'El cliente es obligatorio para salidas de tipo Venta.'
      });
    }
  });

export const registrarAjusteSchema = z.object({
  tipo: z.enum(['AJUSTE_ENTRADA', 'AJUSTE_SALIDA'], {
    errorMap: () => ({ message: 'Tipo de ajuste inválido.' })
  }),
  subtipo: z.enum(SUBTIPOS_AJUSTE_MANUAL, {
    errorMap: () => ({ message: 'Seleccione un motivo de ajuste válido.' })
  }),
  idBodega: idPositivoSchema,
  fecha: isoFechaSchema,
  observacion: textoRequeridoSchema,
  items: z
    .array(
      z.object({
        idProducto: idPositivoSchema,
        cantidad: decimalPositivoSchema,
        costoUnitario: decimalNoNegativoSchema.nullable().optional()
      })
    )
    .min(1, 'Debe agregar al menos un producto al ajuste.')
});

export const registrarTrasladoSchema = z
  .object({
    idBodegaOrigen: idPositivoSchema,
    idBodegaDestino: idPositivoSchema,
    fecha: isoFechaSchema,
    observacion: textoOpcionalSchema,
    items: z
      .array(
        z.object({
          idProducto: idPositivoSchema,
          cantidad: decimalPositivoSchema
        })
      )
      .min(1, 'Debe agregar al menos un producto al traslado.')
  })
  .superRefine((data, ctx) => {
    if (data.idBodegaOrigen === data.idBodegaDestino) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['idBodegaDestino'],
        message: 'La bodega destino debe ser diferente a la bodega origen.'
      });
    }
  });

export const anularMovimientoSchema = z.object({
  idMovimiento: idPositivoSchema,
  observacion: textoRequeridoSchema,
  fecha: isoFechaSchema.optional()
});

export const listarMovimientosSchema = z
  .object({
    fechaDesde: isoFechaOpcionalSchema,
    fechaHasta: isoFechaOpcionalSchema,
    tipo: z.enum(TIPOS_MOVIMIENTO).nullable().optional(),
    estado: z.enum(ESTADOS_MOVIMIENTO).nullable().optional(),
    idTercero: idPositivoOpcionalSchema,
    busqueda: z.string().trim().optional()
  })
  .optional();

export const obtenerDetalleMovimientoSchema = idInputSchema;

export const consultarStockBodegaSchema = z.object({
  idBodega: idPositivoSchema,
  idsProductos: z.array(idPositivoSchema)
});
