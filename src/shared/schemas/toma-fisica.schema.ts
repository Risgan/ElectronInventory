import { z } from 'zod';
import { ESTADOS_TOMA_FISICA } from '../constants/enums';
import {
  decimalNoNegativoSchema,
  idInputSchema,
  idPositivoOpcionalSchema,
  idPositivoSchema,
  textoOpcionalSchema
} from './common.schema';

export const listarTomasFisicasSchema = z
  .object({
    estado: z.enum(ESTADOS_TOMA_FISICA).optional()
  })
  .optional();

export const obtenerTomaFisicaSchema = idInputSchema;

export const crearTomaFisicaSchema = z.object({
  idBodega: idPositivoSchema,
  idCategoria: idPositivoOpcionalSchema,
  ocultarStockTeorico: z.boolean().optional(),
  observacion: textoOpcionalSchema
});

export const actualizarConteoTomaSchema = z.object({
  idTomaFisica: idPositivoSchema,
  items: z
    .array(
      z.object({
        idDetalle: idPositivoSchema,
        stockFisico: decimalNoNegativoSchema.nullable(),
        aprobado: z.boolean().optional()
      })
    )
    .min(1, 'Debe enviar al menos un ítem para actualizar.')
});

export const actualizarOcultarTeoricoSchema = z.object({
  idTomaFisica: idPositivoSchema,
  ocultarStockTeorico: z.boolean()
});

export const conciliarTomaFisicaSchema = z.object({
  idTomaFisica: idPositivoSchema,
  observacion: textoOpcionalSchema
});

export const cancelarTomaFisicaSchema = z.object({
  idTomaFisica: idPositivoSchema,
  observacion: textoOpcionalSchema
});
