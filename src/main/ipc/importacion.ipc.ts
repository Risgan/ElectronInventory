import { CANALES_IPC } from '../../shared/constants/canales-ipc';
import {
  exportarExcelDatosSchema,
  importarExcelSchema,
  plantillaExcelSchema
} from '../../shared/schemas/importacion.schema';
import {
  exportarDatosExcel,
  generarPlantillaExcel,
  importarDesdeExcel
} from '../modules/importacion/excel-import-export.service';
import { handleIpc, type IpcRegistrar } from './ipc-helper';

export const registerImportacionIpc: IpcRegistrar = (getDb) => {
  handleIpc(
    CANALES_IPC.IMPORTACION.DESCARGAR_PLANTILLA,
    plantillaExcelSchema,
    (input) => generarPlantillaExcel(input.entidad)
  );

  handleIpc(
    CANALES_IPC.IMPORTACION.EXPORTAR_DATOS,
    exportarExcelDatosSchema,
    (input) => exportarDatosExcel(getDb(), input.entidad)
  );

  handleIpc(
    CANALES_IPC.IMPORTACION.IMPORTAR_EXCEL,
    importarExcelSchema,
    (input) => importarDesdeExcel(getDb, input.entidad)
  );
};
