import { useCallback, useEffect, useMemo, useState } from 'react';
import { PackagePlus, RotateCcw, Save, Trash2 } from 'lucide-react';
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
  useToast
} from '@renderer/components/ui';
import { useConfig } from '@renderer/context/ConfigContext';
import { toLocalDateTimeInputValue } from '@renderer/lib/formatters';
import {
  dateTimeLocalToIso,
  toUiDecimal,
  UiDecimal,
  validarCantidadInput,
  validarMontoNoNegativoInput
} from './operaciones.helpers';
import { ProductQuickSearch } from './ProductQuickSearch';

interface EntradaLineItem {
  rowId: string;
  idProducto: number;
  sku: string;
  nombre: string;
  unidadAbreviatura: string;
  permiteDecimales: boolean;
  cantidad: string;
  costoUnitario: string;
}

export interface EntradaFormProps {
  bodegas: BodegaDTO[];
  proveedores: TerceroDTO[];
  autoFocus?: boolean;
  onMovimientoRegistrado?: () => void;
}

export function EntradaForm({
  bodegas,
  proveedores,
  autoFocus = false,
  onMovimientoRegistrado,
}: EntradaFormProps) {
  const { config, formatCurrency, formatQuantity } = useConfig();
  const toast = useToast();

  const defaultBodegaId = useMemo(() => {
    const principal = bodegas.find((b) => b.esPrincipal && b.activa);
    return String(principal?.id ?? bodegas[0]?.id ?? '');
  }, [bodegas]);

  const [idTercero, setIdTercero] = useState('');
  const [idBodegaDestino, setIdBodegaDestino] = useState(defaultBodegaId);
  const [fechaLocal, setFechaLocal] = useState(() => toLocalDateTimeInputValue());
  const [numeroReferencia, setNumeroReferencia] = useState('');
  const [observacion, setObservacion] = useState('');
  const [items, setItems] = useState<EntradaLineItem[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [touchedSubmit, setTouchedSubmit] = useState(false);

  useEffect(() => {
    if (!idBodegaDestino && defaultBodegaId) {
      setIdBodegaDestino(defaultBodegaId);
    }
  }, [defaultBodegaId, idBodegaDestino]);

  const handleAddProduct = useCallback((prod: ProductoBusquedaRapidaDTO) => {
    setErrorBanner(null);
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
    setIdTercero('');
    setIdBodegaDestino(defaultBodegaId);
    setFechaLocal(toLocalDateTimeInputValue());
    setNumeroReferencia('');
    setObservacion('');
    setItems([]);
    setErrorBanner(null);
    setTouchedSubmit(false);
  };

  const lineValidations = useMemo(() => {
    return items.map((line) => {
      const cantidadError = validarCantidadInput(
        line.cantidad,
        line.permiteDecimales,
        line.unidadAbreviatura,
        config.decimalesCantidad
      );
      const costoError = validarMontoNoNegativoInput(line.costoUnitario, 'costo unitario');
      const valorTotal =
        !cantidadError && !costoError
          ? toUiDecimal(line.cantidad).times(toUiDecimal(line.costoUnitario))
          : new UiDecimal(0);
      return { rowId: line.rowId, cantidadError, costoError, valorTotal };
    });
  }, [items, config.decimalesCantidad]);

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

  const hasLineErrors = lineValidations.some((v) => v.cantidadError || v.costoError);
  const canSubmit =
    !submitting &&
    Boolean(idTercero) &&
    Boolean(idBodegaDestino) &&
    items.length > 0 &&
    !hasLineErrors;

  const handleSubmit = useCallback(async () => {
    setTouchedSubmit(true);
    setErrorBanner(null);

    if (!idTercero || !idBodegaDestino || items.length === 0 || hasLineErrors) {
      return;
    }

    setSubmitting(true);
    try {
      const res = await window.api.operaciones.registrarEntrada({
        idTercero: Number(idTercero),
        idBodegaDestino: Number(idBodegaDestino),
        fecha: dateTimeLocalToIso(fechaLocal),
        numeroReferencia: numeroReferencia.trim() || null,
        observacion: observacion.trim() || null,
        items: items.map((line) => ({
          idProducto: line.idProducto,
          cantidad: line.cantidad.trim(),
          costoUnitario: line.costoUnitario.trim(),
        })),
      });

      if (!res.ok) {
        setErrorBanner(res.error.mensaje);
        return;
      }

      const { id, consecutivo } = res.data;
      toast.success(
        `Entrada ${consecutivo} registrada correctamente`,
        'Stock actualizado y Costo Promedio Ponderado recalculado.',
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
      setErrorBanner('Ocurrió un error al registrar la entrada. Intenta nuevamente.');
    } finally {
      setSubmitting(false);
    }
  }, [
    idTercero,
    idBodegaDestino,
    fechaLocal,
    numeroReferencia,
    observacion,
    items,
    hasLineErrors,
    toast,
    onMovimientoRegistrado,
  ]);

  // Atajo Ctrl+Enter para guardar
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

  const proveedorOptions = useMemo(
    () =>
      proveedores.map((p) => ({
        value: String(p.id),
        label: `${p.nombre} (${p.documento})`,
      })),
    [proveedores]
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

      {/* Bloque 1: Encabezado del documento */}
      <Card>
        <CardBody className="p-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
            <Select
              label="Proveedor"
              required
              placeholder="Selecciona un proveedor..."
              value={idTercero}
              onChange={(e) => setIdTercero(e.target.value)}
              options={proveedorOptions}
              error={touchedSubmit && !idTercero ? 'Selecciona un proveedor.' : undefined}
            />
            <Select
              label="Bodega Destino"
              required
              placeholder="Selecciona una bodega..."
              value={idBodegaDestino}
              onChange={(e) => setIdBodegaDestino(e.target.value)}
              options={bodegaOptions}
              error={touchedSubmit && !idBodegaDestino ? 'Selecciona una bodega destino.' : undefined}
            />
            <Input
              label="Fecha y hora"
              type="datetime-local"
              required
              value={fechaLocal}
              onChange={(e) => setFechaLocal(e.target.value)}
            />
            <Input
              label="N.º Factura / Remisión"
              placeholder="Ej. FAC-1045 (opcional)"
              value={numeroReferencia}
              onChange={(e) => setNumeroReferencia(e.target.value)}
            />
          </div>
          <div className="mt-3">
            <Input
              label="Observación"
              placeholder="Notas adicionales de la recepción (opcional)..."
              value={observacion}
              onChange={(e) => setObservacion(e.target.value)}
            />
          </div>
        </CardBody>
      </Card>

      {/* Bloque 2: Búsqueda rápida + Tabla de detalle editable */}
      <Card>
        <CardBody className="space-y-3 p-4">
          <ProductQuickSearch
            idBodega={idBodegaDestino ? Number(idBodegaDestino) : undefined}
            onSelect={handleAddProduct}
            autoFocus={autoFocus}
            disabled={submitting}
          />

          {items.length === 0 ? (
            <EmptyState
              icon={<PackagePlus className="h-6 w-6" />}
              title="Sin productos en la entrada"
              description="Escanea un código de barras o busca un producto por SKU o nombre y presiona Enter para agregarlo."
              className="py-10"
            />
          ) : (
            <div className="overflow-x-auto rounded-md border border-slate-200">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                    <th className="px-3 py-2.5 text-left">SKU</th>
                    <th className="px-3 py-2.5 text-left">Producto</th>
                    <th className="px-3 py-2.5 text-left">Unidad</th>
                    <th className="w-36 px-3 py-2.5 text-right">Cantidad *</th>
                    <th className="w-40 px-3 py-2.5 text-right">Costo Unitario *</th>
                    <th className="w-40 px-3 py-2.5 text-right">Valor Total</th>
                    <th className="w-16 px-3 py-2.5 text-center">Quitar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((line, idx) => {
                    const val = lineValidations[idx];
                    return (
                      <tr key={line.rowId} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2 font-mono text-xs font-medium text-slate-700">
                          {line.sku}
                        </td>
                        <td className="px-3 py-2 font-medium text-slate-900">{line.nombre}</td>
                        <td className="px-3 py-2 text-xs text-slate-600">
                          {line.unidadAbreviatura}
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
                            <p className="mt-0.5 text-right text-[11px] text-red-600">
                              {val.cantidadError}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-3 py-2 align-top">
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

          <p className="text-xs text-slate-500">
            Al guardar se actualizará el stock en la bodega destino y se recalculará el Costo
            Promedio Ponderado.
          </p>
        </CardBody>
      </Card>

      {/* Bloque 3: Barra inferior fija de totales y guardado */}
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
              <span className="text-xs text-slate-500">Valor total entrada</span>
              <p className="text-base font-bold text-emerald-700 tabular-nums">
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
              Guardar Entrada (Ctrl+Enter)
            </Button>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
