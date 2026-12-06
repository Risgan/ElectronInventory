import { ipcMain } from 'electron';
import type { ZodType } from 'zod';
import type { AppErrorDetail, IpcResult } from '../../shared/types/ipc.types';
import { mapToIpcError } from '../core/errors';
import type { AppDatabase } from '../db/connection';

export type IpcRegistrar = (getDb: () => AppDatabase) => void;

export function handleIpc<TInput, TOutput>(
  canal: string,
  schema: ZodType<TInput>,
  handler: (input: TInput) => Promise<TOutput> | TOutput
): void {
  ipcMain.removeHandler(canal);
  ipcMain.handle(canal, async (_event, rawInput: unknown): Promise<IpcResult<TOutput>> => {
    const parsed = schema.safeParse(rawInput);
    if (!parsed.success) {
      const detalles: AppErrorDetail[] = parsed.error.issues.map((issue) => ({
        campo: issue.path.length > 0 ? issue.path.join('.') : undefined,
        mensaje: issue.message
      }));

      return {
        ok: false,
        error: {
          codigo: 'VALIDACION',
          mensaje: 'Revisa los datos ingresados.',
          detalles
        }
      };
    }

    try {
      const data = await handler(parsed.data);
      return { ok: true, data };
    } catch (err) {
      const mapped = mapToIpcError(err);
      if (mapped.codigo === 'ERROR_INTERNO') {
        console.error(`[IPC:${canal}] Error inesperado:`, err);
      }
      return { ok: false, error: mapped };
    }
  });
}
