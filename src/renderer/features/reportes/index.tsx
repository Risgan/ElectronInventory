import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FileBarChart2,
  FileSpreadsheet,
  FileText,
  History,
  PackageCheck,
  RefreshCw,
  ShoppingCart,
  Table2
} from 'lucide-react';
import type { AgrupacionHistorico, FormatoExportacion } from '@shared/constants/enums';
import type { BodegaDTO, CategoriaDTO } from '@shared/types/maestros.types';
import type {
  ReporteHistoricoMovimientosDTO,
  ReporteInventarioValorizadoDTO,
  ReporteReabastecimientoDTO
} from '@shared/types/reportes.types';
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  Input,
  Select,
  StatusBadge,
  TableSkeleton,
  useToast
} from '../../components/ui';
import { useConfig } from '../../context/ConfigContext';
import { formatInteger, toLocalDateInputValue } from '../../lib/formatters';

type ReporteTab = 'valorizado' | 'reabastecimiento' | 'historico';

function getPrimerDiaMesActual(): string {
  const now = new Date();
  return toLocalDateInputValue(new Date(now.getFullYear(), now.getMonth(), 1));
}

function getHoy(): string {
  return toLocalDateInputValue(new Date());
}

function getBasename(filePath: string | undefined): string {
  if (!filePath) return '';
  const parts = filePath.split(/[\\/]/);
  return parts[parts.length - 1] ?? filePath;
}

