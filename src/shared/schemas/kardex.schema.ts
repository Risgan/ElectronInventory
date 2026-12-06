import { z } from 'zod';
import {
  idPositivoOpcionalSchema,
  isoFechaOpcionalSchema
} from './common.schema';

export const kardexFiltroSchema = z.object({
  idProducto: idPositivoOpcionalSchema,
  idBodega: idPositivoOpcionalSchema,
  fechaDesde: isoFechaOpcionalSchema,
  fechaHasta: isoFechaOpcionalSchema
});
