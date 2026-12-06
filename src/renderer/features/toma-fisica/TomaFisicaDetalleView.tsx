import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Decimal from 'decimal.js';
import {
  ArrowLeft,
  Barcode,
  CheckCircle2,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Save,
  Search,
  XCircle
} from 'lucide-react';
import type { EstadoTomaFisica } from '@shared/constants/enums';
import type { TomaFisicaDetalleDTO, TomaFisicaItemDTO } from '@shared/types/toma-fisica.types';
import {
  Button,
  Card,
  CardBody,
  ConfirmDialog,
  StatusBadge,
  type StatusBadgeVariant,
  TableSkeleton,
  useToast
} from '@renderer/components/ui';
import { useConfig } from '@renderer/context/ConfigContext';
import { formatDateTime } from '@renderer/lib/formatters';

const TomaDecimal = Decimal.clone({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP
});

function parseDecimalOrNull(raw: string | null | undefined): Decimal | null {
  if (raw === null || raw === undefined) return null;
  const trimmed = raw.trim();
  if (!trimmed || !/^\d+(\.\d+)?$/.test(trimmed)) return null;
  try {
    const d = new TomaDecimal(trimmed);
    return d.isFinite() && d.gte(0) ? d : null;
  } catch {
    return null;
  }
}

export const ESTADO_TOMA_LABEL: Record<EstadoTomaFisica, string> = {
  EN_PROGRESO: 'En progreso',
  CONCILIADA: 'Conciliada',
  CANCELADA: 'Cancelada',
};

export const ESTADO_TOMA_BADGE: Record<EstadoTomaFisica, StatusBadgeVariant> = {
  EN_PROGRESO: 'info',
  CONCILIADA: 'success',
  CANCELADA: 'neutral',
};

interface LocalRowDraft {
  stockFisico: string;
  aprobado: boolean;
  dirty: boolean;
  error: string | null;
}

export interface TomaFisicaDetalleViewProps {
  idTomaFisica: number;
  onVolver: () => void;
}

