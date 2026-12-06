export interface ConfiguracionDTO {
  id: 1;
  empresaNombre: string;
  empresaNit: string | null;
  empresaDireccion: string | null;
  empresaTelefono: string | null;
  empresaLogoPath: string | null;
  monedaCodigo: string;
  monedaSimbolo: string;
  decimalesCantidad: number;
  decimalesMoneda: number;
  permitirStockNegativo: boolean;
  prefijoEntrada: string;
  prefijoSalida: string;
  prefijoAjuste: string;
  prefijoTraslado: string;
  prefijoTomaFisica: string;
  backupAutomaticoAlCerrar: boolean;
  rutaBackups: string | null;
  rutaBackupsEfectiva: string;
}

export interface ActualizarPerfilEmpresaInput {
  empresaNombre: string;
  empresaNit?: string | null;
  empresaDireccion?: string | null;
  empresaTelefono?: string | null;
  empresaLogoPath?: string | null;
  monedaCodigo: string;
  monedaSimbolo: string;
}

export interface ActualizarParametrosInput {
  decimalesCantidad: number;
  decimalesMoneda: number;
  permitirStockNegativo: boolean;
  prefijoEntrada: string;
  prefijoSalida: string;
  prefijoAjuste: string;
  prefijoTraslado: string;
  prefijoTomaFisica: string;
  backupAutomaticoAlCerrar: boolean;
  rutaBackups?: string | null;
}

export interface BackupResultDTO {
  rutaArchivo: string;
  nombreArchivo: string;
  tamanoBytes: number;
  creadoEn: string;
}

export interface ValidacionBackupDTO {
  rutaZip: string;
  nombreArchivo: string;
  tamanoBytes: number;
  schemaVersion: number;
  totalTablas: number;
  incluyeMedia: boolean;
  totalProductos: number;
  totalMovimientos: number;
}

export interface RestaurarBackupInput {
  rutaZip: string;
  confirmado: true;
}

export interface RestaurarBackupResult {
  restaurado: true;
  backupSeguridadPath: string;
}
