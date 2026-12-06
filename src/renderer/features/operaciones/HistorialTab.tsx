import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Eye,
  FileSpreadsheet,
  FileText,
  History,
  Link2,
  RotateCcw,
  Search
} from 'lucide-react';
import type { EstadoMovimiento, TipoMovimiento } from '@shared/constants/enums';
import type { TerceroDTO } from '@shared/types/maestros.types';
import type {
  MovimientoDetalleCompletoDTO,
  MovimientoResumenDTO
} from '@shared/types/operaciones.types';
import {
  Button,
  Card,
  CardBody,
  ConfirmDialog,
  EmptyState,
  Input,
  Modal,
  Select,
  StatusBadge,
  TableSkeleton,
  useToast
} from '@renderer/components/ui';
import { useConfig } from '@renderer/context/ConfigContext';
import { formatDateTime } from '@renderer/lib/formatters';
import {
  getSubtipoLabel,
  TIPO_MOVIMIENTO_BADGE,
  TIPO_MOVIMIENTO_LABEL
} from './operaciones.helpers';

export interface HistorialTabProps {
  terceros: TerceroDTO[];
  refreshTrigger: number;
}

const TIPO_FILTRO_OPTIONS = [
  { value: '', label: 'Todos los tipos' },
  { value: 'ENTRADA', label: 'Entrada' },
  { value: 'SALIDA', label: 'Salida' },
  { value: 'AJUSTE_ENTRADA', label: 'Ajuste (+)' },
  { value: 'AJUSTE_SALIDA', label: 'Ajuste (-)' },
  { value: 'TRASLADO', label: 'Traslado' },
  { value: 'ANULACION', label: 'Anulación' },
];

const ESTADO_FILTRO_OPTIONS = [
  { value: '', label: 'Todos los estados' },
  { value: 'ACTIVO', label: 'Activo' },
  { value: 'ANULADO', label: 'Anulado' },
];

function formatBodegasResumen(mov: MovimientoResumenDTO): string {
  if (mov.bodegaOrigenNombre && mov.bodegaDestinoNombre) {
    return `${mov.bodegaOrigenNombre} → ${mov.bodegaDestinoNombre}`;
  }
  return mov.bodegaDestinoNombre ?? mov.bodegaOrigenNombre ?? '—';
}

