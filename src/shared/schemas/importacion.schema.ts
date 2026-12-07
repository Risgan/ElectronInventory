import { z } from 'zod';

export const entidadExcelSchema = z.enum([
  'todo',
  'empresas',
  'categorias',
  'unidades',
  'bodegas',
  'terceros',
  'productos',
  'inventario'
]);

export const plantillaExcelSchema = z.object({
  entidad: entidadExcelSchema
});

export const exportarExcelDatosSchema = z.object({
  entidad: entidadExcelSchema
});

export const importarExcelSchema = z.object({
  entidad: entidadExcelSchema
});