export function TomaFisicaDetalleView({
  idTomaFisica,
  onVolver,
}: TomaFisicaDetalleViewProps) {
  const { config, formatCurrency, formatQuantity } = useConfig();
  const toast = useToast();

  const [toma, setToma] = useState<TomaFisicaDetalleDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [drafts, setDrafts] = useState<Record<number, LocalRowDraft>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [savingRowId, setSavingRowId] = useState<number | null>(null);
  const [savingAll, setSavingAll] = useState(false);
  const [togglingTeorico, setTogglingTeorico] = useState(false);
  const [exportando, setExportando] = useState<'PDF' | 'XLSX' | null>(null);

  const [conciliarOpen, setConciliarOpen] = useState(false);
  const [conciliando, setConciliando] = useState(false);
  const [cancelarOpen, setCancelarOpen] = useState(false);
  const [cancelando, setCancelando] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const rowInputRefs = useRef<Map<number, HTMLInputElement>>(new Map());

  const syncDraftsFromToma = useCallback((data: TomaFisicaDetalleDTO) => {
    const next: Record<number, LocalRowDraft> = {};
    for (const item of data.items) {
      next[item.id] = {
        stockFisico: item.stockFisico ?? '',
        aprobado: item.aprobado,
        dirty: false,
        error: null,
      };
    }
    setDrafts(next);
  }, []);

  const cargarToma = useCallback(async () => {
    setLoading(true);
    setErrorBanner(null);
    try {
      const res = await window.api.tomaFisica.obtener({ id: idTomaFisica });
      if (!res.ok) {
        setErrorBanner(res.error.mensaje);
        setToma(null);
        return;
      }
      setToma(res.data);
      syncDraftsFromToma(res.data);
    } catch {
      setErrorBanner('No fue posible cargar la toma física.');
    } finally {
      setLoading(false);
    }
  }, [idTomaFisica, syncDraftsFromToma]);

  useEffect(() => {
    void cargarToma();
  }, [cargarToma]);

  // Atajo F2 para ir a barra de captura rápida
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'F2') {
        event.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const esEditable = toma?.estado === 'EN_PROGRESO';

  const validarStockFisico = useCallback(
    (raw: string, item: TomaFisicaItemDTO): string | null => {
      const trimmed = raw.trim();
      if (!trimmed) return null;
      if (!/^\d+(\.\d+)?$/.test(trimmed)) {
        return 'Valor inválido';
      }
      const d = new TomaDecimal(trimmed);
      if (d.lt(0)) {
        return 'Debe ser >= 0';
      }
      const decPlaces = d.decimalPlaces();
      if (!item.permiteDecimales && decPlaces > 0) {
        return `Sin decimales (${item.unidadAbreviatura})`;
      }
      if (item.permiteDecimales && decPlaces > config.decimalesCantidad) {
        return `Máx. ${config.decimalesCantidad} dec.`;
      }
      return null;
    },
    [config.decimalesCantidad]
  );

  const handleRowChange = (item: TomaFisicaItemDTO, rawValue: string) => {
    const err = validarStockFisico(rawValue, item);
    setDrafts((prev) => {
      const current = prev[item.id] ?? {
        stockFisico: '',
        aprobado: item.aprobado,
        dirty: false,
        error: null,
      };
      const hasValue = rawValue.trim() !== '';
      return {
        ...prev,
        [item.id]: {
          stockFisico: rawValue,
          aprobado: hasValue ? (current.stockFisico.trim() === '' ? true : current.aprobado) : false,
          dirty: true,
          error: err,
        },
      };
    });
  };

  const guardarFila = useCallback(
    async (item: TomaFisicaItemDTO, overrideAprobado?: boolean) => {
      if (!toma || toma.estado !== 'EN_PROGRESO') return;
      const draft = drafts[item.id];
      if (!draft) return;

      const err = validarStockFisico(draft.stockFisico, item);
      if (err) {
        setDrafts((prev) => ({
          ...prev,
          [item.id]: { ...draft, error: err },
        }));
        return;
      }

      const nextAprobado =
        overrideAprobado !== undefined ? overrideAprobado : draft.aprobado;

      if (!draft.dirty && overrideAprobado === undefined) {
        return;
      }

      setSavingRowId(item.id);
      try {
        const trimmed = draft.stockFisico.trim();
        const res = await window.api.tomaFisica.actualizarConteo({
          idTomaFisica: toma.id,
          items: [
            {
              idDetalle: item.id,
              stockFisico: trimmed === '' ? null : trimmed,
              aprobado: trimmed === '' ? false : nextAprobado,
            },
          ],
        });

        if (!res.ok) {
          toast.error('Error al guardar conteo', res.error.mensaje);
          return;
        }

        setToma(res.data);
        setDrafts((prev) => {
          const updated = res.data.items.find((i) => i.id === item.id);
          if (!updated) return prev;
          return {
            ...prev,
            [item.id]: {
              stockFisico: updated.stockFisico ?? '',
              aprobado: updated.aprobado,
              dirty: false,
              error: null,
            },
          };
        });
      } catch {
        toast.error('No se pudo guardar el conteo del producto.');
      } finally {
        setSavingRowId(null);
      }
    },
    [toma, drafts, validarStockFisico, toast]
  );

  const handleToggleAprobado = (item: TomaFisicaItemDTO, checked: boolean) => {
    setDrafts((prev) => {
      const current = prev[item.id];
      if (!current) return prev;
      return {
        ...prev,
        [item.id]: { ...current, aprobado: checked, dirty: true },
      };
    });
    void guardarFila(item, checked);
  };

  const guardarPendientes = useCallback(async (): Promise<boolean> => {
    if (!toma || toma.estado !== 'EN_PROGRESO') return true;
    const dirtyItems: Array<{ idDetalle: number; stockFisico: string | null; aprobado: boolean }> =
      [];

    for (const item of toma.items) {
      const draft = drafts[item.id];
      if (!draft || !draft.dirty) continue;
      const err = validarStockFisico(draft.stockFisico, item);
      if (err) {
        setErrorBanner(
          `Corrige el conteo inválido en ${item.productoSku} (${item.productoNombre}): ${err}`
        );
        return false;
      }
      const trimmed = draft.stockFisico.trim();
      dirtyItems.push({
        idDetalle: item.id,
        stockFisico: trimmed === '' ? null : trimmed,
        aprobado: trimmed === '' ? false : draft.aprobado,
      });
    }

    if (dirtyItems.length === 0) {
      return true;
    }

    setSavingAll(true);
    setErrorBanner(null);
    try {
      const res = await window.api.tomaFisica.actualizarConteo({
        idTomaFisica: toma.id,
        items: dirtyItems,
      });
      if (!res.ok) {
        setErrorBanner(res.error.mensaje);
        return false;
      }
      setToma(res.data);
      syncDraftsFromToma(res.data);
      return true;
    } catch {
      setErrorBanner('No fue posible guardar los conteos pendientes.');
      return false;
    } finally {
      setSavingAll(false);
    }
  }, [toma, drafts, validarStockFisico, syncDraftsFromToma]);

  const handleToggleOcultarTeorico = async () => {
    if (!toma || toma.estado !== 'EN_PROGRESO') return;
    setTogglingTeorico(true);
    try {
      const nuevoValor = !toma.ocultarStockTeorico;
      const res = await window.api.tomaFisica.actualizarOcultarTeorico({
        idTomaFisica: toma.id,
        ocultarStockTeorico: nuevoValor,
      });
      if (!res.ok) {
        toast.error('No se pudo actualizar la visibilidad', res.error.mensaje);
        return;
      }
      setToma((prev) =>
        prev ? { ...prev, ocultarStockTeorico: res.data.ocultarStockTeorico } : prev
      );
    } finally {
      setTogglingTeorico(false);
    }
  };

  const handleExportarPlanilla = async (formato: 'PDF' | 'XLSX') => {
    if (!toma) return;
    setExportando(formato);
    try {
      const res = await window.api.exportacion.planillaTomaFisica({
        idTomaFisica: toma.id,
        formato,
      });
      if (!res.ok) {
        toast.error(`Error al exportar planilla (${formato})`, res.error.mensaje);
        return;
      }
      if (!res.data.cancelado) {
        toast.success(`Planilla exportada en formato ${formato}`);
      }
    } catch {
      toast.error(`No fue posible exportar la planilla en ${formato}.`);
    } finally {
      setExportando(null);
    }
  };

  const handleAbrirConciliar = async () => {
    const saved = await guardarPendientes();
    if (!saved) return;
    setConciliarOpen(true);
  };

  const handleConfirmarConciliacion = async () => {
    if (!toma) return;
    setConciliando(true);
    setErrorBanner(null);
    try {
      const res = await window.api.tomaFisica.conciliar({
        idTomaFisica: toma.id,
      });
      if (!res.ok) {
        setErrorBanner(res.error.mensaje);
        toast.error('No se pudo conciliar la toma física', res.error.mensaje);
        setConciliarOpen(false);
        return;
      }

      const { consecutivoAjusteEntrada, consecutivoAjusteSalida } = res.data;
      const docs = [consecutivoAjusteEntrada, consecutivoAjusteSalida].filter(Boolean);
      toast.success(
        `Toma física ${toma.consecutivo} conciliada`,
        docs.length > 0
          ? `Ajustes generados: ${docs.join(' y ')}.`
          : 'Toma cerrada sin diferencias pendientes de ajuste.'
      );
      setConciliarOpen(false);
      await cargarToma();
    } catch {
      toast.error('Ocurrió un error al conciliar la toma física.');
    } finally {
      setConciliando(false);
    }
  };

  const handleConfirmarCancelacion = async () => {
    if (!toma) return;
    setCancelando(true);
    try {
      const res = await window.api.tomaFisica.cancelar({
        idTomaFisica: toma.id,
      });
      if (!res.ok) {
        toast.error('No se pudo cancelar la toma', res.error.mensaje);
        return;
      }
      toast.info(`Toma física ${toma.consecutivo} cancelada`);
      setCancelarOpen(false);
      await cargarToma();
    } catch {
      toast.error('Ocurrió un error al cancelar la toma física.');
    } finally {
      setCancelando(false);
    }
  };

  // Cálculo inmediato en vivo de diferencias por fila y totales
  const rowsComputed = useMemo(() => {
    if (!toma) return [];
    return toma.items.map((item) => {
      const draft = drafts[item.id];
      const rawFisico = draft ? draft.stockFisico : (item.stockFisico ?? '');
      const aprobado = draft ? draft.aprobado : item.aprobado;
      const fisicoDec = parseDecimalOrNull(rawFisico);

      let diferenciaDec: Decimal | null = null;
      let valorDiffDec: Decimal | null = null;
      if (fisicoDec !== null) {
        diferenciaDec = fisicoDec.minus(item.stockTeorico);
        valorDiffDec = diferenciaDec.times(item.costoUnitarioMomento);
      }

      return {
        item,
        rawFisico,
        aprobado,
        error: draft?.error ?? null,
        dirty: draft?.dirty ?? false,
        diferenciaDec,
        valorDiffDec,
      };
    });
  }, [toma, drafts]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rowsComputed;
    return rowsComputed.filter(
      ({ item }) =>
        item.productoSku.toLowerCase().includes(q) ||
        item.productoNombre.toLowerCase().includes(q) ||
        (item.productoCodigoBarras && item.productoCodigoBarras.toLowerCase().includes(q))
    );
  }, [rowsComputed, searchQuery]);

  const liveSummary = useMemo(() => {
    let contados = 0;
    let sobrantesCount = 0;
    let sobrantesValor = new TomaDecimal(0);
    let faltantesCount = 0;
    let faltantesValor = new TomaDecimal(0);
    let neto = new TomaDecimal(0);

    // Aprobados para conciliación
    let aprobSobrantesCount = 0;
    let aprobSobrantesValor = new TomaDecimal(0);
    let aprobFaltantesCount = 0;
    let aprobFaltantesValor = new TomaDecimal(0);
    let sinAjusteCount = 0;

    for (const row of rowsComputed) {
      if (row.diferenciaDec !== null && row.valorDiffDec !== null) {
        contados += 1;
        if (row.diferenciaDec.gt(0)) {
          sobrantesCount += 1;
          sobrantesValor = sobrantesValor.plus(row.valorDiffDec);
          neto = neto.plus(row.valorDiffDec);
          if (row.aprobado) {
            aprobSobrantesCount += 1;
            aprobSobrantesValor = aprobSobrantesValor.plus(row.valorDiffDec);
          } else {
            sinAjusteCount += 1;
          }
        } else if (row.diferenciaDec.lt(0)) {
          faltantesCount += 1;
          faltantesValor = faltantesValor.plus(row.valorDiffDec.abs());
          neto = neto.plus(row.valorDiffDec);
          if (row.aprobado) {
            aprobFaltantesCount += 1;
            aprobFaltantesValor = aprobFaltantesValor.plus(row.valorDiffDec.abs());
          } else {
            sinAjusteCount += 1;
          }
        } else {
          sinAjusteCount += 1;
        }
      } else {
        sinAjusteCount += 1;
      }
    }

    return {
      total: rowsComputed.length,
      contados,
      pendientes: rowsComputed.length - contados,
      sobrantesCount,
      sobrantesValor: sobrantesValor.toFixed(config.decimalesMoneda),
      faltantesCount,
      faltantesValor: faltantesValor.toFixed(config.decimalesMoneda),
      neto: neto.toFixed(config.decimalesMoneda),
      aprobSobrantesCount,
      aprobSobrantesValor: aprobSobrantesValor.toFixed(config.decimalesMoneda),
      aprobFaltantesCount,
      aprobFaltantesValor: aprobFaltantesValor.toFixed(config.decimalesMoneda),
      sinAjusteCount,
    };
  }, [rowsComputed, config.decimalesMoneda]);

  const handleSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && filteredRows.length > 0) {
      event.preventDefault();
      const q = searchQuery.trim().toLowerCase();
      const exact = filteredRows.find(
        ({ item }) =>
          item.productoSku.toLowerCase() === q ||
          (item.productoCodigoBarras && item.productoCodigoBarras.toLowerCase() === q)
      );
      const target = exact ?? filteredRows[0];
      const inputEl = rowInputRefs.current.get(target.item.id);
      if (inputEl) {
        inputEl.focus();
        inputEl.select();
      }
    }
  };

  const handleRowKeyDown = (
    event: React.KeyboardEvent<HTMLInputElement>,
    rowIdx: number,
    item: TomaFisicaItemDTO
  ) => {
    if (event.key === 'Enter' || event.key === 'ArrowDown') {
      event.preventDefault();
      void guardarFila(item);
      const nextRow = filteredRows[rowIdx + 1];
      if (nextRow) {
        const nextEl = rowInputRefs.current.get(nextRow.item.id);
        nextEl?.focus();
        nextEl?.select();
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      void guardarFila(item);
      const prevRow = filteredRows[rowIdx - 1];
      if (prevRow) {
        const prevEl = rowInputRefs.current.get(prevRow.item.id);
        prevEl?.focus();
        prevEl?.select();
      }
    }
  };

  const hayCambiosSinGuardar = useMemo(
    () => Object.values(drafts).some((d) => d.dirty),
    [drafts]
  );

  if (loading) {
    return (
      <div className="space-y-4">
        <Button
          variant="ghost"
          size="sm"
          leftIcon={<ArrowLeft className="h-4 w-4" />}
          onClick={onVolver}
        >
          Volver al listado
        </Button>
        <TableSkeleton rows={8} columns={7} />
      </div>
    );
  }

  if (!toma) {
    return (
      <div className="space-y-4">
        <Button
          variant="ghost"
          size="sm"
          leftIcon={<ArrowLeft className="h-4 w-4" />}
          onClick={onVolver}
        >
          Volver al listado
        </Button>
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {errorBanner ?? 'No se encontró la toma física solicitada.'}
        </div>
      </div>
    );
  }

  const ocultarTeorico = toma.ocultarStockTeorico;

  return (
    <div className="space-y-4">
      {/* Cabecera */}
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<ArrowLeft className="h-4 w-4" />}
            onClick={onVolver}
          >
            Listado
          </Button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-mono text-lg font-bold text-slate-900">{toma.consecutivo}</h1>
              <StatusBadge variant={ESTADO_TOMA_BADGE[toma.estado]}>
                {ESTADO_TOMA_LABEL[toma.estado]}
              </StatusBadge>
              {ocultarTeorico ? (
                <StatusBadge variant="warning" dot={false}>
                  Conteo ciego
                </StatusBadge>
              ) : null}
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Bodega: <strong className="text-slate-700">{toma.bodegaNombre}</strong> · Categoría:{' '}
              <strong className="text-slate-700">{toma.categoriaNombre ?? 'Todas'}</strong> ·
              Inicio: {formatDateTime(toma.fechaInicio)}
              {toma.fechaCierre ? ` · Cierre: ${formatDateTime(toma.fechaCierre)}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {esEditable ? (
            <Button
              variant="secondary"
              size="sm"
              loading={togglingTeorico}
              leftIcon={
                ocultarTeorico ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />
              }
              onClick={() => void handleToggleOcultarTeorico()}
            >
              {ocultarTeorico ? 'Mostrar Teórico' : 'Ocultar Teórico'}
            </Button>
          ) : null}

          <Button
            variant="secondary"
            size="sm"
            leftIcon={<FileText className="h-4 w-4" />}
            loading={exportando === 'PDF'}
            loadingText="Exportando..."
            onClick={() => void handleExportarPlanilla('PDF')}
          >
            Planilla PDF
          </Button>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<FileSpreadsheet className="h-4 w-4" />}
            loading={exportando === 'XLSX'}
            loadingText="Exportando..."
            onClick={() => void handleExportarPlanilla('XLSX')}
          >
            Excel
          </Button>

          {esEditable ? (
            <>
              {hayCambiosSinGuardar ? (
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Save className="h-4 w-4" />}
                  loading={savingAll}
                  loadingText="Guardando..."
                  onClick={() => void guardarPendientes()}
                >
                  Guardar avance
                </Button>
              ) : null}
              <Button
                variant="ghost"
                size="sm"
                className="text-red-600 hover:bg-red-50 hover:text-red-700"
                leftIcon={<XCircle className="h-4 w-4" />}
                onClick={() => setCancelarOpen(true)}
              >
                Cancelar Toma
              </Button>
              <Button
                variant="primary"
                size="sm"
                leftIcon={<CheckCircle2 className="h-4 w-4" />}
                onClick={() => void handleAbrirConciliar()}
                loading={savingAll}
              >
                Aplicar Ajustes
              </Button>
            </>
          ) : null}
        </div>
      </div>

      {errorBanner ? (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {errorBanner}
        </div>
      ) : null}

      {/* Banner de documentos generados en estado CONCILIADA */}
      {toma.estado === 'CONCILIADA' ? (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
          <strong>Toma física conciliada (solo lectura).</strong>{' '}
          {toma.idMovimientoAjusteEntrada || toma.idMovimientoAjusteSalida ? (
            <span>
              Documentos de ajuste generados automáticamente:{' '}
              {toma.idMovimientoAjusteEntrada ? (
                <span className="font-mono font-semibold">
                  Ajuste Entrada #{toma.idMovimientoAjusteEntrada}
                </span>
              ) : null}
              {toma.idMovimientoAjusteEntrada && toma.idMovimientoAjusteSalida ? ' y ' : ''}
              {toma.idMovimientoAjusteSalida ? (
                <span className="font-mono font-semibold">
                  Ajuste Salida #{toma.idMovimientoAjusteSalida}
                </span>
              ) : null}
              . Puedes consultarlos en Operaciones → Historial y Anulación.
            </span>
          ) : (
            <span>No hubo diferencias aprobadas que requirieran movimientos de ajuste.</span>
          )}
        </div>
      ) : null}

      {/* Resumen de avance y diferencias */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card className="p-3.5">
          <span className="text-xs text-slate-500">Avance de Conteo</span>
          <p className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
            {liveSummary.contados} / {liveSummary.total}
          </p>
          <p className="text-[11px] text-slate-500">
            {liveSummary.pendientes} pendientes de contar
          </p>
        </Card>

        {!ocultarTeorico ? (
          <>
            <Card className="border-emerald-200/80 p-3.5">
              <span className="text-xs text-emerald-700">Sobrantes (+)</span>
              <p className="mt-1 text-lg font-bold text-emerald-700 tabular-nums">
                + {formatCurrency(liveSummary.sobrantesValor)}
              </p>
              <p className="text-[11px] text-slate-500">
                {liveSummary.sobrantesCount} productos con sobrante
              </p>
            </Card>

            <Card className="border-red-200/80 p-3.5">
              <span className="text-xs text-red-700">Faltantes (-)</span>
              <p className="mt-1 text-lg font-bold text-red-700 tabular-nums">
                - {formatCurrency(liveSummary.faltantesValor)}
              </p>
              <p className="text-[11px] text-slate-500">
                {liveSummary.faltantesCount} productos con faltante
              </p>
            </Card>

            <Card className="p-3.5">
              <span className="text-xs text-slate-500">Diferencia Neta</span>
              <p
                className={[
                  'mt-1 text-lg font-bold tabular-nums',
                  Number(liveSummary.neto) > 0
                    ? 'text-emerald-700'
                    : Number(liveSummary.neto) < 0
                      ? 'text-red-700'
                      : 'text-slate-900',
                ].join(' ')}
              >
                {formatCurrency(liveSummary.neto)}
              </p>
              <p className="text-[11px] text-slate-500">Impacto valorizado estimado</p>
            </Card>
          </>
        ) : (
          <Card className="col-span-1 flex items-center px-4 py-3 text-xs text-amber-800 bg-amber-50/70 border-amber-200 md:col-span-3">
            Modo de conteo ciego activo: las existencias teóricas y diferencias están ocultas
            durante la captura. Activa "Mostrar Teórico" para revisar las variaciones antes de
            conciliar.
          </Card>
        )}
      </div>

      {/* Barra de escaneo / búsqueda rápida */}
      <Card>
        <CardBody className="space-y-3 p-4">
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder="Escanear código de barras o filtrar por SKU / nombre y presionar Enter para capturar conteo (F2)..."
              className="h-9 w-full rounded-md border border-slate-300 bg-white pl-9 pr-24 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
            />
            <span className="pointer-events-none absolute right-2.5 flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-medium text-slate-500">
              <Barcode className="h-3.5 w-3.5" />
              F2 · Enter
            </span>
          </div>

          {/* Tabla tipo hoja de cálculo */}
          <div className="overflow-x-auto rounded-md border border-slate-200">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <th className="px-3 py-2.5 text-left">SKU</th>
                  <th className="px-3 py-2.5 text-left">Producto</th>
                  <th className="px-3 py-2.5 text-left">Unidad</th>
                  {!ocultarTeorico ? (
                    <th className="w-32 px-3 py-2.5 text-right">Stock Teórico</th>
                  ) : null}
                  <th className="w-36 px-3 py-2.5 text-right">Stock Físico</th>
                  {!ocultarTeorico ? (
                    <>
                      <th className="w-32 px-3 py-2.5 text-right">Diferencia</th>
                      <th className="w-32 px-3 py-2.5 text-right">Costo Unit.</th>
                      <th className="w-36 px-3 py-2.5 text-right">Valor Diferencia</th>
                    </>
                  ) : null}
                  <th className="w-24 px-3 py-2.5 text-center">Aprobar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.map((row, idx) => {
                  const { item, rawFisico, aprobado, error, diferenciaDec, valorDiffDec } = row;
                  const isSobrante = diferenciaDec !== null && diferenciaDec.gt(0);
                  const isFaltante = diferenciaDec !== null && diferenciaDec.lt(0);

                  return (
                    <tr
                      key={item.id}
                      className={[
                        'transition-colors hover:bg-slate-50/80',
                        savingRowId === item.id ? 'bg-blue-50/30' : '',
                      ].join(' ')}
                    >
                      <td className="px-3 py-2 font-mono text-xs font-medium text-slate-700">
                        {item.productoSku}
                      </td>
                      <td className="px-3 py-2">
                        <div className="font-medium text-slate-900">{item.productoNombre}</div>
                        <div className="text-[11px] text-slate-500">{item.categoriaNombre}</div>
                      </td>
                      <td className="px-3 py-2 text-xs text-slate-600">
                        {item.unidadAbreviatura}
                      </td>

                      {!ocultarTeorico ? (
                        <td className="px-3 py-2 text-right font-medium text-slate-700 tabular-nums">
                          {formatQuantity(item.stockTeorico, item.permiteDecimales)}
                        </td>
                      ) : null}

                      <td className="px-3 py-2 align-top">
                        {esEditable ? (
                          <>
                            <input
                              ref={(el) => {
                                if (el) {
                                  rowInputRefs.current.set(item.id, el);
                                } else {
                                  rowInputRefs.current.delete(item.id);
                                }
                              }}
                              type="text"
                              inputMode="decimal"
                              value={rawFisico}
                              placeholder="—"
                              onChange={(e) => handleRowChange(item, e.target.value)}
                              onBlur={() => void guardarFila(item)}
                              onKeyDown={(e) => handleRowKeyDown(e, idx, item)}
                              className={[
                                'h-8 w-full rounded border px-2 text-right text-sm tabular-nums outline-none',
                                error
                                  ? 'border-red-500 bg-red-50/40 focus:ring-2 focus:ring-red-500/20'
                                  : 'border-slate-300 bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20',
                              ].join(' ')}
                            />
                            {error ? (
                              <p className="mt-0.5 text-right text-[11px] text-red-600">{error}</p>
                            ) : null}
                          </>
                        ) : (
                          <div className="text-right font-medium text-slate-900 tabular-nums">
                            {item.stockFisico !== null
                              ? formatQuantity(item.stockFisico, item.permiteDecimales)
                              : '—'}
                          </div>
                        )}
                      </td>

                      {!ocultarTeorico ? (
                        <>
                          <td className="px-3 py-2 text-right">
                            {diferenciaDec === null ? (
                              <span className="text-xs text-slate-400">—</span>
                            ) : isSobrante ? (
                              <StatusBadge variant="success" dot={false} className="tabular-nums">
                                +{formatQuantity(diferenciaDec.toFixed(), item.permiteDecimales)}
                              </StatusBadge>
                            ) : isFaltante ? (
                              <StatusBadge variant="danger" dot={false} className="tabular-nums">
                                {formatQuantity(diferenciaDec.toFixed(), item.permiteDecimales)}
                              </StatusBadge>
                            ) : (
                              <StatusBadge variant="neutral" dot={false} className="tabular-nums">
                                0
                              </StatusBadge>
                            )}
                          </td>

                          <td className="px-3 py-2 text-right text-xs text-slate-600 tabular-nums">
                            {formatCurrency(item.costoUnitarioMomento)}
                          </td>

                          <td
                            className={[
                              'px-3 py-2 text-right font-semibold tabular-nums',
                              isSobrante
                                ? 'text-emerald-700'
                                : isFaltante
                                  ? 'text-red-700'
                                  : 'text-slate-600',
                            ].join(' ')}
                          >
                            {valorDiffDec !== null
                              ? `${isSobrante ? '+' : ''}${formatCurrency(valorDiffDec.toFixed(config.decimalesMoneda))}`
                              : '—'}
                          </td>
                        </>
                      ) : null}

                      <td className="px-3 py-2 text-center">
                        <input
                          type="checkbox"
                          checked={aprobado}
                          disabled={!esEditable || rawFisico.trim() === ''}
                          onChange={(e) => handleToggleAprobado(item, e.target.checked)}
                          aria-label={`Aprobar ${item.productoNombre}`}
                          className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500/30 disabled:opacity-40"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardBody>
      </Card>

      {/* ConfirmDialog: Aplicar Ajustes (Conciliar) */}
      <ConfirmDialog
        open={conciliarOpen}
        onClose={() => setConciliarOpen(false)}
        onConfirm={() => void handleConfirmarConciliacion()}
        title={`Conciliar Toma Física ${toma.consecutivo}`}
        description="La toma pasará a estado CONCILIADA (solo lectura) y se generarán automáticamente los documentos de ajuste de inventario (TOMA_FISICA) para los ítems aprobados con diferencia."
        variant="primary"
        confirmLabel="Aplicar Ajustes y Cerrar"
        cancelLabel="Revisar Conteo"
        loading={conciliando}
        loadingText="Conciliando..."
      >
        <div className="space-y-2 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-slate-600">Ítems aprobados con sobrante (+):</span>
            <span className="font-semibold text-emerald-700 tabular-nums">
              {liveSummary.aprobSobrantesCount} prod. · +
              {formatCurrency(liveSummary.aprobSobrantesValor)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-600">Ítems aprobados con faltante (-):</span>
            <span className="font-semibold text-red-700 tabular-nums">
              {liveSummary.aprobFaltantesCount} prod. · -
              {formatCurrency(liveSummary.aprobFaltantesValor)}
            </span>
          </div>
          <div className="flex items-center justify-between border-t border-slate-200 pt-2">
            <span className="text-slate-500">Sin diferencia, sin contar o no aprobados:</span>
            <span className="font-medium text-slate-700 tabular-nums">
              {liveSummary.sinAjusteCount} prod.
            </span>
          </div>
        </div>
      </ConfirmDialog>

      {/* ConfirmDialog: Cancelar Toma */}
      <ConfirmDialog
        open={cancelarOpen}
        onClose={() => setCancelarOpen(false)}
        onConfirm={() => void handleConfirmarCancelacion()}
        title={`Cancelar Toma Física ${toma.consecutivo}`}
        description="La toma pasará a estado CANCELADA sin generar ningún movimiento ni ajuste de inventario."
        variant="warning"
        confirmLabel="Confirmar Cancelación"
        cancelLabel="Volver"
        loading={cancelando}
        loadingText="Cancelando..."
      />
    </div>
  );
}