export function HistorialTab({ terceros, refreshTrigger }: HistorialTabProps) {
  const { formatCurrency, formatQuantity } = useConfig();
  const toast = useToast();

  const [fechaDesde, setFechaDesde] = useState('');
  const [fechaHasta, setFechaHasta] = useState('');
  const [tipo, setTipo] = useState('');
  const [estado, setEstado] = useState('');
  const [idTercero, setIdTercero] = useState('');
  const [busqueda, setBusqueda] = useState('');

  const [movimientos, setMovimientos] = useState<MovimientoResumenDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Modal detalle
  const [detalleOpen, setDetalleOpen] = useState(false);
  const [detalleLoading, setDetalleLoading] = useState(false);
  const [detalle, setDetalle] = useState<MovimientoDetalleCompletoDTO | null>(null);
  const [exportando, setExportando] = useState<'PDF' | 'XLSX' | null>(null);

  // ConfirmDialog anulación
  const [anulandoTarget, setAnulandoTarget] = useState<MovimientoResumenDTO | null>(null);
  const [anulandoLoading, setAnulandoLoading] = useState(false);

  const cargarMovimientos = useCallback(async () => {
    setLoading(true);
    setErrorBanner(null);
    try {
      const res = await window.api.operaciones.listar({
        fechaDesde: fechaDesde || null,
        fechaHasta: fechaHasta || null,
        tipo: (tipo || null) as TipoMovimiento | null,
        estado: (estado || null) as EstadoMovimiento | null,
        idTercero: idTercero ? Number(idTercero) : null,
        busqueda: busqueda.trim() || undefined,
      });

      if (!res.ok) {
        setErrorBanner(res.error.mensaje);
        setMovimientos([]);
        return;
      }

      setMovimientos(res.data);
    } catch {
      setErrorBanner('No fue posible cargar el historial de movimientos.');
    } finally {
      setLoading(false);
    }
  }, [fechaDesde, fechaHasta, tipo, estado, idTercero, busqueda]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void cargarMovimientos();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [cargarMovimientos, refreshTrigger]);

  const abrirDetalle = async (idMovimiento: number) => {
    setDetalleOpen(true);
    setDetalleLoading(true);
    setDetalle(null);
    try {
      const res = await window.api.operaciones.obtenerDetalle({ id: idMovimiento });
      if (!res.ok) {
        toast.error('No se pudo cargar el detalle', res.error.mensaje);
        setDetalleOpen(false);
        return;
      }
      setDetalle(res.data);
    } catch {
      toast.error('No se pudo cargar el detalle del movimiento.');
      setDetalleOpen(false);
    } finally {
      setDetalleLoading(false);
    }
  };

  const handleExportarComprobante = async (idMovimiento: number, formato: 'PDF' | 'XLSX') => {
    setExportando(formato);
    try {
      const res = await window.api.exportacion.comprobanteMovimiento({
        idMovimiento,
        formato,
      });
      if (!res.ok) {
        toast.error(`Error al exportar ${formato}`, res.error.mensaje);
        return;
      }
      if (!res.data.cancelado) {
        toast.success(`Comprobante ${formato} exportado correctamente`);
      }
    } catch {
      toast.error(`No fue posible exportar el comprobante en ${formato}.`);
    } finally {
      setExportando(null);
    }
  };

  const handleConfirmarAnulacion = async (motivo?: string) => {
    if (!anulandoTarget || !motivo?.trim()) return;
    setAnulandoLoading(true);
    try {
      const res = await window.api.operaciones.anular({
        idMovimiento: anulandoTarget.id,
        observacion: motivo.trim(),
      });

      if (!res.ok) {
        toast.error('No se pudo anular el documento', res.error.mensaje);
        return;
      }

      toast.success(
        `Documento ${res.data.consecutivoOriginal} anulado`,
        `Se generó el contra-asiento ${res.data.consecutivoAnulacion}.`
      );
      setAnulandoTarget(null);
      if (detalle && detalle.id === anulandoTarget.id) {
        setDetalleOpen(false);
      }
      void cargarMovimientos();
    } catch {
      toast.error('Ocurrió un error al anular el movimiento.');
    } finally {
      setAnulandoLoading(false);
    }
  };

  const limpiarFiltros = () => {
    setFechaDesde('');
    setFechaHasta('');
    setTipo('');
    setEstado('');
    setIdTercero('');
    setBusqueda('');
  };

  const hayFiltrosActivos = Boolean(
    fechaDesde || fechaHasta || tipo || estado || idTercero || busqueda.trim()
  );

  const terceroOptions = useMemo(
    () => [
      { value: '', label: 'Todos los terceros' },
      ...terceros.map((t) => ({
        value: String(t.id),
        label: `${t.nombre} (${t.documento})`,
      })),
    ],
    [terceros]
  );

  return (
    <div className="space-y-4">
      {errorBanner ? (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {errorBanner}
        </div>
      ) : null}

      {/* Barra de filtros */}
      <Card>
        <CardBody className="p-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3 lg:grid-cols-6">
            <Input
              label="Desde"
              type="date"
              value={fechaDesde}
              onChange={(e) => setFechaDesde(e.target.value)}
            />
            <Input
              label="Hasta"
              type="date"
              value={fechaHasta}
              onChange={(e) => setFechaHasta(e.target.value)}
            />
            <Select
              label="Tipo"
              value={tipo}
              onChange={(e) => setTipo(e.target.value)}
              options={TIPO_FILTRO_OPTIONS}
            />
            <Select
              label="Estado"
              value={estado}
              onChange={(e) => setEstado(e.target.value)}
              options={ESTADO_FILTRO_OPTIONS}
            />
            <Select
              label="Tercero"
              value={idTercero}
              onChange={(e) => setIdTercero(e.target.value)}
              options={terceroOptions}
            />
            <Input
              label="Buscar"
              leftIcon={<Search className="h-4 w-4" />}
              placeholder="Consecutivo o ref..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
          </div>
          {hayFiltrosActivos ? (
            <div className="mt-3 flex justify-end">
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                onClick={limpiarFiltros}
              >
                Limpiar filtros
              </Button>
            </div>
          ) : null}
        </CardBody>
      </Card>

      {/* Tabla de historial */}
      {loading ? (
        <TableSkeleton rows={7} columns={8} />
      ) : movimientos.length === 0 ? (
        <EmptyState
          icon={<History className="h-6 w-6" />}
          title={
            hayFiltrosActivos
              ? 'No se encontraron registros con los filtros aplicados'
              : 'Aún no hay movimientos registrados'
          }
          description={
            hayFiltrosActivos
              ? 'Ajusta el rango de fechas o los filtros de búsqueda para ver otros documentos.'
              : 'Registra una Entrada, Salida, Ajuste o Traslado para ver su historial aquí.'
          }
          action={
            hayFiltrosActivos ? (
              <Button variant="secondary" size="sm" onClick={limpiarFiltros}>
                Limpiar filtros
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <th className="px-3.5 py-2.5 text-left">Consecutivo</th>
                  <th className="px-3.5 py-2.5 text-left">Fecha y hora</th>
                  <th className="px-3.5 py-2.5 text-left">Tipo / Subtipo</th>
                  <th className="px-3.5 py-2.5 text-left">Tercero</th>
                  <th className="px-3.5 py-2.5 text-left">Bodega(s)</th>
                  <th className="px-3.5 py-2.5 text-right">Valor Total</th>
                  <th className="px-3.5 py-2.5 text-center">Estado</th>
                  <th className="px-3.5 py-2.5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {movimientos.map((mov) => {
                  const puedeAnular = mov.estado === 'ACTIVO' && mov.tipo !== 'ANULACION';
                  const subtipoTexto = getSubtipoLabel(mov.subtipo);
                  return (
                    <tr
                      key={mov.id}
                      className={[
                        'transition-colors hover:bg-slate-50',
                        mov.estado === 'ANULADO' ? 'bg-slate-50/60 text-slate-500' : '',
                      ].join(' ')}
                    >
                      <td className="px-3.5 py-2.5">
                        <span className="font-mono text-xs font-semibold text-slate-900">
                          {mov.consecutivo}
                        </span>
                        {mov.consecutivoAnulado ? (
                          <div className="text-[11px] text-red-600">
                            Anula {mov.consecutivoAnulado}
                          </div>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-2.5 text-xs text-slate-600 tabular-nums">
                        {formatDateTime(mov.fecha)}
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge variant={TIPO_MOVIMIENTO_BADGE[mov.tipo]} dot={false}>
                            {TIPO_MOVIMIENTO_LABEL[mov.tipo]}
                          </StatusBadge>
                          {subtipoTexto ? (
                            <span className="text-xs text-slate-500">{subtipoTexto}</span>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5 text-xs text-slate-700">
                        {mov.terceroNombre ?? '—'}
                      </td>
                      <td className="px-3.5 py-2.5 text-xs text-slate-700">
                        {formatBodegasResumen(mov)}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-medium text-slate-900 tabular-nums">
                        {formatCurrency(mov.valorTotal)}
                      </td>
                      <td className="px-3.5 py-2.5 text-center">
                        <StatusBadge
                          variant={mov.estado === 'ACTIVO' ? 'success' : 'danger'}
                        >
                          {mov.estado === 'ACTIVO' ? 'Activo' : 'Anulado'}
                        </StatusBadge>
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            leftIcon={<Eye className="h-3.5 w-3.5" />}
                            onClick={() => void abrirDetalle(mov.id)}
                          >
                            Ver detalle
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            title="Exportar comprobante PDF"
                            onClick={() => void handleExportarComprobante(mov.id, 'PDF')}
                            leftIcon={<FileText className="h-3.5 w-3.5" />}
                          >
                            PDF
                          </Button>
                          {puedeAnular ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-red-600 hover:bg-red-50 hover:text-red-700"
                              leftIcon={<Ban className="h-3.5 w-3.5" />}
                              onClick={() => setAnulandoTarget(mov)}
                            >
                              Anular
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Modal Ver Detalle */}
      <Modal
        open={detalleOpen}
        onClose={() => setDetalleOpen(false)}
        title={detalle ? `Comprobante ${detalle.consecutivo}` : 'Detalle del movimiento'}
        description={
          detalle
            ? `${TIPO_MOVIMIENTO_LABEL[detalle.tipo]}${detalle.subtipo ? ` · ${getSubtipoLabel(detalle.subtipo)}` : ''} · ${formatDateTime(detalle.fecha)}`
            : undefined
        }
        size="xl"
        footer={
          detalle ? (
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<FileText className="h-4 w-4" />}
                  loading={exportando === 'PDF'}
                  loadingText="Exportando..."
                  onClick={() => void handleExportarComprobante(detalle.id, 'PDF')}
                >
                  Exportar PDF
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<FileSpreadsheet className="h-4 w-4" />}
                  loading={exportando === 'XLSX'}
                  loadingText="Exportando..."
                  onClick={() => void handleExportarComprobante(detalle.id, 'XLSX')}
                >
                  Exportar Excel
                </Button>
              </div>

              <div className="flex items-center gap-2">
                {detalle.estado === 'ACTIVO' && detalle.tipo !== 'ANULACION' ? (
                  <Button
                    variant="danger"
                    size="sm"
                    leftIcon={<Ban className="h-4 w-4" />}
                    onClick={() => setAnulandoTarget(detalle)}
                  >
                    Anular documento
                  </Button>
                ) : null}
                <Button variant="secondary" size="sm" onClick={() => setDetalleOpen(false)}>
                  Cerrar
                </Button>
              </div>
            </div>
          ) : undefined
        }
      >
        {detalleLoading || !detalle ? (
          <TableSkeleton rows={4} columns={5} />
        ) : (
          <div className="space-y-4">
            {/* Trazabilidad de anulación */}
            {detalle.idMovimientoAnulado && detalle.consecutivoAnulado ? (
              <div className="flex items-center justify-between rounded-md border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                <div className="flex items-center gap-2">
                  <Link2 className="h-4 w-4 shrink-0" />
                  <span>
                    Este documento es un contra-asiento que anula el movimiento{' '}
                    <strong className="font-mono">{detalle.consecutivoAnulado}</strong>.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void abrirDetalle(detalle.idMovimientoAnulado!)}
                  className="font-semibold text-blue-700 hover:underline"
                >
                  Ver original
                </button>
              </div>
            ) : null}

            {detalle.idMovimientoAnulacion && detalle.consecutivoAnulacion ? (
              <div className="flex items-center justify-between rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900">
                <div className="flex items-center gap-2">
                  <Link2 className="h-4 w-4 shrink-0" />
                  <span>
                    Documento ANULADO mediante el contra-asiento{' '}
                    <strong className="font-mono">{detalle.consecutivoAnulacion}</strong>.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void abrirDetalle(detalle.idMovimientoAnulacion!)}
                  className="font-semibold text-red-700 hover:underline"
                >
                  Ver contra-asiento
                </button>
              </div>
            ) : null}

            {/* Metadatos */}
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs md:grid-cols-4">
              <div>
                <span className="text-slate-500">Estado</span>
                <div className="mt-1">
                  <StatusBadge variant={detalle.estado === 'ACTIVO' ? 'success' : 'danger'}>
                    {detalle.estado === 'ACTIVO' ? 'Activo' : 'Anulado'}
                  </StatusBadge>
                </div>
              </div>
              <div>
                <span className="text-slate-500">Tercero</span>
                <p className="mt-1 font-medium text-slate-900">{detalle.terceroNombre ?? '—'}</p>
              </div>
              <div>
                <span className="text-slate-500">Bodega(s)</span>
                <p className="mt-1 font-medium text-slate-900">{formatBodegasResumen(detalle)}</p>
              </div>
              <div>
                <span className="text-slate-500">N.º Referencia</span>
                <p className="mt-1 font-medium text-slate-900">
                  {detalle.numeroReferencia ?? '—'}
                </p>
              </div>
              {detalle.observacion ? (
                <div className="col-span-2 md:col-span-4">
                  <span className="text-slate-500">Observación</span>
                  <p className="mt-0.5 text-slate-800">{detalle.observacion}</p>
                </div>
              ) : null}
            </div>

            {/* Tabla de líneas */}
            <div className="overflow-x-auto rounded-md border border-slate-200">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 font-semibold uppercase tracking-wide text-slate-600">
                    <th className="px-3 py-2 text-left">SKU</th>
                    <th className="px-3 py-2 text-left">Producto</th>
                    <th className="px-3 py-2 text-left">Bodega</th>
                    <th className="px-3 py-2 text-center">Dir.</th>
                    <th className="px-3 py-2 text-right">Cantidad</th>
                    <th className="px-3 py-2 text-right">Costo Unit.</th>
                    <th className="px-3 py-2 text-right">Valor Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {detalle.lineas.map((linea) => (
                    <tr key={linea.id}>
                      <td className="px-3 py-2 font-mono font-medium text-slate-700">
                        {linea.productoSku}
                      </td>
                      <td className="px-3 py-2 font-medium text-slate-900">
                        {linea.productoNombre}
                      </td>
                      <td className="px-3 py-2 text-slate-600">{linea.bodegaNombre}</td>
                      <td className="px-3 py-2 text-center">
                        <StatusBadge
                          variant={linea.direccion === 'ENTRADA' ? 'success' : 'warning'}
                          dot={false}
                        >
                          {linea.direccion === 'ENTRADA' ? 'Entrada' : 'Salida'}
                        </StatusBadge>
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {formatQuantity(linea.cantidad, true)} {linea.unidadAbreviatura}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {formatCurrency(linea.costoUnitario)}
                      </td>
                      <td className="px-3 py-2 text-right font-medium text-slate-900 tabular-nums">
                        {formatCurrency(linea.valorTotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-slate-200 bg-slate-50 font-semibold text-slate-900">
                    <td colSpan={6} className="px-3 py-2.5 text-right">
                      VALOR TOTAL DEL DOCUMENTO ({detalle.totalItems}{' '}
                      {detalle.totalItems === 1 ? 'ítem' : 'ítems'}):
                    </td>
                    <td className="px-3 py-2.5 text-right text-sm tabular-nums">
                      {formatCurrency(detalle.valorTotal)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )}
      </Modal>

      {/* ConfirmDialog Anulación (prohibido DELETE) */}
      <ConfirmDialog
        open={Boolean(anulandoTarget)}
        onClose={() => setAnulandoTarget(null)}
        onConfirm={handleConfirmarAnulacion}
        title={
          anulandoTarget
            ? `Anular documento ${anulandoTarget.consecutivo}`
            : 'Anular documento'
        }
        description="Esta acción no elimina el documento. Se marcará como ANULADO y se generará un movimiento de contra-asiento automático."
        variant="danger"
        confirmLabel="Confirmar Anulación"
        cancelLabel="Cancelar"
        loading={anulandoLoading}
        loadingText="Anulando..."
        requireReason
        reasonLabel="Motivo de anulación"
        reasonPlaceholder="Ingresa el motivo obligatorio de la anulación..."
      >
        {anulandoTarget ? (
          <div className="space-y-2 text-xs">
            <div className="grid grid-cols-2 gap-2 rounded-md border border-slate-200 bg-slate-50 p-2.5">
              <div>
                <span className="text-slate-500">Tipo:</span>{' '}
                <strong className="text-slate-800">
                  {TIPO_MOVIMIENTO_LABEL[anulandoTarget.tipo]}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">Fecha:</span>{' '}
                <strong className="text-slate-800">
                  {formatDateTime(anulandoTarget.fecha)}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">Bodega(s):</span>{' '}
                <strong className="text-slate-800">
                  {formatBodegasResumen(anulandoTarget)}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">Valor total:</span>{' '}
                <strong className="text-slate-800 tabular-nums">
                  {formatCurrency(anulandoTarget.valorTotal)}
                </strong>
              </div>
            </div>
            {(anulandoTarget.tipo === 'ENTRADA' ||
              anulandoTarget.tipo === 'AJUSTE_ENTRADA' ||
              anulandoTarget.tipo === 'TRASLADO') ? (
              <p className="rounded border border-amber-200 bg-amber-50 px-2.5 py-2 text-amber-800">
                Se revertirá al costo de la operación original validando que exista stock
                suficiente en la bodega destino.
              </p>
            ) : null}
          </div>
        ) : null}
      </ConfirmDialog>
    </div>
  );
}
