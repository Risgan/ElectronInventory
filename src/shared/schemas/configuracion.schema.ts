import { z } from 'zod';
import { textoOpcionalSchema, textoRequeridoSchema } from './common.schema';

export const actualizarPerfilEmpresaSchema = z.object({
  empresaNombre: textoRequeridoSchema.max(180, 'El nombre de la empresa no puede superar 180 caracteres.'),
  empresaNit: textoOpcionalSchema,
  empresaDireccion: textoOpcionalSchema,
  empresaTelefono: textoOpcionalSchema,
  empresaLogoPath: textoOpcionalSchema,
  monedaCodigo: textoRequeridoSchema.max(10, 'El código de moneda no puede superar 10 caracteres.'),
  monedaSimbolo: textoRequeridoSchema.max(5, 'El símbolo de moneda no puede superar 5 caracteres.')
});

export const actualizarParametrosSchema = z.object({
  decimalesCantidad: z
    .number()
    .int('Debe ser un número entero.')
    .min(0, 'Mínimo 0 decimales.')
    .max(4, 'Máximo 4 decimales.'),
  decimalesMoneda: z
    .number()
    .int('Debe ser un número entero.')
    .min(0, 'Mínimo 0 decimales.')
    .max(4, 'Máximo 4 decimales.'),
  permitirStockNegativo: z.boolean(),
  prefijoEntrada: textoRequeridoSchema.max(15, 'El prefijo no puede superar 15 caracteres.'),
  prefijoSalida: textoRequeridoSchema.max(15, 'El prefijo no puede superar 15 caracteres.'),
  prefijoAjuste: textoRequeridoSchema.max(15, 'El prefijo no puede superar 15 caracteres.'),
  prefijoTraslado: textoRequeridoSchema.max(15, 'El prefijo no puede superar 15 caracteres.'),
  prefijoTomaFisica: textoRequeridoSchema.max(15, 'El prefijo no puede superar 15 caracteres.'),
  backupAutomaticoAlCerrar: z.boolean(),
  rutaBackups: textoOpcionalSchema
});

export const restaurarBackupSchema = z.object({
  rutaZip: textoRequeridoSchema,
  confirmado: z.literal(true, {
    errorMap: () => ({ message: 'Debe confirmar explícitamente la restauración del respaldo.' })
  })
});
