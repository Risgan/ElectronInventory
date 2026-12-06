import { z } from 'zod';

export const decimalStringSchema = z
  .string()
  .trim()
  .regex(/^-?\d+(\.\d{1,6})?$/, 'Debe ingresar un valor numérico válido.');

export const decimalNoNegativoSchema = decimalStringSchema.refine(
  (v) => !v.startsWith('-'),
  'El valor debe ser mayor o igual a cero.'
);

export const decimalPositivoSchema = decimalNoNegativoSchema.refine(
  (v) => Number(v) > 0,
  'El valor debe ser mayor a cero.'
);

export const idPositivoSchema = z
  .number({ invalid_type_error: 'Identificador inválido.' })
  .int('Identificador inválido.')
  .positive('Identificador inválido.');

export const idPositivoOpcionalSchema = idPositivoSchema.nullable().optional();

export const isoFechaSchema = z.string().trim().min(10, 'Fecha inválida.');

export const isoFechaOpcionalSchema = z
  .string()
  .trim()
  .transform((v) => (v.length === 0 ? null : v))
  .nullable()
  .optional();

export const textoRequeridoSchema = z.string().trim().min(1, 'Este campo es obligatorio.');

export const textoOpcionalSchema = z
  .string()
  .trim()
  .transform((v) => (v.length === 0 ? null : v))
  .nullable()
  .optional();

export const emailOpcionalSchema = z
  .string()
  .trim()
  .transform((v) => (v.length === 0 ? null : v))
  .nullable()
  .optional()
  .refine(
    (v) => v === null || v === undefined || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
    'Ingrese un correo electrónico válido.'
  );

export const voidInputSchema = z.undefined().or(z.null()).optional();

export const idInputSchema = z.object({
  id: idPositivoSchema
});

export const soloActivosInputSchema = z
  .object({
    soloActivas: z.boolean().optional()
  })
  .optional();
