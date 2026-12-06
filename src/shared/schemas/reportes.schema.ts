import { z } from 'zod';
import { AGRUPACIONES_HISTORICO } from '../constants/enums';
import { idPositivoOpcionalSchema, isoFechaSchema } from './common.schema';

export const reporteInventarioValorizadoFiltroSchema = z
  .object({
    idBodega: idPositivoOpcionalSchema,
    idCategoria: idPositivoOpcionalSchema
  })
  .optional();

export const reporteReabastecimientoFiltroSchema = z
  .object({
    idBodega: idPositivoOpcionalSchema,
    idCategoria: idPositivoOpcionalSchema
  })
  .optional();

export const reporteHistoricoFiltroSchema = z.object({
  fechaDesde: isoFechaSchema,
  fechaHasta: isoFechaSchema,
  agruparPor: z.enum(AGRUPACIONES_HISTORICO, {
    errorMap: () => ({ message: 'Criterio de agrupación inválido.' })
  })
});
