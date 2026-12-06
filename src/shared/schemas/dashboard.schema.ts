import { z } from 'zod';

export const obtenerResumenDashboardSchema = z
  .object({
    diasSinMovimiento: z.union([z.literal(60), z.literal(90)]).optional()
  })
  .optional();
