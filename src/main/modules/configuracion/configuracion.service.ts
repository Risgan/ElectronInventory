import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { dialog } from 'electron';
import type {
  ActualizarParametrosInput,
  ActualizarPerfilEmpresaInput,
  ConfiguracionDTO
} from '../../../shared/types/configuracion.types';
import { DomainError } from '../../core/errors';
import type { AppDatabase } from '../../db/connection';
import { ensureAppDirectories, getAppPaths } from '../../db/paths';
import { sincronizarPerfilEmpresaActiva } from '../empresas/empresas.service';

interface ConfiguracionRow {
  id: number;
  empresa_nombre: string;
  empresa_nit: string | null;
  empresa_direccion: string | null;
  empresa_telefono: string | null;
  empresa_logo_path: string | null;
  moneda_codigo: string;
  moneda_simbolo: string;
  decimales_cantidad: number;
  decimales_moneda: number;
  permitir_stock_negativo: number;
  prefijo_entrada: string;
  prefijo_salida: string;
  prefijo_ajuste: string;
  prefijo_traslado: string;
  prefijo_toma_fisica: string;
  backup_automatico_al_cerrar: number;
  ruta_backups: string | null;
}

function mapConfiguracionRow(row: ConfiguracionRow): ConfiguracionDTO {
  const paths = getAppPaths();
  const rutaBackupsLimpia = row.ruta_backups?.trim() || null;

  return {
    id: 1,
    empresaNombre: row.empresa_nombre,
    empresaNit: row.empresa_nit,
    empresaDireccion: row.empresa_direccion,
    empresaTelefono: row.empresa_telefono,
    empresaLogoPath: row.empresa_logo_path,
    monedaCodigo: row.moneda_codigo,
    monedaSimbolo: row.moneda_simbolo,
    decimalesCantidad: row.decimales_cantidad,
    decimalesMoneda: row.decimales_moneda,
    permitirStockNegativo: row.permitir_stock_negativo === 1,
    prefijoEntrada: row.prefijo_entrada,
    prefijoSalida: row.prefijo_salida,
    prefijoAjuste: row.prefijo_ajuste,
    prefijoTraslado: row.prefijo_traslado,
    prefijoTomaFisica: row.prefijo_toma_fisica,
    backupAutomaticoAlCerrar: row.backup_automatico_al_cerrar === 1,
    rutaBackups: rutaBackupsLimpia,
    rutaBackupsEfectiva: rutaBackupsLimpia ?? paths.backupsDir
  };
}

export function obtenerConfiguracion(db: AppDatabase): ConfiguracionDTO {
  const row = db
    .prepare(
      `SELECT
        id,
        empresa_nombre,
        empresa_nit,
        empresa_direccion,
        empresa_telefono,
        empresa_logo_path,
        moneda_codigo,
        moneda_simbolo,
        decimales_cantidad,
        decimales_moneda,
        permitir_stock_negativo,
        prefijo_entrada,
        prefijo_salida,
        prefijo_ajuste,
        prefijo_traslado,
        prefijo_toma_fisica,
        backup_automatico_al_cerrar,
        ruta_backups
      FROM configuracion
      WHERE id = 1`
    )
    .get<ConfiguracionRow>();

  if (!row) {
    throw new DomainError(
      'NO_ENCONTRADO',
      'No se encontró el registro de configuración del sistema.'
    );
  }

  return mapConfiguracionRow(row);
}

export function actualizarPerfilEmpresa(
  db: AppDatabase,
  input: ActualizarPerfilEmpresaInput
): ConfiguracionDTO {
  db.prepare(
    `UPDATE configuracion
    SET
      empresa_nombre = ?,
      empresa_nit = ?,
      empresa_direccion = ?,
      empresa_telefono = ?,
      empresa_logo_path = ?,
      moneda_codigo = ?,
      moneda_simbolo = ?
    WHERE id = 1`
  ).run(
    input.empresaNombre.trim(),
    input.empresaNit ?? null,
    input.empresaDireccion ?? null,
    input.empresaTelefono ?? null,
    input.empresaLogoPath ?? null,
    input.monedaCodigo.trim().toUpperCase(),
    input.monedaSimbolo.trim()
  );

  sincronizarPerfilEmpresaActiva(input.empresaNombre.trim(), input.empresaNit ?? null);
  return obtenerConfiguracion(db);
}

export function actualizarParametros(
  db: AppDatabase,
  input: ActualizarParametrosInput
): ConfiguracionDTO {
  db.prepare(
    `UPDATE configuracion
    SET
      decimales_cantidad = ?,
      decimales_moneda = ?,
      permitir_stock_negativo = ?,
      prefijo_entrada = ?,
      prefijo_salida = ?,
      prefijo_ajuste = ?,
      prefijo_traslado = ?,
      prefijo_toma_fisica = ?,
      backup_automatico_al_cerrar = ?,
      ruta_backups = ?
    WHERE id = 1`
  ).run(
    input.decimalesCantidad,
    input.decimalesMoneda,
    input.permitirStockNegativo ? 1 : 0,
    input.prefijoEntrada.trim(),
    input.prefijoSalida.trim(),
    input.prefijoAjuste.trim(),
    input.prefijoTraslado.trim(),
    input.prefijoTomaFisica.trim(),
    input.backupAutomaticoAlCerrar ? 1 : 0,
    input.rutaBackups ?? null
  );

  return obtenerConfiguracion(db);
}

export async function seleccionarLogoEmpresa(): Promise<{ rutaRelativa: string } | null> {
  const result = await dialog.showOpenDialog({
    title: 'Seleccionar logotipo de la empresa',
    properties: ['openFile'],
    filters: [
      {
        name: 'Imágenes',
        extensions: ['png', 'jpg', 'jpeg', 'webp']
      }
    ]
  });

  if (result.canceled || result.filePaths.length === 0) {
    return null;
  }

  const sourcePath = result.filePaths[0];
  const ext = path.extname(sourcePath).toLowerCase() || '.png';
  const allowedExts = new Set(['.png', '.jpg', '.jpeg', '.webp']);
  if (!allowedExts.has(ext)) {
    throw new DomainError(
      'ARCHIVO_INVALIDO',
      'Formato de logotipo no soportado. Use archivos PNG, JPG, JPEG o WEBP.'
    );
  }

  const paths = getAppPaths();
  ensureAppDirectories(paths);

  const fileName = `logo-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
  const destPath = path.join(paths.empresaMediaDir, fileName);
  fs.copyFileSync(sourcePath, destPath);

  return {
    rutaRelativa: `empresa/${fileName}`
  };
}

export async function seleccionarCarpetaBackups(): Promise<{ ruta: string } | null> {
  const result = await dialog.showOpenDialog({
    title: 'Seleccionar carpeta para copias de seguridad',
    properties: ['openDirectory', 'createDirectory']
  });

  if (result.canceled || result.filePaths.length === 0) {
    return null;
  }

  return {
    ruta: result.filePaths[0]
  };
}
