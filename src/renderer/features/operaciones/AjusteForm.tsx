import { useCallback, useEffect, useMemo, useState } from 'react';
import { RotateCcw, Save, SlidersHorizontal, Trash2 } from 'lucide-react';
import type { SubtipoAjusteManual } from '@shared/constants/enums';
import type { BodegaDTO, ProductoBusquedaRapidaDTO } from '@shared/types/maestros.types';
import {
  Button,
  Card,
  CardBody,
  EmptyState,
  Input,
  Select,
  StatusBadge,
  useToast
} from '@renderer/components/ui';
import { useConfig } from '@renderer/context/ConfigContext';
import { toLocalDateTimeInputValue } from '@renderer/lib/formatters';
import {
  dateTimeLocalToIso,
  SUBTIPO_AJUSTE_OPTIONS,
  toUiDecimal,
  UiDecimal,
  validarCantidadInput,
  validarMontoNoNegativoInput
} from './operaciones.helpers';
import { ProductQuickSearch } from './ProductQuickSearch';

interface AjusteLineItem {
  rowId: string;
  idProducto: number;
  sku: string;
  nombre: string;
  unidadAbreviatura: string;
  permiteDecimales: boolean;
  costoPromedio: string;
  cantidad: string;
  costoUnitario: string;
}

export interface AjusteFormProps {
  bodegas: BodegaDTO[];
  autoFocus?: boolean;
  onMovimientoRegistrado?: () => void;
}

