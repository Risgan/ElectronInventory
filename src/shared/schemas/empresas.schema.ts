import { z } from 'zod';
import { PALETA_COLORES_EMPRESA } from '../constants/paleta-colores';
import { textoOpcionalSchema, textoRequeridoSchema } from './common.schema';

const colorIdsValidos = new Set<string>(PALETA_COLORES_EMPRESA.map((c) => c.id));

const colorIdSchema = z
  .string()
  .trim()
  .refine((val) => colorIdsValidos.has(val), {
    message: 'Seleccione un color válido de la paleta.'
  });

const empresaIdSchema = z
  .string()
  .trim()
  .min(1, 'Identificador de empresa inválido.')
  .max(80)
  .regex(/^[a-z0-9-]+$/, 'Identificador de empresa inválido.');

export const crearEmpresaSchema = z.object({
  nombre: textoRequeridoSchema.max(150, 'El nombre de la empresa no puede superar 150 caracteres.'),
  nit: textoOpcionalSchema,
  colorId: colorIdSchema,
  seleccionarAlCrear: z.boolean().optional()
});

export const actualizarEmpresaSchema = z.object({
  id: empresaIdSchema,
  nombre: textoRequeridoSchema.max(150, 'El nombre de la empresa no puede superar 150 caracteres.'),
  nit: textoOpcionalSchema,
  colorId: colorIdSchema
});

export const seleccionarEmpresaSchema = z.object({
  id: empresaIdSchema
});

export const cambiarEstadoEmpresaSchema = z.object({
  id: empresaIdSchema,
  activa: z.boolean()
});
