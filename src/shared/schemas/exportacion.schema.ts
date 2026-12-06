import { z } from 'zod';
import { FORMATOS_EXPORTACION } from '../constants/enums';
import { idPositivoSchema } from './common.schema';
import { kardexFiltroSchema } from './kardex.schema';
import {
  reporteHistoricoFiltroSchema,
  reporteInventarioValorizadoFiltroSchema,
  reporteReabastecimientoFiltroSchema
} from './reportes.schema';

const formatoSchema = z.enum(FORMATOS_EXPORTACION, {
  errorMap: () => ({ message: 'Formato de exportación inválido.' })
});

export const exportarComprobanteSchema = z.object({
  idMovimiento: idPositivoSchema,
  formato: formatoSchema
});

export const exportarKardexSchema = z.object({
  filtro: kardexFiltroSchema,
  formato: formatoSchema
});

export const exportarPlanillaTomaFisicaSchema = z.object({
  idTomaFisica: idPositivoSchema,
  formato: formatoSchema
});

export const exportarInventarioValorizadoSchema = z.object({
  filtro: reporteInventarioValorizadoFiltroSchema.default({}),
  formato: formatoSchema
});

export const exportarReabastecimientoSchema = z.object({
  filtro: reporteReabastecimientoFiltroSchema.default({}),
  formato: formatoSchema
});

export const exportarHistoricoMovimientosSchema = z.object({
  filtro: reporteHistoricoFiltroSchema,
  formato: formatoSchema
});
