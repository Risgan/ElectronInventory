import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, RotateCcw, Save, Trash2 } from 'lucide-react';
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
  toUiDecimal,
  UiDecimal,
  validarCantidadInput
} from './operaciones.helpers';
import { ProductQuickSearch } from './ProductQuickSearch';

interface TrasladoLineItem {
  rowId: string;
  idProducto: number;
  sku: string;
  nombre: string;
  unidadAbreviatura: string;
  permiteDecimales: boolean;
  costoPromedio: string;
  cantidad: string;
}

export interface TrasladoFormProps {
  bodegas: BodegaDTO[];
  autoFocus?: boolean;
  onMovimientoRegistrado?: () => void;
}

export function TrasladoForm({
  bodegas,
  autoFocus = false,
  onMovimientoRegistrado,
}: TrasladoFormProps) {
  const { config, formatCurrency, formatQuantity } = useConfig();
  const toast = useToast();

  const defaultOrigenId = useMemo(() => {
    const principal = bodegas.find((b) => b.esPrincipal && b.activa);
    return String(principal?.id ?? bodegas[0]?.id ?? '');
  }, [bodegas]);

  const defaultDestinoId = useMemo(() => {
    const otra = bodegas.find((b) => String(b.id) !== defaultOrigenId && b.activa);
    return otra ? String(otra.id) : '';
  }, [bodegas, defaultOrigenId]);

  const [idBodegaOrigen, setIdBodegaOrigen] = useState(defaultOrigenId);
  const [idBodegaDestino, setIdBodegaDestino] = useState(defaultDestinoId);
  const [fechaLocal, setFechaLocal] = useState(() => toLocalDateTimeInputValue());
  const [observacion, setObservacion] = useState('');
  const [items, setItems] = useState<TrasladoLineItem[]>([]);
  const [stockMap, setStockMap] = useState<Record<number, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [touchedSubmit, setTouchedSubmit] = useState(false);

  useEffect(() => {
    if (!idBodegaOrigen && defaultOrigenId) {
      setIdBodegaOrigen(defaultOrigenId);
    }
    if (!idBodegaDestino && defaultDestinoId) {
      setIdBodegaDestino(defaultDestinoId);
    }
  }, [defaultOrigenId, defaultDestinoId, idBodegaOrigen, idBodegaDestino]);

  const bodegaOrigenNombre = useMemo(
    () => bodegas.find((b) => String(b.id) === idBodegaOrigen)?.nombre ?? 'Origen',
    [bodegas, idBodegaOrigen]
  );

  const idsProductosKey = useMemo(
    () => Array.from(new Set(items.map((i) => i.idProducto))).sort((a, b) => a - b).join(','),
    [items]
  );

  useEffect(() => {
    if (!idBodegaOrigen || !idsProductosKey) {
      return;
    }
    const ids = idsProductosKey.split(',').map(Number);
    let cancelled = false;
    void window.api.operaciones
      .consultarStockBodega({ idBodega: Number(idBodegaOrigen), idsProductos: ids })
      .then((res) => {
        if (!cancelled && res.ok) {
          setStockMap(res.data);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [idBodegaOrigen, idsProductosKey]);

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
        },
      ];
    });
  }, []);

  const updateCantidad = (rowId: string, value: string) => {
    setItems((prev) =>
      prev.map((line) => (line.rowId === rowId ? { ...line, cantidad: value } : line))
    );
  };

  const removeItem = (rowId: string) => {
    setItems((prev) => prev.filter((line) => line.rowId !== rowId));
  };

  const handleReset = () => {
    setIdBodegaOrigen(defaultOrigenId);
    setIdBodegaDestino(defaultDestinoId);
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

      if (!cantidadError && !config.permitirStockNegativo && solicitadoTotal.gt(disponible)) {
        cantidadError = `Stock insuficiente en ${bodegaOrigenNombre}: disponible ${formatQuantity(disponibleStr, line.permiteDecimales)}, solicitado ${formatQuantity(solicitadoTotal.toFixed(), line.permiteDecimales)}`;
      }

      const valorTotal = !cantidadError
        ? toUiDecimal(line.cantidad).times(toUiDecimal(line.costoPromedio))
        : new UiDecimal(0);

      return {
        rowId: line.rowId,
        disponibleStr,
        cantidadError,
        valorTotal,
      };
    });
  }, [
    items,
    stockMap,
    acumuladoPorProducto,
    config.decimalesCantidad,
    config.permitirStockNegativo,
    bodegaOrigenNombre,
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

  const mismaBodega =
    Boolean(idBodegaOrigen) && Boolean(idBodegaDestino) && idBodegaOrigen === idBodegaDestino;
  const hasLineErrors = lineValidations.some((v) => Boolean(v.cantidadError));
  const canSubmit =
    !submitting &&
    Boolean(idBodegaOrigen) &&
    Boolean(idBodegaDestino) &&
    !mismaBodega &&
    items.length > 0 &&
    !hasLineErrors;

  const handleSubmit = useCallback(async () => {
    setTouchedSubmit(true);
    setErrorBanner(null);

    if (
      !idBodegaOrigen ||
      !idBodegaDestino ||
      mismaBodega ||
      items.length === 0 ||
      hasLineErrors
    ) {
      return;
    }

    setSubmitting(true);
    try {
      const res = await window.api.operaciones.registrarTraslado({
        idBodegaOrigen: Number(idBodegaOrigen),
        idBodegaDestino: Number(idBodegaDestino),
        fecha: dateTimeLocalToIso(fechaLocal),
        observacion: observacion.trim() || null,
        items: items.map((line) => ({
          idProducto: line.idProducto,
          cantidad: line.cantidad.trim(),
        })),
      });

      if (!res.ok) {
        setErrorBanner(res.error.mensaje);
        return;
      }

      const { id, consecutivo } = res.data;
      toast.success(
        `Traslado ${consecutivo} registrado correctamente`,
        'Existencias movidas entre bodegas sin alterar el saldo global ni el CPP.',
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
      setErrorBanner('Ocurrió un error al registrar el traslado. Intenta nuevamente.');
    } finally {
      setSubmitting(false);
    }
  }, [
    idBodegaOrigen,
    idBodegaDestino,
    mismaBodega,
    fechaLocal,
    observacion,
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

      {bodegas.length < 2 ? (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Necesitas al menos 2 bodegas activas para registrar traslados entre bodegas. Crea una
          bodega adicional en el módulo de Maestros.
        </div>
      ) : null}

      {/* Bloque 1: Encabezado */}
      <Card>
        <CardBody className="p-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <Select
              label="Bodega Origen"
              required
              placeholder="Selecciona origen..."
              value={idBodegaOrigen}
              onChange={(e) => setIdBodegaOrigen(e.target.value)}
              options={bodegaOptions}
              error={touchedSubmit && !idBodegaOrigen ? 'Selecciona una bodega origen.' : undefined}
            />
            <Select
              label="Bodega Destino"
              required
              placeholder="Selecciona destino..."
              value={idBodegaDestino}
              onChange={(e) => setIdBodegaDestino(e.target.value)}
              options={bodegaOptions}
              error={
                mismaBodega
                  ? 'La bodega de destino debe ser diferente a la bodega de origen.'
                  : touchedSubmit && !idBodegaDestino
                    ? 'Selecciona una bodega destino.'
                    : undefined
              }
            />
            <Input
              label="Fecha y hora"
              type="datetime-local"
              required
              value={fechaLocal}
              onChange={(e) => setFechaLocal(e.target.value)}
            />
          </div>
          <div className="mt-3">
            <Input
              label="Observación"
              placeholder="Notas del traslado entre bodegas (opcional)..."
              value={observacion}
              onChange={(e) => setObservacion(e.target.value)}
            />
          </div>
        </CardBody>
      </Card>

      {/* Bloque 2: Búsqueda rápida + Tabla de detalle */}
      <Card>
        <CardBody className="space-y-3 p-4">
          <ProductQuickSearch
            idBodega={idBodegaOrigen ? Number(idBodegaOrigen) : undefined}
            onSelect={handleAddProduct}
            autoFocus={autoFocus}
            disabled={submitting || bodegas.length < 2}
          />

          {items.length === 0 ? (
            <EmptyState
              icon={<ArrowLeftRight className="h-6 w-6" />}
              title="Sin productos en el traslado"
              description="Busca o escanea los productos que deseas mover desde la bodega origen hacia la bodega destino."
              className="py-10"
            />
          ) : (
            <div className="overflow-x-auto rounded-md border border-slate-200">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                    <th className="px-3 py-2.5 text-left">SKU</th>
                    <th className="px-3 py-2.5 text-left">Producto</th>
                    <th className="w-36 px-3 py-2.5 text-right">Disponible en Origen</th>
                    <th className="w-40 px-3 py-2.5 text-right">Cantidad a Trasladar *</th>
                    <th className="w-36 px-3 py-2.5 text-right">Costo Unitario</th>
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
                            variant={dispNum.gt(0) ? 'success' : 'danger'}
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
                            onChange={(e) => updateCantidad(line.rowId, e.target.value)}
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
                        <td className="px-3 py-2 text-right text-slate-600 tabular-nums">
                          {formatCurrency(line.costoPromedio)}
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
              <span className="text-xs text-slate-500">Valor trasladado</span>
              <p className="text-base font-bold text-slate-900 tabular-nums">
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
              Guardar Traslado (Ctrl+Enter)
            </Button>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
