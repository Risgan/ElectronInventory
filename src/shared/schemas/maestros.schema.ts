import { z } from 'zod';
import { TIPOS_TERCERO } from '../constants/enums';
import {
  decimalNoNegativoSchema,
  emailOpcionalSchema,
  idInputSchema,
  idPositivoOpcionalSchema,
  idPositivoSchema,
  soloActivosInputSchema,
  textoOpcionalSchema,
  textoRequeridoSchema
} from './common.schema';

// Categorías
export const listarCategoriasSchema = soloActivosInputSchema;

export const crearCategoriaSchema = z.object({
  nombre: textoRequeridoSchema.max(120, 'El nombre no puede superar 120 caracteres.'),
  idPadre: idPositivoOpcionalSchema
});

export const actualizarCategoriaSchema = z.object({
  id: idPositivoSchema,
  nombre: textoRequeridoSchema.max(120, 'El nombre no puede superar 120 caracteres.'),
  idPadre: idPositivoOpcionalSchema
});

export const cambiarEstadoCategoriaSchema = z.object({
  id: idPositivoSchema,
  activa: z.boolean()
});

export const eliminarCategoriaSchema = idInputSchema;

// Unidades de medida
export const listarUnidadesSchema = soloActivosInputSchema;

export const crearUnidadSchema = z.object({
  nombre: textoRequeridoSchema.max(80, 'El nombre no puede superar 80 caracteres.'),
  abreviatura: textoRequeridoSchema.max(15, 'La abreviatura no puede superar 15 caracteres.'),
  permiteDecimales: z.boolean()
});

export const actualizarUnidadSchema = z.object({
  id: idPositivoSchema,
  nombre: textoRequeridoSchema.max(80, 'El nombre no puede superar 80 caracteres.'),
  abreviatura: textoRequeridoSchema.max(15, 'La abreviatura no puede superar 15 caracteres.'),
  permiteDecimales: z.boolean()
});

export const cambiarEstadoUnidadSchema = z.object({
  id: idPositivoSchema,
  activa: z.boolean()
});

export const eliminarUnidadSchema = idInputSchema;

// Productos
export const listarProductosSchema = z
  .object({
    busqueda: z.string().trim().optional(),
    idCategoria: idPositivoOpcionalSchema,
    soloActivos: z.boolean().optional()
  })
  .optional();

export const obtenerProductoSchema = idInputSchema;

export const buscarRapidoProductoSchema = z.object({
  termino: z.string().trim().min(1, 'Ingrese un término de búsqueda.'),
  idBodega: idPositivoSchema.optional()
});

const productoBaseCampos = {
  sku: textoRequeridoSchema.max(60, 'El SKU no puede superar 60 caracteres.'),
  codigoBarras: textoOpcionalSchema,
  nombre: textoRequeridoSchema.max(180, 'El nombre no puede superar 180 caracteres.'),
  descripcion: textoOpcionalSchema,
  marca: textoOpcionalSchema,
  imagenPath: textoOpcionalSchema,
  idCategoria: idPositivoSchema,
  idUnidad: idPositivoSchema,
  stockMin: decimalNoNegativoSchema,
  stockMax: decimalNoNegativoSchema,
  costoPromedio: decimalNoNegativoSchema.optional(),
  precioVenta: decimalNoNegativoSchema
};

const validarStockMaxMin = (data: { stockMin: string; stockMax: string }, ctx: z.RefinementCtx): void => {
  const minVal = Number(data.stockMin);
  const maxVal = Number(data.stockMax);
  if (maxVal > 0 && maxVal < minVal) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['stockMax'],
      message: 'El stock máximo debe ser 0 o mayor o igual al stock mínimo.'
    });
  }
};

export const crearProductoSchema = z.object(productoBaseCampos).superRefine(validarStockMaxMin);

export const actualizarProductoSchema = z
  .object({
    id: idPositivoSchema,
    ...productoBaseCampos
  })
  .superRefine(validarStockMaxMin);

export const cambiarEstadoProductoSchema = z.object({
  id: idPositivoSchema,
  activo: z.boolean()
});

export const eliminarProductoSchema = idInputSchema;

// Terceros
export const listarTercerosSchema = z
  .object({
    busqueda: z.string().trim().optional(),
    tipo: z.enum(TIPOS_TERCERO).nullable().optional(),
    soloActivos: z.boolean().optional()
  })
  .optional();

export const crearTerceroSchema = z.object({
  tipo: z.enum(TIPOS_TERCERO, { errorMap: () => ({ message: 'Tipo de tercero inválido.' }) }),
  documento: textoRequeridoSchema.max(50, 'El documento no puede superar 50 caracteres.'),
  nombre: textoRequeridoSchema.max(180, 'El nombre no puede superar 180 caracteres.'),
  telefono: textoOpcionalSchema,
  email: emailOpcionalSchema,
  direccion: textoOpcionalSchema
});

export const actualizarTerceroSchema = z.object({
  id: idPositivoSchema,
  tipo: z.enum(TIPOS_TERCERO, { errorMap: () => ({ message: 'Tipo de tercero inválido.' }) }),
  documento: textoRequeridoSchema.max(50, 'El documento no puede superar 50 caracteres.'),
  nombre: textoRequeridoSchema.max(180, 'El nombre no puede superar 180 caracteres.'),
  telefono: textoOpcionalSchema,
  email: emailOpcionalSchema,
  direccion: textoOpcionalSchema
});

export const cambiarEstadoTerceroSchema = z.object({
  id: idPositivoSchema,
  activo: z.boolean()
});

export const eliminarTerceroSchema = idInputSchema;

// Bodegas
export const listarBodegasSchema = soloActivosInputSchema;

export const crearBodegaSchema = z.object({
  nombre: textoRequeridoSchema.max(120, 'El nombre de la bodega no puede superar 120 caracteres.'),
  ubicacion: textoOpcionalSchema,
  descripcion: textoOpcionalSchema,
  esPrincipal: z.boolean().optional()
});

export const actualizarBodegaSchema = z.object({
  id: idPositivoSchema,
  nombre: textoRequeridoSchema.max(120, 'El nombre de la bodega no puede superar 120 caracteres.'),
  ubicacion: textoOpcionalSchema,
  descripcion: textoOpcionalSchema,
  esPrincipal: z.boolean().optional()
});

export const cambiarEstadoBodegaSchema = z.object({
  id: idPositivoSchema,
  activa: z.boolean()
});

export const eliminarBodegaSchema = idInputSchema;