export function AjusteForm({
  bodegas,
  autoFocus = false,
  onMovimientoRegistrado,
}: AjusteFormProps) {
  const { config, formatCurrency, formatQuantity } = useConfig();
  const toast = useToast();

  const defaultBodegaId = useMemo(() => {
    const principal = bodegas.find((b) => b.esPrincipal && b.activa);
    return String(principal?.id ?? bodegas[0]?.id ?? '');
  }, [bodegas]);

  const [tipo, setTipo] = useState<'AJUSTE_ENTRADA' | 'AJUSTE_SALIDA'>('AJUSTE_SALIDA');
  const [subtipo, setSubtipo] = useState<SubtipoAjusteManual>('MERMA');
  const [idBodega, setIdBodega] = useState(defaultBodegaId);
  const [fechaLocal, setFechaLocal] = useState(() => toLocalDateTimeInputValue());
  const [observacion, setObservacion] = useState('');
  const [items, setItems] = useState<AjusteLineItem[]>([]);
  const [stockMap, setStockMap] = useState<Record<number, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [touchedSubmit, setTouchedSubmit] = useState(false);

  useEffect(() => {
    if (!idBodega && defaultBodegaId) {
      setIdBodega(defaultBodegaId);
    }
  }, [defaultBodegaId, idBodega]);

  const bodegaNombre = useMemo(
    () => bodegas.find((b) => String(b.id) === idBodega)?.nombre ?? 'Bodega',
    [bodegas, idBodega]
  );

  const idsProductosKey = useMemo(
    () => Array.from(new Set(items.map((i) => i.idProducto))).sort((a, b) => a - b).join(','),
    [items]
  );

  useEffect(() => {
    if (!idBodega || !idsProductosKey) {
      return;
    }
    const ids = idsProductosKey.split(',').map(Number);
    let cancelled = false;
    void window.api.operaciones
      .consultarStockBodega({ idBodega: Number(idBodega), idsProductos: ids })
      .then((res) => {
        if (!cancelled && res.ok) {
          setStockMap(res.data);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [idBodega, idsProductosKey]);

  const handleAddProduct = useCallback((prod: ProductoBusquedaRapidaDTO) => {
    setErrorBanner(null);
    setStockMap((prev) => ({ ...prev, [prod.id]: prod.stockDisponible }));
    setItems((prev) => {
      const existingIdx = prev.findIndex((i) => i.idProducto === prod.id);
      if (existingIdx >= 0) {
        return prev.map((line, idx) =>
          idx === existingIdx
            ? { ...line, cantidad: toUiDecimal(line.cantidad).plus(1).toFixed() }
            : line
        );
      }
      return [
        ...prev,
        {
          rowId: `${prod.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          idProducto: prod.id,
          sku: prod.sku,
          nombre: prod.nombre,
          unidadAbreviatura: prod.unidadAbreviatura,
          permiteDecimales: prod.permiteDecimales,
          costoPromedio: prod.costoPromedio || '0',
          cantidad: '1',
          costoUnitario: prod.costoPromedio || '0',
        },
      ];
    });
  }, []);

  const updateItem = (rowId: string, field: 'cantidad' | 'costoUnitario', value: string) => {
    setItems((prev) =>
      prev.map((line) => (line.rowId === rowId ? { ...line, [field]: value } : line))
    );
  };

  const removeItem = (rowId: string) => {
    setItems((prev) => prev.filter((line) => line.rowId !== rowId));
  };

  const handleReset = () => {
    setTipo('AJUSTE_SALIDA');
    setSubtipo('MERMA');
    setIdBodega(defaultBodegaId);
    setFechaLocal(toLocalDateTimeInputValue());
    setObservacion('');
    setItems([]);
    setStockMap({});
    setErrorBanner(null);
    setTouchedSubmit(false);
  };

  const acumuladoPorProducto = useMemo(() => {
    const map = new Map<number, ReturnType<typeof toUiDecimal>>();
    for (const line of items) {
      const q = toUiDecimal(line.cantidad);
      const prev = map.get(line.idProducto) ?? new UiDecimal(0);
      map.set(line.idProducto, prev.plus(q));
    }
    return map;
  }, [items]);

  const lineValidations = useMemo(() => {
    return items.map((line) => {
      let cantidadError = validarCantidadInput(
        line.cantidad,
        line.permiteDecimales,
        line.unidadAbreviatura,
        config.decimalesCantidad
      );

      const disponibleStr = stockMap[line.idProducto] ?? '0';
      const disponible = toUiDecimal(disponibleStr);
      const solicitadoTotal = acumuladoPorProducto.get(line.idProducto) ?? new UiDecimal(0);

      if (
        tipo === 'AJUSTE_SALIDA' &&
        !cantidadError &&
        !config.permitirStockNegativo &&
        solicitadoTotal.gt(disponible)
      ) {
        cantidadError = `Stock insuficiente en ${bodegaNombre}: disponible ${formatQuantity(disponibleStr, line.permiteDecimales)}, solicitado ${formatQuantity(solicitadoTotal.toFixed(), line.permiteDecimales)}`;
      }

      const costoUsado =
        tipo === 'AJUSTE_ENTRADA' ? line.costoUnitario : line.costoPromedio;
      const costoError =
        tipo === 'AJUSTE_ENTRADA' && line.costoUnitario.trim() !== ''
          ? validarMontoNoNegativoInput(line.costoUnitario, 'costo unitario')
          : null;

      const valorTotal =
        !cantidadError && !costoError
          ? toUiDecimal(line.cantidad).times(toUiDecimal(costoUsado))
          : new UiDecimal(0);

      return {
        rowId: line.rowId,
        disponibleStr,
        cantidadError,
        costoError,
        valorTotal,
      };
    });
  }, [
    items,
    stockMap,
    acumuladoPorProducto,
    tipo,
    config.decimalesCantidad,
    config.permitirStockNegativo,
    bodegaNombre,
    formatQuantity,
  ]);

  const totals = useMemo(() => {
    let unidades = new UiDecimal(0);
    let valor = new UiDecimal(0);
    for (let i = 0; i < items.length; i += 1) {
      const val = lineValidations[i];
      if (!val.cantidadError) {
        unidades = unidades.plus(toUiDecimal(items[i].cantidad));
      }
      valor = valor.plus(val.valorTotal);
    }
    return {
      totalItems: items.length,
      totalUnidades: unidades.toFixed(),
      valorTotal: valor.toFixed(config.decimalesMoneda),
    };
  }, [items, lineValidations, config.decimalesMoneda]);

  const observacionValida = observacion.trim().length > 0;
  const hasLineErrors = lineValidations.some((v) => v.cantidadError || v.costoError);
  const canSubmit =
    !submitting &&
    Boolean(idBodega) &&
    observacionValida &&
    items.length > 0 &&
    !hasLineErrors;

  const handleSubmit = useCallback(async () => {
    setTouchedSubmit(true);
    setErrorBanner(null);

    if (!idBodega || !observacionValida || items.length === 0 || hasLineErrors) {
      return;
    }

    setSubmitting(true);
    try {
      const res = await window.api.operaciones.registrarAjuste({
        tipo,
        subtipo,
        idBodega: Number(idBodega),
        fecha: dateTimeLocalToIso(fechaLocal),
        observacion: observacion.trim(),
        items: items.map((line) => ({
          idProducto: line.idProducto,
          cantidad: line.cantidad.trim(),
          costoUnitario:
            tipo === 'AJUSTE_ENTRADA' && line.costoUnitario.trim() !== ''
              ? line.costoUnitario.trim()
              : null,
        })),
      });

      if (!res.ok) {
        setErrorBanner(res.error.mensaje);
        return;
      }

      const { id, consecutivo } = res.data;
      toast.success(
        `Ajuste ${consecutivo} registrado correctamente`,
        tipo === 'AJUSTE_ENTRADA'
          ? 'Se sumaron existencias en la bodega seleccionada.'
          : 'Se descontaron existencias en la bodega seleccionada.',
        {
          label: 'Exportar PDF',
          onClick: () => {
            void window.api.exportacion
              .comprobanteMovimiento({ idMovimiento: id, formato: 'PDF' })
              .then((expRes) => {
                if (!expRes.ok) {
                  toast.error('No se pudo exportar el comprobante', expRes.error.mensaje);
                } else if (!expRes.data.cancelado) {
                  toast.info('Comprobante PDF exportado correctamente');
                }
              });
          },
        }
      );

      handleReset();
      onMovimientoRegistrado?.();
    } catch {
      setErrorBanner('Ocurrió un error al registrar el ajuste. Intenta nuevamente.');
    } finally {
      setSubmitting(false);
    }
  }, [
    tipo,
    subtipo,
    idBodega,
    fechaLocal,
    observacion,
    observacionValida,
    items,
    hasLineErrors,
    toast,
    onMovimientoRegistrado,
  ]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault();
        if (canSubmit) {
          void handleSubmit();
        } else {
          setTouchedSubmit(true);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canSubmit, handleSubmit]);

  const bodegaOptions = useMemo(
    () =>
      bodegas.map((b) => ({
        value: String(b.id),
        label: b.esPrincipal ? `${b.nombre} (Principal)` : b.nombre,
      })),
    [bodegas]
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

      {/* Bloque 1: Encabezado */}
      <Card>
        <CardBody className="space-y-3 p-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
            <div className="flex flex-col">
              <span className="mb-1 text-xs font-medium text-slate-700">
                Tipo de Ajuste <span className="text-red-600">*</span>
              </span>
              <div className="grid h-9 grid-cols-2 rounded-md border border-slate-300 bg-slate-100 p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setTipo('AJUSTE_ENTRADA');
                    if (subtipo === 'MERMA') {
                      setSubtipo('SOBRANTE');
                    }
                  }}
                  className={[
                    'rounded text-xs font-semibold transition-colors',
                    tipo === 'AJUSTE_ENTRADA'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900',
                  ].join(' ')}
                >
                  Entrada (+)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTipo('AJUSTE_SALIDA');
                    if (subtipo === 'SOBRANTE') {
                      setSubtipo('MERMA');
                    }
                  }}
                  className={[
                    'rounded text-xs font-semibold transition-colors',
                    tipo === 'AJUSTE_SALIDA'
                      ? 'bg-amber-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900',
                  ].join(' ')}
                >
                  Salida (-)
                </button>
              </div>
            </div>

            <Select
              label="Motivo / Subtipo"
              required
              value={subtipo}
              onChange={(e) => setSubtipo(e.target.value as SubtipoAjusteManual)}
              options={SUBTIPO_AJUSTE_OPTIONS}
            />

            <Select
              label="Bodega"
              required
              placeholder="Selecciona una bodega..."
              value={idBodega}
              onChange={(e) => setIdBodega(e.target.value)}
              options={bodegaOptions}
              error={touchedSubmit && !idBodega ? 'Selecciona una bodega.' : undefined}
            />

            <Input
              label="Fecha y hora"
              type="datetime-local"
              required
              value={fechaLocal}
              onChange={(e) => setFechaLocal(e.target.value)}
            />
          </div>

          <Input
            label="Observación / Justificación"
            required
            placeholder="Describe el motivo obligatorio del ajuste (ej. Rotura en estantería, sobrante verificado)..."
            value={observacion}
            onChange={(e) => setObservacion(e.target.value)}
            error={
              touchedSubmit && !observacionValida
                ? 'Debes ingresar un motivo u observación para registrar este ajuste.'
                : undefined
            }
          />
        </CardBody>
      </Card>

      {/* Bloque 2: Búsqueda rápida + Tabla de detalle */}
      <Card>
        <CardBody className="space-y-3 p-4">
          <ProductQuickSearch
            idBodega={idBodega ? Number(idBodega) : undefined}
            onSelect={handleAddProduct}
            autoFocus={autoFocus}
            disabled={submitting}
          />

          {items.length === 0 ? (
            <EmptyState
              icon={<SlidersHorizontal className="h-6 w-6" />}
              title="Sin productos en el ajuste"
              description="Busca o escanea los productos a ajustar y especifica las cantidades."
              className="py-10"
            />
          ) : (
            <div className="overflow-x-auto rounded-md border border-slate-200">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                    <th className="px-3 py-2.5 text-left">SKU</th>
                    <th className="px-3 py-2.5 text-left">Producto</th>
                    <th className="w-36 px-3 py-2.5 text-right">Stock Actual</th>
                    <th className="w-36 px-3 py-2.5 text-right">Cantidad *</th>
                    <th className="w-40 px-3 py-2.5 text-right">
                      {tipo === 'AJUSTE_ENTRADA' ? 'Costo Unitario' : 'Costo Prom. (ref.)'}
                    </th>
                    <th className="w-36 px-3 py-2.5 text-right">Valor Total</th>
                    <th className="w-16 px-3 py-2.5 text-center">Quitar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((line, idx) => {
                    const val = lineValidations[idx];
                    const dispNum = toUiDecimal(val.disponibleStr);
                    return (
                      <tr key={line.rowId} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2 font-mono text-xs font-medium text-slate-700">
                          {line.sku}
                        </td>
                        <td className="px-3 py-2">
                          <div className="font-medium text-slate-900">{line.nombre}</div>
                          <div className="text-[11px] text-slate-500">{line.unidadAbreviatura}</div>
                        </td>
                        <td className="px-3 py-2 text-right">
                          <StatusBadge
                            variant={dispNum.gt(0) ? 'neutral' : 'danger'}
                            dot={false}
                            className="tabular-nums"
                          >
                            {formatQuantity(val.disponibleStr, line.permiteDecimales)}{' '}
                            {line.unidadAbreviatura}
                          </StatusBadge>
                        </td>
                        <td className="px-3 py-2 align-top">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={line.cantidad}
                            onChange={(e) => updateItem(line.rowId, 'cantidad', e.target.value)}
                            className={[
                              'h-8 w-full rounded border px-2 text-right text-sm tabular-nums outline-none',
                              val.cantidadError
                                ? 'border-red-500 bg-red-50/40 focus:ring-2 focus:ring-red-500/20'
                                : 'border-slate-300 bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20',
                            ].join(' ')}
                          />
                          {val.cantidadError ? (
                            <p className="mt-0.5 text-right text-[11px] leading-tight text-red-600">
                              {val.cantidadError}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-3 py-2 align-top text-right">
                          {tipo === 'AJUSTE_ENTRADA' ? (
                            <>
                              <input
                                type="text"
                                inputMode="decimal"
                                value={line.costoUnitario}
                                onChange={(e) =>
                                  updateItem(line.rowId, 'costoUnitario', e.target.value)
                                }
                                className={[
                                  'h-8 w-full rounded border px-2 text-right text-sm tabular-nums outline-none',
                                  val.costoError
                                    ? 'border-red-500 bg-red-50/40 focus:ring-2 focus:ring-red-500/20'
                                    : 'border-slate-300 bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20',
                                ].join(' ')}
                              />
                              {val.costoError ? (
                                <p className="mt-0.5 text-right text-[11px] text-red-600">
                                  {val.costoError}
                                </p>
                              ) : null}
                            </>
                          ) : (
                            <span className="text-slate-600 tabular-nums">
                              {formatCurrency(line.costoPromedio)}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right font-medium text-slate-900 tabular-nums">
                          {formatCurrency(val.valorTotal.toFixed(config.decimalesMoneda))}
                        </td>
                        <td className="px-3 py-2 text-center">
                          <button
                            type="button"
                            onClick={() => removeItem(line.rowId)}
                            aria-label={`Quitar ${line.nombre}`}
                            className="rounded p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      {/* Bloque 3: Totales y guardado */}
      <Card className="sticky bottom-0 z-10 border-slate-300 bg-slate-50/95 backdrop-blur">
        <CardBody className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-6 text-sm">
            <div>
              <span className="text-xs text-slate-500">Ítems</span>
              <p className="font-semibold text-slate-900 tabular-nums">{totals.totalItems}</p>
            </div>
            <div>
              <span className="text-xs text-slate-500">Total unidades</span>
              <p className="font-semibold text-slate-900 tabular-nums">
                {formatQuantity(totals.totalUnidades, true)}
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-500">Valor total ajuste</span>
              <p
                className={[
                  'text-base font-bold tabular-nums',
                  tipo === 'AJUSTE_ENTRADA' ? 'text-emerald-700' : 'text-amber-700',
                ].join(' ')}
              >
                {formatCurrency(totals.valorTotal)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Button
              variant="secondary"
              leftIcon={<RotateCcw className="h-4 w-4" />}
              onClick={handleReset}
              disabled={submitting}
            >
              Limpiar
            </Button>
            <Button
              variant="primary"
              leftIcon={<Save className="h-4 w-4" />}
              onClick={() => void handleSubmit()}
              disabled={!canSubmit}
              loading={submitting}
              loadingText="Guardando..."
            >
              Guardar Ajuste (Ctrl+Enter)
            </Button>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
