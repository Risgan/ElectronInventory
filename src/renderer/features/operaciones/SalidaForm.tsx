import { useCallback, useEffect, useMemo, useState } from 'react';
import { PackageMinus, RotateCcw, Save, Trash2 } from 'lucide-react';
import type { SubtipoSalida } from '@shared/constants/enums';
import type {
  BodegaDTO,
  ProductoBusquedaRapidaDTO,
  TerceroDTO
} from '@shared/types/maestros.types';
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
  SUBTIPO_SALIDA_OPTIONS,
  toUiDecimal,
  UiDecimal,
  validarCantidadInput,
  validarMontoNoNegativoInput
} from './operaciones.helpers';
import { ProductQuickSearch } from './ProductQuickSearch';

interface SalidaLineItem {
  rowId: string;
  idProducto: number;
  sku: string;
  nombre: string;
  unidadAbreviatura: string;
  permiteDecimales: boolean;
  costoPromedio: string;
  cantidad: string;
  precioUnitario: string;
}

export interface SalidaFormProps {
  bodegas: BodegaDTO[];
  clientes: TerceroDTO[];
  autoFocus?: boolean;
  onMovimientoRegistrado?: () => void;
}

export function SalidaForm({
  bodegas,
  clientes,
  autoFocus = false,
  onMovimientoRegistrado,
}: SalidaFormProps) {
  const { config, formatCurrency, formatQuantity } = useConfig();
  const toast = useToast();

  const defaultBodegaId = useMemo(() => {
    const principal = bodegas.find((b) => b.esPrincipal && b.activa);
    return String(principal?.id ?? bodegas[0]?.id ?? '');
  }, [bodegas]);

  const [subtipo, setSubtipo] = useState<SubtipoSalida>('VENTA');
  const [idTercero, setIdTercero] = useState('');
  const [idBodegaOrigen, setIdBodegaOrigen] = useState(defaultBodegaId);
  const [fechaLocal, setFechaLocal] = useState(() => toLocalDateTimeInputValue());
  const [numeroReferencia, setNumeroReferencia] = useState('');
  const [observacion, setObservacion] = useState('');
  const [items, setItems] = useState<SalidaLineItem[]>([]);
  const [stockMap, setStockMap] = useState<Record<number, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [touchedSubmit, setTouchedSubmit] = useState(false);

  useEffect(() => {
    if (!idBodegaOrigen && defaultBodegaId) {
      setIdBodegaOrigen(defaultBodegaId);
    }
  }, [defaultBodegaId, idBodegaOrigen]);

  const bodegaOrigenNombre = useMemo(
    () => bodegas.find((b) => String(b.id) === idBodegaOrigen)?.nombre ?? 'Bodega',
    [bodegas, idBodegaOrigen]
  );

  // Actualizar stock disponible en tiempo real al cambiar bodega origen o lista de productos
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
          precioUnitario: prod.precioVenta || '0',
        },
      ];
    });
  }, []);

  const updateItem = (rowId: string, field: 'cantidad' | 'precioUnitario', value: string) => {
    setItems((prev) =>
      prev.map((line) => (line.rowId === rowId ? { ...line, [field]: value } : line))
    );
  };

  const removeItem = (rowId: string) => {
    setItems((prev) => prev.filter((line) => line.rowId !== rowId));
  };

  const handleReset = () => {
    setSubtipo('VENTA');
    setIdTercero('');
    setIdBodegaOrigen(defaultBodegaId);
    setFechaLocal(toLocalDateTimeInputValue());
    setNumeroReferencia('');
    setObservacion('');
    setItems([]);
    setStockMap({});
    setErrorBanner(null);
    setTouchedSubmit(false);
  };

  // Validación acumulada de stock disponible por producto en bodega origen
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

      const precioError =
        line.precioUnitario.trim() !== ''
          ? validarMontoNoNegativoInput(line.precioUnitario, 'precio unitario')
          : null;

      const subtotalVenta =
        !cantidadError && !precioError
          ? toUiDecimal(line.cantidad).times(
              line.precioUnitario.trim() !== ''
                ? toUiDecimal(line.precioUnitario)
                : toUiDecimal(line.costoPromedio)
            )
          : new UiDecimal(0);

      const costoLinea = !cantidadError
        ? toUiDecimal(line.cantidad).times(toUiDecimal(line.costoPromedio))
        : new UiDecimal(0);

      return {
        rowId: line.rowId,
        disponibleStr,
        cantidadError,
        precioError,
        subtotalVenta,
        costoLinea,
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
    let valorCosto = new UiDecimal(0);
    let valorVenta = new UiDecimal(0);
    for (let i = 0; i < items.length; i += 1) {
      const val = lineValidations[i];
      if (!val.cantidadError) {
        unidades = unidades.plus(toUiDecimal(items[i].cantidad));
      }
      valorCosto = valorCosto.plus(val.costoLinea);
      valorVenta = valorVenta.plus(val.subtotalVenta);
    }
    return {
      totalItems: items.length,
      totalUnidades: unidades.toFixed(),
      valorCosto: valorCosto.toFixed(config.decimalesMoneda),
      valorVenta: valorVenta.toFixed(config.decimalesMoneda),
    };
  }, [items, lineValidations, config.decimalesMoneda]);

  const clienteRequerido = subtipo === 'VENTA';
  const hasLineErrors = lineValidations.some((v) => v.cantidadError || v.precioError);
  const canSubmit =
    !submitting &&
    Boolean(idBodegaOrigen) &&
    (!clienteRequerido || Boolean(idTercero)) &&
    items.length > 0 &&
    !hasLineErrors;

  const handleSubmit = useCallback(async () => {
    setTouchedSubmit(true);
    setErrorBanner(null);

    if (
      !idBodegaOrigen ||
      (clienteRequerido && !idTercero) ||
      items.length === 0 ||
      hasLineErrors
    ) {
      return;
    }

    setSubmitting(true);
    try {
      const res = await window.api.operaciones.registrarSalida({
        subtipo,
        idTercero: idTercero ? Number(idTercero) : null,
        idBodegaOrigen: Number(idBodegaOrigen),
        fecha: dateTimeLocalToIso(fechaLocal),
        numeroReferencia: numeroReferencia.trim() || null,
        observacion: observacion.trim() || null,
        items: items.map((line) => ({
          idProducto: line.idProducto,
          cantidad: line.cantidad.trim(),
          precioUnitario: line.precioUnitario.trim() !== '' ? line.precioUnitario.trim() : null,
        })),
      });

      if (!res.ok) {
        setErrorBanner(res.error.mensaje);
        return;
      }

      const { id, consecutivo } = res.data;
      toast.success(
        `Salida ${consecutivo} registrada correctamente`,
        'Existencias descontadas de la bodega origen.',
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
      setErrorBanner('Ocurrió un error al registrar la salida. Intenta nuevamente.');
    } finally {
      setSubmitting(false);
    }
  }, [
    subtipo,
    idTercero,
    clienteRequerido,
    idBodegaOrigen,
    fechaLocal,
    numeroReferencia,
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

  const clienteOptions = useMemo(
    () =>
      clientes.map((c) => ({
        value: String(c.id),
        label: `${c.nombre} (${c.documento})`,
      })),
    [clientes]
  );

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
        <CardBody className="p-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
            <Select
              label="Tipo de Salida"
              required
              value={subtipo}
              onChange={(e) => setSubtipo(e.target.value as SubtipoSalida)}
              options={SUBTIPO_SALIDA_OPTIONS}
            />
            <Select
              label={clienteRequerido ? 'Cliente / Destinatario' : 'Cliente / Destinatario (opcional)'}
              required={clienteRequerido}
              placeholder="Selecciona un cliente..."
              value={idTercero}
              onChange={(e) => setIdTercero(e.target.value)}
              options={clienteOptions}
              error={
                touchedSubmit && clienteRequerido && !idTercero
                  ? 'El cliente es obligatorio para salidas de tipo Venta.'
                  : undefined
              }
            />
            <Select
              label="Bodega Origen"
              required
              placeholder="Selecciona una bodega..."
              value={idBodegaOrigen}
              onChange={(e) => setIdBodegaOrigen(e.target.value)}
              options={bodegaOptions}
              error={touchedSubmit && !idBodegaOrigen ? 'Selecciona una bodega origen.' : undefined}
            />
            <Input
              label="Fecha y hora"
              type="datetime-local"
              required
              value={fechaLocal}
              onChange={(e) => setFechaLocal(e.target.value)}
            />
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
            <Input
              label="N.º Referencia"
              placeholder="Ej. REM-2001 (opcional)"
              value={numeroReferencia}
              onChange={(e) => setNumeroReferencia(e.target.value)}
            />
            <Input
              label="Observación"
              containerClassName="md:col-span-2"
              placeholder="Notas adicionales del despacho (opcional)..."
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
            disabled={submitting}
          />

          {items.length === 0 ? (
            <EmptyState
              icon={<PackageMinus className="h-6 w-6" />}
              title="Sin productos en la salida"
              description="Escanea un código de barras o busca un producto y presiona Enter para agregarlo."
              className="py-10"
            />
          ) : (
            <div className="overflow-x-auto rounded-md border border-slate-200">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                    <th className="px-3 py-2.5 text-left">SKU</th>
                    <th className="px-3 py-2.5 text-left">Producto</th>
                    <th className="w-32 px-3 py-2.5 text-right">Disponible</th>
                    <th className="w-36 px-3 py-2.5 text-right">Cantidad *</th>
                    <th className="w-36 px-3 py-2.5 text-right">Costo Prom. (ref.)</th>
                    <th className="w-36 px-3 py-2.5 text-right">Precio Unitario</th>
                    <th className="w-36 px-3 py-2.5 text-right">Subtotal</th>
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
                        <td className="px-3 py-2 text-right text-slate-600 tabular-nums">
                          {formatCurrency(line.costoPromedio)}
                        </td>
                        <td className="px-3 py-2 align-top">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={line.precioUnitario}
                            onChange={(e) =>
                              updateItem(line.rowId, 'precioUnitario', e.target.value)
                            }
                            className={[
                              'h-8 w-full rounded border px-2 text-right text-sm tabular-nums outline-none',
                              val.precioError
                                ? 'border-red-500 bg-red-50/40 focus:ring-2 focus:ring-red-500/20'
                                : 'border-slate-300 bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20',
                            ].join(' ')}
                          />
                          {val.precioError ? (
                            <p className="mt-0.5 text-right text-[11px] text-red-600">
                              {val.precioError}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-3 py-2 text-right font-medium text-slate-900 tabular-nums">
                          {formatCurrency(val.subtotalVenta.toFixed(config.decimalesMoneda))}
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
              <span className="text-xs text-slate-500">Costo contable (CPP)</span>
              <p className="font-semibold text-slate-700 tabular-nums">
                {formatCurrency(totals.valorCosto)}
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-500">Total precio venta</span>
              <p className="text-base font-bold text-blue-700 tabular-nums">
                {formatCurrency(totals.valorVenta)}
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
              Guardar Salida (Ctrl+Enter)
            </Button>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