export function ReportesPage() {
  const { formatCurrency, formatQuantity } = useConfig();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState<ReporteTab>('valorizado');

  // Catálogos para filtros
  const [bodegas, setBodegas] = useState<BodegaDTO[]>([]);
  const [categorias, setCategorias] = useState<CategoriaDTO[]>([]);

  // Filtros compartidos para Valorizado / Reabastecimiento
  const [idBodegaVal, setIdBodegaVal] = useState<string>('');
  const [idCategoriaVal, setIdCategoriaVal] = useState<string>('');

  const [idBodegaReab, setIdBodegaReab] = useState<string>('');
  const [idCategoriaReab, setIdCategoriaReab] = useState<string>('');

  // Filtros Histórico de Movimientos
  const [fechaDesde, setFechaDesde] = useState<string>(getPrimerDiaMesActual);
  const [fechaHasta, setFechaHasta] = useState<string>(getHoy);
  const [agruparPor, setAgruparPor] = useState<AgrupacionHistorico>('FECHA');

  // Datos de reportes
  const [valorizado, setValorizado] = useState<ReporteInventarioValorizadoDTO | null>(null);
  const [reabastecimiento, setReabastecimiento] = useState<ReporteReabastecimientoDTO | null>(null);
  const [historico, setHistorico] = useState<ReporteHistoricoMovimientosDTO | null>(null);

  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [exportandoFormato, setExportandoFormato] = useState<FormatoExportacion | null>(null);

  // Cargar bodegas y categorías activas para selectores
  useEffect(() => {
    let active = true;
    const cargarCatalogos = async () => {
      try {
        const [bodRes, catRes] = await Promise.all([
          window.api.maestros.bodegas.listar({ soloActivas: true }),
          window.api.maestros.categorias.listar({ soloActivas: true })
        ]);
        if (!active) return;
        if (bodRes.ok) setBodegas(bodRes.data);
        if (catRes.ok) setCategorias(catRes.data);
      } catch {
        // Los selectores permanecerán con la opción "Todas"
      }
    };
    void cargarCatalogos();
    return () => {
      active = false;
    };
  }, []);

  const bodegaOptions = useMemo(
    () => [
      { value: '', label: 'Todas las bodegas (Consolidado)' },
      ...bodegas.map((b) => ({ value: String(b.id), label: b.nombre }))
    ],
    [bodegas]
  );

  const categoriaOptions = useMemo(
    () => [
      { value: '', label: 'Todas las categorías' },
      ...categorias.map((c) => ({
        value: String(c.id),
        label: c.nombrePadre ? `${c.nombrePadre} / ${c.nombre}` : c.nombre
      }))
    ],
    [categorias]
  );

  const agrupacionOptions = useMemo(
    () => [
      { value: 'FECHA', label: 'Por Fechas' },
      { value: 'CATEGORIA', label: 'Por Categorías' },
      { value: 'PROVEEDOR', label: 'Por Proveedores / Terceros' }
    ],
    []
  );

  // Consultas de cada pestaña
  const cargarValorizado = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await window.api.reportes.inventarioValorizado({
        idBodega: idBodegaVal ? Number(idBodegaVal) : null,
        idCategoria: idCategoriaVal ? Number(idCategoriaVal) : null
      });
      if (res.ok) {
        setValorizado(res.data);
      } else {
        setError(res.error.mensaje);
      }
    } catch {
      setError('No fue posible generar el reporte de inventario valorizado.');
    } finally {
      setLoading(false);
    }
  }, [idBodegaVal, idCategoriaVal]);

  const cargarReabastecimiento = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await window.api.reportes.reabastecimiento({
        idBodega: idBodegaReab ? Number(idBodegaReab) : null,
        idCategoria: idCategoriaReab ? Number(idCategoriaReab) : null
      });
      if (res.ok) {
        setReabastecimiento(res.data);
      } else {
        setError(res.error.mensaje);
      }
    } catch {
      setError('No fue posible generar el reporte de reabastecimiento.');
    } finally {
      setLoading(false);
    }
  }, [idBodegaReab, idCategoriaReab]);

  const cargarHistorico = useCallback(async () => {
    if (!fechaDesde || !fechaHasta) {
      setError('Selecciona el rango de fechas (Desde y Hasta) para consultar el histórico.');
      return;
    }
    if (fechaDesde > fechaHasta) {
      setError('La fecha inicial no puede ser mayor que la fecha final.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await window.api.reportes.historicoMovimientos({
        fechaDesde,
        fechaHasta,
        agruparPor
      });
      if (res.ok) {
        setHistorico(res.data);
      } else {
        setError(res.error.mensaje);
      }
    } catch {
      setError('No fue posible generar el histórico de movimientos.');
    } finally {
      setLoading(false);
    }
  }, [fechaDesde, fechaHasta, agruparPor]);

  useEffect(() => {
    if (activeTab === 'valorizado') {
      void cargarValorizado();
    } else if (activeTab === 'reabastecimiento') {
      void cargarReabastecimiento();
    } else {
      void cargarHistorico();
    }
  }, [activeTab, cargarValorizado, cargarReabastecimiento, cargarHistorico]);

  const handleExportar = useCallback(
    async (formato: FormatoExportacion) => {
      if (activeTab === 'historico' && fechaDesde > fechaHasta) {
        toast({
          variant: 'error',
          title: 'Rango de fechas inválido',
          description: 'La fecha inicial no puede ser mayor que la fecha final.'
        });
        return;
      }

      setExportandoFormato(formato);
      try {
        const res =
          activeTab === 'valorizado'
            ? await window.api.exportacion.inventarioValorizado({
                filtro: {
                  idBodega: idBodegaVal ? Number(idBodegaVal) : null,
                  idCategoria: idCategoriaVal ? Number(idCategoriaVal) : null
                },
                formato
              })
            : activeTab === 'reabastecimiento'
              ? await window.api.exportacion.reabastecimiento({
                  filtro: {
                    idBodega: idBodegaReab ? Number(idBodegaReab) : null,
                    idCategoria: idCategoriaReab ? Number(idCategoriaReab) : null
                  },
                  formato
                })
              : await window.api.exportacion.historicoMovimientos({
                  filtro: { fechaDesde, fechaHasta, agruparPor },
                  formato
                });

        if (!res.ok) {
          toast({
            variant: 'error',
            title: 'Error al exportar',
            description: res.error.mensaje
          });
          return;
        }

        if (res.data.cancelado) {
          return;
        }

        toast({
          variant: 'success',
          title: `Exportación ${formato} generada`,
          description: `Archivo guardado: ${getBasename(res.data.rutaArchivo)}`
        });
      } catch {
        toast({
          variant: 'error',
          title: 'Error al exportar',
          description: 'Ocurrió un problema inesperado al generar el archivo.'
        });
      } finally {
        setExportandoFormato(null);
      }
    },
    [
      activeTab,
      idBodegaVal,
      idCategoriaVal,
      idBodegaReab,
      idCategoriaReab,
      fechaDesde,
      fechaHasta,
      agruparPor,
      toast
    ]
  );

  const etiquetaColumnaGrupo =
    agruparPor === 'FECHA'
      ? 'Fecha'
      : agruparPor === 'CATEGORIA'
        ? 'Categoría'
        : 'Proveedor / Tercero';

  return (
    <div className="space-y-5">
      {/* Navegación por pestañas del Módulo 6 */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div role="tablist" aria-label="Tipos de reporte" className="flex flex-wrap gap-2">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'valorizado'}
            onClick={() => setActiveTab('valorizado')}
            className={[
              'inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-sm font-medium transition-colors',
              activeTab === 'valorizado'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
            ].join(' ')}
          >
            <FileBarChart2 className="h-4 w-4" />
            Inventario Valorizado
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'reabastecimiento'}
            onClick={() => setActiveTab('reabastecimiento')}
            className={[
              'inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-sm font-medium transition-colors',
              activeTab === 'reabastecimiento'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
            ].join(' ')}
          >
            <ShoppingCart className="h-4 w-4" />
            Reabastecimiento
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'historico'}
            onClick={() => setActiveTab('historico')}
            className={[
              'inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-sm font-medium transition-colors',
              activeTab === 'historico'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
            ].join(' ')}
          >
            <History className="h-4 w-4" />
            Histórico de Movimientos
          </button>
        </div>

        {/* Botones unificados de exportación */}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="primary"
            size="sm"
            loading={exportandoFormato === 'PDF'}
            loadingText="Exportando..."
            disabled={exportandoFormato !== null}
            leftIcon={<FileText className="h-3.5 w-3.5" />}
            onClick={() => void handleExportar('PDF')}
          >
            Exportar PDF
          </Button>
          <Button
            variant="secondary"
            size="sm"
            loading={exportandoFormato === 'XLSX'}
            loadingText="Exportando..."
            disabled={exportandoFormato !== null}
            leftIcon={<FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />}
            onClick={() => void handleExportar('XLSX')}
          >
            Excel (.xlsx)
          </Button>
          <Button
            variant="secondary"
            size="sm"
            loading={exportandoFormato === 'CSV'}
            loadingText="Exportando..."
            disabled={exportandoFormato !== null}
            leftIcon={<Table2 className="h-3.5 w-3.5 text-slate-600" />}
            onClick={() => void handleExportar('CSV')}
          >
            CSV
          </Button>
        </div>
      </div>

      {/* Banner de error inline */}
      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      ) : null}

      {/* ==================================================================== */}
      {/* PESTAÑA 1: INVENTARIO VALORIZADO ACTUAL                              */}
      {/* ==================================================================== */}
      {activeTab === 'valorizado' ? (
        <Card>
          <CardHeader
            title="Inventario Valorizado Actual"
            subtitle={
              valorizado
                ? `${valorizado.bodegaNombre} · ${valorizado.categoriaNombre} · ${formatInteger(valorizado.totales.totalProductos)} referencias`
                : 'Valorización de existencias a costo promedio y utilidad proyectada'
            }
            action={
              <Button
                variant="ghost"
                size="sm"
                loading={loading}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={() => void cargarValorizado()}
              >
                Actualizar
              </Button>
            }
          />
          <CardBody className="space-y-4">
            {/* Barra de filtros */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-4 items-end">
              <Select
                label="Bodega"
                value={idBodegaVal}
                onChange={(e) => setIdBodegaVal(e.target.value)}
                options={bodegaOptions}
              />
              <Select
                label="Categoría"
                value={idCategoriaVal}
                onChange={(e) => setIdCategoriaVal(e.target.value)}
                options={categoriaOptions}
              />
              {(idBodegaVal || idCategoriaVal) ? (
                <div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setIdBodegaVal('');
                      setIdCategoriaVal('');
                    }}
                  >
                    Limpiar filtros
                  </Button>
                </div>
              ) : null}
            </div>

            {loading ? (
              <TableSkeleton rows={7} columns={9} />
            ) : !valorizado || valorizado.filas.length === 0 ? (
              <EmptyState
                title="No se encontraron productos para valorizar"
                description="No hay productos activos que coincidan con los filtros seleccionados."
                action={
                  idBodegaVal || idCategoriaVal ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setIdBodegaVal('');
                        setIdCategoriaVal('');
                      }}
                    >
                      Limpiar filtros
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full border-collapse text-sm">
                  <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                        SKU
                      </th>
                      <th className="px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Producto
                      </th>
                      <th className="px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Categoría
                      </th>
                      <th className="px-3 py-2.5 text-center text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Und.
                      </th>
                      <th className="px-3 py-2.5 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Stock Actual
                      </th>
                      <th className="px-3 py-2.5 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Costo Prom.
                      </th>
                      <th className="px-3 py-2.5 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Costo Total
                      </th>
                      <th className="px-3 py-2.5 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Precio Venta
                      </th>
                      <th className="px-3 py-2.5 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Utilidad Proy.
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {valorizado.filas.map((fila) => {
                      const utilNum = Number(fila.utilidadProyectada);
                      return (
                        <tr key={fila.idProducto} className="hover:bg-slate-50/80">
                          <td className="px-3 py-2.5 font-mono text-xs text-slate-700 whitespace-nowrap">
                            {fila.sku}
                          </td>
                          <td className="px-3 py-2.5 font-medium text-slate-900">
                            {fila.nombre}
                          </td>
                          <td className="px-3 py-2.5 text-slate-600">{fila.categoriaNombre}</td>
                          <td className="px-3 py-2.5 text-center text-xs text-slate-500">
                            {fila.unidadAbreviatura}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-slate-800 whitespace-nowrap">
                            {formatQuantity(fila.stockActual, true)}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-slate-700 whitespace-nowrap">
                            {formatCurrency(fila.costoPromedio)}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums font-medium text-slate-900 whitespace-nowrap">
                            {formatCurrency(fila.costoTotal)}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-slate-700 whitespace-nowrap">
                            {formatCurrency(fila.precioVenta)}
                          </td>
                          <td
                            className={[
                              'px-3 py-2.5 text-right tabular-nums font-medium whitespace-nowrap',
                              utilNum > 0
                                ? 'text-emerald-700'
                                : utilNum < 0
                                  ? 'text-red-700'
                                  : 'text-slate-600'
                            ].join(' ')}
                          >
                            {formatCurrency(fila.utilidadProyectada)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="bg-slate-100/80 font-semibold border-t-2 border-slate-300">
                    <tr>
                      <td colSpan={4} className="px-3 py-2.5 text-left text-slate-900">
                        TOTALES CONSOLIDADOS ({formatInteger(valorizado.totales.totalProductos)}{' '}
                        productos)
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-slate-900 whitespace-nowrap">
                        {formatQuantity(valorizado.totales.totalUnidades, true)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-slate-400">—</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-slate-900 whitespace-nowrap">
                        {formatCurrency(valorizado.totales.totalCosto)}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-slate-900 whitespace-nowrap">
                        {formatCurrency(valorizado.totales.totalValorVenta)}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-emerald-700 whitespace-nowrap">
                        {formatCurrency(valorizado.totales.totalUtilidadProyectada)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </CardBody>
        </Card>
      ) : null}

      {/* ==================================================================== */}
      {/* PESTAÑA 2: REPORTE DE REABASTECIMIENTO                               */}
      {/* ==================================================================== */}
      {activeTab === 'reabastecimiento' ? (
        <Card>
          <CardHeader
            title="Reporte de Reabastecimiento"
            subtitle={
              reabastecimiento
                ? `${reabastecimiento.bodegaNombre} · ${reabastecimiento.categoriaNombre} · Productos con stock inferior al mínimo`
                : 'Productos por debajo del stock mínimo y cantidad sugerida a pedir'
            }
            action={
              <Button
                variant="ghost"
                size="sm"
                loading={loading}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={() => void cargarReabastecimiento()}
              >
                Actualizar
              </Button>
            }
          />
          <CardBody className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-4 items-end">
              <Select
                label="Bodega"
                value={idBodegaReab}
                onChange={(e) => setIdBodegaReab(e.target.value)}
                options={bodegaOptions}
              />
              <Select
                label="Categoría"
                value={idCategoriaReab}
                onChange={(e) => setIdCategoriaReab(e.target.value)}
                options={categoriaOptions}
              />
              {(idBodegaReab || idCategoriaReab) ? (
                <div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setIdBodegaReab('');
                      setIdCategoriaReab('');
                    }}
                  >
                    Limpiar filtros
                  </Button>
                </div>
              ) : null}
            </div>

            {loading ? (
              <TableSkeleton rows={6} columns={8} />
            ) : !reabastecimiento || reabastecimiento.filas.length === 0 ? (
              <EmptyState
                icon={<PackageCheck className="h-6 w-6 text-emerald-500" />}
                title="No hay productos pendientes por reabastecer"
                description="Todos los productos activos del filtro actual superan o igualan su stock mínimo."
              />
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full border-collapse text-sm">
                  <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                        SKU
                      </th>
                      <th className="px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Producto
                      </th>
                      <th className="px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Categoría
                      </th>
                      <th className="px-3 py-2.5 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Stock Actual
                      </th>
                      <th className="px-3 py-2.5 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Stock Mín.
                      </th>
                      <th className="px-3 py-2.5 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Stock Máx.
                      </th>
                      <th className="px-3 py-2.5 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Cant. Sugerida
                      </th>
                      <th className="px-3 py-2.5 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Costo Estimado
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {reabastecimiento.filas.map((fila) => {
                      const stockNum = Number(fila.stockActual);
                      return (
                        <tr key={fila.idProducto} className="hover:bg-slate-50/80">
                          <td className="px-3 py-2.5 font-mono text-xs text-slate-700 whitespace-nowrap">
                            {fila.sku}
                          </td>
                          <td className="px-3 py-2.5 font-medium text-slate-900">
                            {fila.nombre}
                          </td>
                          <td className="px-3 py-2.5 text-slate-600">{fila.categoriaNombre}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums whitespace-nowrap">
                            <StatusBadge variant={stockNum <= 0 ? 'danger' : 'warning'}>
                              {formatQuantity(fila.stockActual, true)} {fila.unidadAbreviatura}
                            </StatusBadge>
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-slate-700 whitespace-nowrap">
                            {formatQuantity(fila.stockMin, true)}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-slate-700 whitespace-nowrap">
                            {formatQuantity(fila.stockMax, true)}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums font-bold text-blue-700 whitespace-nowrap">
                            {formatQuantity(fila.cantidadSugerida, true)}{' '}
                            <span className="text-xs font-normal text-slate-500">
                              {fila.unidadAbreviatura}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-slate-900 whitespace-nowrap">
                            {formatCurrency(fila.costoEstimadoPedido)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="bg-slate-100/80 font-semibold border-t-2 border-slate-300">
                    <tr>
                      <td colSpan={6} className="px-3 py-2.5 text-left text-slate-900">
                        TOTAL REABASTECIMIENTO ({formatInteger(reabastecimiento.totales.totalProductos)}{' '}
                        productos)
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-blue-800 whitespace-nowrap">
                        {formatQuantity(reabastecimiento.totales.totalUnidadesSugeridas, true)}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-slate-900 whitespace-nowrap">
                        {formatCurrency(reabastecimiento.totales.totalCostoEstimado)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </CardBody>
        </Card>
      ) : null}

      {/* ==================================================================== */}
      {/* PESTAÑA 3: HISTÓRICO DE MOVIMIENTOS POR PERIODO                      */}
      {/* ==================================================================== */}
      {activeTab === 'historico' ? (
        <Card>
          <CardHeader
            title="Histórico de Movimientos por Periodo"
            subtitle="Resumen comparativo de entradas vs. salidas (excluye documentos anulados y traslados internos)"
            action={
              <Button
                variant="ghost"
                size="sm"
                loading={loading}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={() => void cargarHistorico()}
              >
                Actualizar
              </Button>
            }
          />
          <CardBody className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-4 items-end">
              <Input
                label="Desde"
                type="date"
                required
                value={fechaDesde}
                onChange={(e) => setFechaDesde(e.target.value)}
              />
              <Input
                label="Hasta"
                type="date"
                required
                value={fechaHasta}
                onChange={(e) => setFechaHasta(e.target.value)}
              />
              <Select
                label="Agrupar por"
                required
                value={agruparPor}
                onChange={(e) => setAgruparPor(e.target.value as AgrupacionHistorico)}
                options={agrupacionOptions}
              />
            </div>

            {loading ? (
              <TableSkeleton rows={6} columns={7} />
            ) : !historico || historico.filas.length === 0 ? (
              <EmptyState
                title="Sin movimientos en el periodo seleccionado"
                description="No se encontraron movimientos activos dentro del rango de fechas especificado."
              />
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full border-collapse text-sm">
                  <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                        {etiquetaColumnaGrupo}
                      </th>
                      <th className="px-3 py-2.5 text-right text-xs font-semibold uppercase tracking-wider text-emerald-700 bg-emerald-50/40">
                        Cant. Entradas
                      </th>
                      <th className="px-3 py-2.5 text-right text-xs font-semibold uppercase tracking-wider text-emerald-700 bg-emerald-50/40">
                        Valor Entradas
                      </th>
                      <th className="px-3 py-2.5 text-right text-xs font-semibold uppercase tracking-wider text-red-700 bg-red-50/40">
                        Cant. Salidas
                      </th>
                      <th className="px-3 py-2.5 text-right text-xs font-semibold uppercase tracking-wider text-red-700 bg-red-50/40">
                        Valor Salidas
                      </th>
                      <th className="px-3 py-2.5 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 bg-slate-100/70">
                        Balance Cant.
                      </th>
                      <th className="px-3 py-2.5 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 bg-slate-100/70">
                        Balance Valor
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {historico.filas.map((fila) => {
                      const balValNum = Number(fila.balanceValor);
                      return (
                        <tr key={fila.claveGrupo} className="hover:bg-slate-50/80">
                          <td className="px-3 py-2.5 font-medium text-slate-900">
                            {fila.etiquetaGrupo}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-emerald-700 whitespace-nowrap">
                            {formatQuantity(fila.entradasCantidad, true)}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-emerald-700 whitespace-nowrap">
                            {formatCurrency(fila.entradasValor)}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-red-700 whitespace-nowrap">
                            {formatQuantity(fila.salidasCantidad, true)}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-red-700 whitespace-nowrap">
                            {formatCurrency(fila.salidasValor)}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums font-medium text-slate-800 whitespace-nowrap">
                            {formatQuantity(fila.balanceCantidad, true)}
                          </td>
                          <td
                            className={[
                              'px-3 py-2.5 text-right tabular-nums font-medium whitespace-nowrap',
                              balValNum > 0
                                ? 'text-emerald-700'
                                : balValNum < 0
                                  ? 'text-red-700'
                                  : 'text-slate-600'
                            ].join(' ')}
                          >
                            {formatCurrency(fila.balanceValor)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="bg-slate-100/80 font-semibold border-t-2 border-slate-300">
                    <tr>
                      <td className="px-3 py-2.5 text-left text-slate-900">TOTAL PERIODO</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-emerald-800 whitespace-nowrap">
                        {formatQuantity(historico.totales.entradasCantidad, true)}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-emerald-800 whitespace-nowrap">
                        {formatCurrency(historico.totales.entradasValor)}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-red-800 whitespace-nowrap">
                        {formatQuantity(historico.totales.salidasCantidad, true)}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-red-800 whitespace-nowrap">
                        {formatCurrency(historico.totales.salidasValor)}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-slate-900 whitespace-nowrap">
                        {formatQuantity(historico.totales.balanceCantidad, true)}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-slate-900 whitespace-nowrap">
                        {formatCurrency(historico.totales.balanceValor)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </CardBody>
        </Card>
      ) : null}
    </div>
  );
}

export default ReportesPage;
