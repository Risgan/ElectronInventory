import { useState } from 'react';
import {
  Archive,
  CheckCircle2,
  FolderOpen,
  HardDriveDownload,
  History,
  RotateCcw,
  ShieldAlert
} from 'lucide-react';
import type { BackupResultDTO, ValidacionBackupDTO } from '@shared/types/configuracion.types';
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  ConfirmDialog,
  Input,
  StatusBadge,
  useToast
} from '../../components/ui';
import { useConfig } from '../../context/ConfigContext';
import { formatDateTime } from '../../lib/formatters';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function CopiasSeguridadTab() {
  const { config, reloadConfig } = useConfig();
  const toast = useToast();

  const [savingPrefs, setSavingPrefs] = useState(false);
  const [creatingBackup, setCreatingBackup] = useState(false);
  const [validatingBackup, setValidatingBackup] = useState(false);
  const [restoringBackup, setRestoringBackup] = useState(false);

  const [ultimoBackup, setUltimoBackup] = useState<BackupResultDTO | null>(null);
  const [backupValidado, setBackupValidado] = useState<ValidacionBackupDTO | null>(null);
  const [error, setError] = useState<string | null>(null);

  const guardarPreferenciasBackup = async (
    cambios: Partial<{ backupAutomaticoAlCerrar: boolean; rutaBackups: string | null }>
  ) => {
    setSavingPrefs(true);
    setError(null);
    try {
      const res = await window.api.configuracion.actualizarParametros({
        decimalesCantidad: config.decimalesCantidad,
        decimalesMoneda: config.decimalesMoneda,
        permitirStockNegativo: config.permitirStockNegativo,
        prefijoEntrada: config.prefijoEntrada,
        prefijoSalida: config.prefijoSalida,
        prefijoAjuste: config.prefijoAjuste,
        prefijoTraslado: config.prefijoTraslado,
        prefijoTomaFisica: config.prefijoTomaFisica,
        backupAutomaticoAlCerrar:
          cambios.backupAutomaticoAlCerrar ?? config.backupAutomaticoAlCerrar,
        rutaBackups:
          cambios.rutaBackups !== undefined ? cambios.rutaBackups : config.rutaBackups
      });

      if (res.ok) {
        await reloadConfig();
        toast.success('Configuración de respaldos actualizada');
      } else {
        setError(res.error.mensaje);
      }
    } catch {
      setError('No fue posible actualizar la configuración de respaldos.');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleCambiarCarpeta = async () => {
    setError(null);
    const res = await window.api.configuracion.seleccionarCarpetaBackups();
    if (!res.ok) {
      setError(res.error.mensaje);
      return;
    }
    if (res.data) {
      await guardarPreferenciasBackup({ rutaBackups: res.data.ruta });
    }
  };

  const handleCrearBackup = async () => {
    setCreatingBackup(true);
    setError(null);
    try {
      const res = await window.api.configuracion.crearBackup();
      if (res.ok) {
        setUltimoBackup(res.data);
        toast.success(
          'Copia de seguridad creada',
          `${res.data.nombreArchivo} (${formatBytes(res.data.tamanoBytes)})`
        );
      } else {
        setError(res.error.mensaje);
      }
    } catch {
      setError('Ocurrió un error al generar la copia de seguridad.');
    } finally {
      setCreatingBackup(false);
    }
  };

  const handleSeleccionarYValidar = async () => {
    setValidatingBackup(true);
    setError(null);
    try {
      const res = await window.api.configuracion.validarBackup();
      if (!res.ok) {
        setError(res.error.mensaje);
        return;
      }
      if (res.data) {
        setBackupValidado(res.data);
      }
    } catch {
      setError('No fue posible validar el archivo de respaldo seleccionado.');
    } finally {
      setValidatingBackup(false);
    }
  };

  const handleConfirmarRestauracion = async () => {
    if (!backupValidado) return;
    setRestoringBackup(true);
    setError(null);
    try {
      const res = await window.api.configuracion.restaurarBackup({
        rutaZip: backupValidado.rutaZip,
        confirmado: true
      });
      if (res.ok) {
        setBackupValidado(null);
        await reloadConfig();
        toast.success(
          'Copia de seguridad restaurada correctamente',
          `Se guardó un respaldo previo en: ${res.data.backupSeguridadPath}`
        );
      } else {
        setError(res.error.mensaje);
        setBackupValidado(null);
      }
    } catch {
      setError('Ocurrió un error al restaurar la copia de seguridad.');
      setBackupValidado(null);
    } finally {
      setRestoringBackup(false);
    }
  };

  return (
    <div className="space-y-5">
      {error ? (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      ) : null}

      {/* Ruta y respaldo automático */}
      <Card>
        <CardHeader
          title="Destino y Respaldo Automático"
          subtitle="Las copias de seguridad incluyen la base de datos SQLite completa y las imágenes locales."
        />
        <CardBody className="space-y-4">
          <div className="flex flex-wrap items-end gap-2.5">
            <Input
              label="Carpeta de copias de seguridad"
              value={config.rutaBackupsEfectiva}
              readOnly
              containerClassName="flex-1 min-w-[260px]"
              className="font-mono text-xs"
            />
            <Button
              variant="secondary"
              disabled={savingPrefs}
              leftIcon={<FolderOpen className="h-4 w-4" />}
              onClick={() => void handleCambiarCarpeta()}
            >
              Cambiar carpeta...
            </Button>
            {config.rutaBackups ? (
              <Button
                variant="ghost"
                disabled={savingPrefs}
                leftIcon={<RotateCcw className="h-4 w-4" />}
                onClick={() => void guardarPreferenciasBackup({ rutaBackups: null })}
              >
                Usar carpeta por defecto
              </Button>
            ) : null}
          </div>

          <label className="flex cursor-pointer items-start justify-between gap-4 rounded-lg border border-slate-200 bg-slate-50 p-4 select-none">
            <div className="space-y-1">
              <div className="text-sm font-medium text-slate-900">
                Crear copia de seguridad automática al cerrar la aplicación
              </div>
              <p className="text-xs text-slate-600">
                Al salir del sistema se guardará automáticamente un paquete .zip íntegro en la
                carpeta configurada.
              </p>
            </div>
            <input
              type="checkbox"
              disabled={savingPrefs}
              checked={config.backupAutomaticoAlCerrar}
              onChange={(e) =>
                void guardarPreferenciasBackup({ backupAutomaticoAlCerrar: e.target.checked })
              }
              className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300 text-blue-600 focus:ring-blue-500/30"
            />
          </label>
        </CardBody>
      </Card>

      {/* Tarjetas de acción */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Crear respaldo manual */}
        <Card>
          <CardHeader
            title="Crear Respaldo Manual"
            subtitle="Genera un paquete .zip consistente en un solo clic."
            action={<Archive className="h-5 w-5 text-blue-600" />}
          />
          <CardBody className="space-y-4">
            <p className="text-xs text-slate-600 leading-relaxed">
              Ejecuta un volcado consistente de SQLite (<span className="font-mono">VACUUM INTO</span>)
              junto con las fotografías de productos y el logotipo de la empresa.
            </p>

            <Button
              loading={creatingBackup}
              loadingText="Generando respaldo..."
              leftIcon={<HardDriveDownload className="h-4 w-4" />}
              onClick={() => void handleCrearBackup()}
            >
              Generar Backup (.zip)
            </Button>

            {ultimoBackup ? (
              <div className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900 space-y-1">
                <div className="flex items-center gap-1.5 font-semibold">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span>Último respaldo exitoso</span>
                </div>
                <div className="font-mono text-[11px] break-all">{ultimoBackup.rutaArchivo}</div>
                <div className="text-emerald-700">
                  {formatDateTime(ultimoBackup.creadoEn)} · {formatBytes(ultimoBackup.tamanoBytes)}
                </div>
              </div>
            ) : null}
          </CardBody>
        </Card>

        {/* Restaurar respaldo */}
        <Card>
          <CardHeader
            title="Restaurar Respaldo"
            subtitle="Reemplaza los datos actuales desde un archivo .zip validado."
            action={<History className="h-5 w-5 text-red-600" />}
          />
          <CardBody className="space-y-4">
            <p className="text-xs text-slate-600 leading-relaxed">
              El sistema verifica la integridad SQLite y las 12 tablas antes de restaurar, y crea
              una copia de seguridad preventiva de los datos actuales por si ocurre algún fallo.
            </p>

            <Button
              variant="secondary"
              loading={validatingBackup}
              loadingText="Validando archivo..."
              leftIcon={<ShieldAlert className="h-4 w-4 text-red-600" />}
              onClick={() => void handleSeleccionarYValidar()}
              className="border-red-300 text-red-700 hover:bg-red-50 hover:text-red-800"
            >
              Restaurar desde archivo (.zip)...
            </Button>
          </CardBody>
        </Card>
      </div>

      {/* Modal de confirmación crítica de restauración */}
      <ConfirmDialog
        open={backupValidado !== null}
        onClose={() => setBackupValidado(null)}
        onConfirm={handleConfirmarRestauracion}
        loading={restoringBackup}
        loadingText="Restaurando respaldo..."
        variant="danger"
        title="Restaurar Copia de Seguridad"
        confirmLabel="Restaurar y Reiniciar Datos"
        requireCheckbox
        checkboxLabel="Entiendo que los datos actuales serán reemplazados"
      >
        {backupValidado ? (
          <div className="space-y-3">
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900 truncate">
                  {backupValidado.nombreArchivo}
                </span>
                <StatusBadge variant="success">Integridad válida</StatusBadge>
              </div>
              <div className="grid grid-cols-2 gap-1 text-slate-600">
                <span>Tamaño: {formatBytes(backupValidado.tamanoBytes)}</span>
                <span>Esquema: v{backupValidado.schemaVersion} ({backupValidado.totalTablas} tablas)</span>
                <span>Productos: {backupValidado.totalProductos}</span>
                <span>Movimientos: {backupValidado.totalMovimientos}</span>
                <span className="col-span-2">
                  Imágenes incluidas: {backupValidado.incluyeMedia ? 'Sí' : 'No'}
                </span>
              </div>
            </div>

            <div className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800 leading-relaxed">
              Al restaurar este respaldo se reemplazará por completo la base de datos local actual
              y los archivos de imágenes. Todos los cambios posteriores a este respaldo se
              perderán.
            </div>
          </div>
        ) : null}
      </ConfirmDialog>
    </div>
  );
}
