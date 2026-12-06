import { useCallback, useEffect, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  BookOpen,
  Boxes,
  Clock,
  DollarSign,
  Package,
  RefreshCw,
  TrendingUp
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import type { DashboardResumenDTO } from '@shared/types/dashboard.types';
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  KpiCard,
  StatusBadge,
  TableSkeleton
} from '../../components/ui';
import { useConfig } from '../../context/ConfigContext';
import { formatDate, formatInteger } from '../../lib/formatters';

export interface DashboardPageProps {
  onNavigate: (moduleId: string, params?: Record<string, unknown>) => void;
}

interface ChartBarDatum {
  etiqueta: string;
  nombreCompleto: string;
  sku: string;
  unidad: string;
  cantidad: number;
  cantidadTexto: string;
  valorTexto: string;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: ChartBarDatum }>;
}

function RotacionTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }
  const d = payload[0]?.payload;
  if (!d) {
    return null;
  }
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
      <p className="font-semibold text-slate-900">
        {d.sku} — {d.nombreCompleto}
      </p>
      <p className="mt-1 text-slate-600 tabular-nums">
        Salida del mes:{' '}
        <span className="font-semibold text-blue-700">
          {d.cantidadTexto} {d.unidad}
        </span>{' '}
        ({d.valorTexto})
      </p>
    </div>
  );
}

function truncarEtiqueta(text: string, maxLen = 18): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 1)}…`;
}

export function DashboardPage({ onNavigate }: DashboardPageProps) {
  const { config, formatCurrency, formatQuantity } = useConfig();

  const [diasSinMovimiento, setDiasSinMovimiento] = useState<60 | 90>(60);
  const [resumen, setResumen] = useState<DashboardResumenDTO | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const cargarResumen = useCallback(async (dias: 60 | 90) => {
    setLoading(true);
    setError(null);
    try {
      const result = await window.api.dashboard.obtenerResumen({ diasSinMovimiento: dias });
      if (result.ok) {
        setResumen(result.data);
      } else {
        setError(result.error.mensaje);
      }
    } catch {
      setError('No fue posible cargar el resumen del tablero principal.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void cargarResumen(diasSinMovimiento);
  }, [cargarResumen, diasSinMovimiento]);

  const handleVerKardex = useCallback(
    (idProducto: number) => {
      onNavigate('kardex', { productoId: idProducto });
    },
    [onNavigate]
  );

  const chartData: ChartBarDatum[] = (resumen?.topRotacionMes ?? []).map((item) => ({
    etiqueta: truncarEtiqueta(item.nombre),
    nombreCompleto: item.nombre,
    sku: item.sku,
    unidad: item.unidadAbreviatura,
    cantidad: Number(item.cantidadSalidaMes) || 0,
    cantidadTexto: formatQuantity(item.cantidadSalidaMes, true),
    valorTexto: formatCurrency(item.valorSalidaMes)
  }));

  const totalAgotados = resumen?.agotados.length ?? 0;
  const totalReorden = resumen?.puntoReorden.length ?? 0;
  const totalSinMovimiento = resumen?.sinMovimiento.length ?? 0;

  return (
    <div className="space-y-5">
      {/* Banda 1: Accesos directos prominentes */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('operaciones', { tab: 'entradas', autoFocus: true })}
            className="inline-flex h-10 items-center gap-2 rounded-md bg-emerald-600 px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/30"
          >
            <ArrowDownToLine className="h-4 w-4" />
            Registrar Entrada
          </button>

          <button
            type="button"
            onClick={() => onNavigate('operaciones', { tab: 'salidas', autoFocus: true })}
            className="inline-flex h-10 items-center gap-2 rounded-md bg-blue-600 px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/30"
          >
            <ArrowUpFromLine className="h-4 w-4" />
            Registrar Salida
          </button>

          <Button
            variant="secondary"
            className="h-10 px-4"
            leftIcon={<BookOpen className="h-4 w-4" />}
            onClick={() => onNavigate('kardex', { autoFocus: true })}
          >
            Consultar Kardex
          </Button>
        </div>

        <Button
          variant="ghost"
          size="sm"
          loading={loading}
          loadingText="Actualizando..."
          leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          onClick={() => void cargarResumen(diasSinMovimiento)}
        >
          Actualizar
        </Button>
      </div>

      {/* Banner de error inline */}
      {error ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <span>{error}</span>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void cargarResumen(diasSinMovimiento)}
          >
            Reintentar
          </Button>
        </div>
      ) : null}

      {/* Banda 2: 4 Tarjetas KPI en tiempo real */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="Referencias Activas"
          value={resumen ? formatInteger(resumen.kpis.totalReferenciasActivas) : '0'}
          subtitle="Productos activos en catálogo"
          icon={<Package className="h-5 w-5" />}
          loading={loading && !resumen}
        />

        <KpiCard
          title="Unidades Físicas en Bodega"
          value={resumen ? formatQuantity(resumen.kpis.totalUnidadesFisicas, true) : '0'}
          subtitle="Suma en bodegas activas"
          icon={<Boxes className="h-5 w-5" />}
          loading={loading && !resumen}
        />

        <KpiCard
          title="Valor Total a Costo"
          value={resumen ? formatCurrency(resumen.kpis.valorTotalCosto) : formatCurrency(0)}
          subtitle={`Costo promedio ponderado (${config.monedaCodigo})`}
          icon={<DollarSign className="h-5 w-5" />}
          tone="success"
          loading={loading && !resumen}
        />

        <KpiCard
          title="Valor Potencial a Venta"
          value={resumen ? formatCurrency(resumen.kpis.valorPotencialVenta) : formatCurrency(0)}
          subtitle={`A precio de venta vigente (${config.monedaCodigo})`}
          icon={<TrendingUp className="h-5 w-5" />}
          loading={loading && !resumen}
        />
      </div>

      {/* Banda 3: Semáforo de Alertas de Stock */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Agotados (Rojo) */}
        <Card className="flex flex-col">
          <CardHeader
            title="Productos Agotados"
            subtitle="Productos activos con existencia menor o igual a cero"
            action={
              <StatusBadge variant={totalAgotados > 0 ? 'danger' : 'success'}>
                {totalAgotados} {totalAgotados === 1 ? 'producto' : 'productos'}
              </StatusBadge>
            }
          />
          <CardBody className="p-0 flex-1">
            {loading && !resumen ? (
              <div className="p-4">
                <TableSkeleton rows={4} columns={4} />
              </div>
            ) : !resumen || resumen.agotados.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  icon={<AlertOctagon className="h-6 w-6 text-emerald-500" />}
                  title="Sin productos agotados"
                  description="Todos los productos activos cuentan con existencias disponibles."
                  className="py-8"
                />
              </div>
            ) : (
              <div className="max-h-72 overflow-y-auto">
                <table className="w-full border-collapse text-sm">
                  <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                        SKU
                      </th>
                      <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Producto
                      </th>
                      <th className="px-3 py-2 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Stock
                      </th>
                      <th className="px-3 py-2 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Mín.
                      </th>
                      <th className="px-3 py-2 text-center text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Acción
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {resumen.agotados.map((item) => (
                      <tr key={item.idProducto} className="hover:bg-red-50/40">
                        <td className="px-3 py-2 font-mono text-xs text-slate-700 whitespace-nowrap">
                          {item.sku}
                        </td>
                        <td className="px-3 py-2 text-slate-900">
                          <span className="line-clamp-1 font-medium">{item.nombre}</span>
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">
                          <span className="font-semibold text-red-700">
                            {formatQuantity(item.stockActual, true)}
                          </span>{' '}
                          <span className="text-xs text-slate-400">{item.unidadAbreviatura}</span>
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-600 whitespace-nowrap">
                          {formatQuantity(item.stockMin, true)}
                        </td>
                        <td className="px-3 py-2 text-center whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleVerKardex(item.idProducto)}
                            className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-blue-600 hover:bg-blue-50 hover:text-blue-700"
                          >
                            <BookOpen className="h-3.5 w-3.5" />
                            Kardex
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>

        {/* Punto de Reorden (Ámbar) */}
        <Card className="flex flex-col">
          <CardHeader
            title="Punto de Reorden"
            subtitle="Productos activos con stock igual o inferior al mínimo"
            action={
              <StatusBadge variant={totalReorden > 0 ? 'warning' : 'success'}>
                {totalReorden} {totalReorden === 1 ? 'producto' : 'productos'}
              </StatusBadge>
            }
          />
          <CardBody className="p-0 flex-1">
            {loading && !resumen ? (
              <div className="p-4">
                <TableSkeleton rows={4} columns={4} />
              </div>
            ) : !resumen || resumen.puntoReorden.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  icon={<AlertTriangle className="h-6 w-6 text-emerald-500" />}
                  title="Sin alertas de reorden"
                  description="Ningún producto con existencias está por debajo de su stock mínimo."
                  className="py-8"
                />
              </div>
            ) : (
              <div className="max-h-72 overflow-y-auto">
                <table className="w-full border-collapse text-sm">
                  <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                        SKU
                      </th>
                      <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Producto
                      </th>
                      <th className="px-3 py-2 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Stock
                      </th>
                      <th className="px-3 py-2 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Mín.
                      </th>
                      <th className="px-3 py-2 text-center text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Acción
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {resumen.puntoReorden.map((item) => (
                      <tr key={item.idProducto} className="hover:bg-amber-50/40">
                        <td className="px-3 py-2 font-mono text-xs text-slate-700 whitespace-nowrap">
                          {item.sku}
                        </td>
                        <td className="px-3 py-2 text-slate-900">
                          <span className="line-clamp-1 font-medium">{item.nombre}</span>
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">
                          <span className="font-semibold text-amber-800">
                            {formatQuantity(item.stockActual, true)}
                          </span>{' '}
                          <span className="text-xs text-slate-400">{item.unidadAbreviatura}</span>
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-600 whitespace-nowrap">
                          {formatQuantity(item.stockMin, true)}
                        </td>
                        <td className="px-3 py-2 text-center whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleVerKardex(item.idProducto)}
                            className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-blue-600 hover:bg-blue-50 hover:text-blue-700"
                          >
                            <BookOpen className="h-3.5 w-3.5" />
                            Kardex
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      {/* Banda 4: Top 5 de Rotación del Mes y Productos Sin Movimiento */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Top 5 Rotación del mes */}
        <Card className="flex flex-col">
          <CardHeader
            title="Top 5 Mayor Rotación del Mes"
            subtitle="Productos con mayor cantidad de salida en el mes vigente (sin anulados ni traslados)"
          />
          <CardBody className="flex-1 space-y-4">
            {loading && !resumen ? (
              <TableSkeleton rows={5} columns={3} />
            ) : chartData.length === 0 ? (
              <EmptyState
                icon={<TrendingUp className="h-6 w-6 text-slate-300" />}
                title="Sin salidas registradas este mes"
                description="Cuando registres salidas de inventario en el mes calendario actual, aparecerá el Top 5 de rotación."
                className="py-10"
              />
            ) : (
              <>
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={chartData}
                      layout="vertical"
                      margin={{ top: 4, right: 20, left: 8, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                      <XAxis
                        type="number"
                        tick={{ fontSize: 11, fill: '#475569' }}
                        axisLine={{ stroke: '#CBD5E1' }}
                        tickLine={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="etiqueta"
                        width={126}
                        tick={{ fontSize: 11, fill: '#334155' }}
                        axisLine={{ stroke: '#CBD5E1' }}
                        tickLine={false}
                      />
                      <Tooltip content={<RotacionTooltip />} />
                      <Bar dataKey="cantidad" fill="#2563EB" radius={[0, 4, 4, 0]} barSize={22} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="overflow-x-auto rounded-md border border-slate-200">
                  <table className="w-full border-collapse text-sm">
                    <thead className="bg-slate-50 border-b border-slate-200">
                      <tr>
                        <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                          SKU
                        </th>
                        <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                          Producto
                        </th>
                        <th className="px-3 py-2 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">
                          Cant. Salida
                        </th>
                        <th className="px-3 py-2 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">
                          Valor Salida
                        </th>
                        <th className="px-3 py-2 text-center text-xs font-semibold uppercase tracking-wider text-slate-500">
                          Kardex
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {resumen?.topRotacionMes.map((item) => (
                        <tr key={item.idProducto} className="hover:bg-slate-50/80">
                          <td className="px-3 py-2 font-mono text-xs text-slate-700 whitespace-nowrap">
                            {item.sku}
                          </td>
                          <td className="px-3 py-2 text-slate-900 font-medium">
                            <span className="line-clamp-1">{item.nombre}</span>
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums text-slate-800 whitespace-nowrap">
                            {formatQuantity(item.cantidadSalidaMes, true)}{' '}
                            <span className="text-xs text-slate-400">{item.unidadAbreviatura}</span>
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums text-slate-800 whitespace-nowrap">
                            {formatCurrency(item.valorSalidaMes)}
                          </td>
                          <td className="px-3 py-2 text-center whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleVerKardex(item.idProducto)}
                              className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-blue-600 hover:bg-blue-50 hover:text-blue-700"
                            >
                              <BookOpen className="h-3.5 w-3.5" />
                              Ver
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </CardBody>
        </Card>

        {/* Productos sin movimiento (60 / 90 días) */}
        <Card className="flex flex-col">
          <CardHeader
            title="Productos Sin Movimiento"
            subtitle={`Referencias activas sin movimientos en los últimos ${diasSinMovimiento} días (${totalSinMovimiento})`}
            action={
              <div
                role="group"
                aria-label="Periodo sin movimiento"
                className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5"
              >
                <button
                  type="button"
                  onClick={() => setDiasSinMovimiento(60)}
                  className={[
                    'rounded px-2.5 py-1 text-xs font-medium transition-colors',
                    diasSinMovimiento === 60
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  ].join(' ')}
                >
                  60 días
                </button>
                <button
                  type="button"
                  onClick={() => setDiasSinMovimiento(90)}
                  className={[
                    'rounded px-2.5 py-1 text-xs font-medium transition-colors',
                    diasSinMovimiento === 90
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  ].join(' ')}
                >
                  90 días
                </button>
              </div>
            }
          />
          <CardBody className="p-0 flex-1">
            {loading && !resumen ? (
              <div className="p-4">
                <TableSkeleton rows={5} columns={4} />
              </div>
            ) : !resumen || resumen.sinMovimiento.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  icon={<Clock className="h-6 w-6 text-emerald-500" />}
                  title={`Sin productos inactivos en ${diasSinMovimiento} días`}
                  description="Todos los productos activos registran movimientos dentro del periodo seleccionado."
                  className="py-10"
                />
              </div>
            ) : (
              <div className="max-h-[400px] overflow-y-auto">
                <table className="w-full border-collapse text-sm">
                  <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                        SKU
                      </th>
                      <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Producto
                      </th>
                      <th className="px-3 py-2 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Stock
                      </th>
                      <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Último Mov.
                      </th>
                      <th className="px-3 py-2 text-center text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Kardex
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {resumen.sinMovimiento.map((item) => (
                      <tr key={item.idProducto} className="hover:bg-slate-50/80">
                        <td className="px-3 py-2 font-mono text-xs text-slate-700 whitespace-nowrap">
                          {item.sku}
                        </td>
                        <td className="px-3 py-2 text-slate-900 font-medium">
                          <span className="line-clamp-1">{item.nombre}</span>
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-800 whitespace-nowrap">
                          {formatQuantity(item.stockActual, true)}{' '}
                          <span className="text-xs text-slate-400">{item.unidadAbreviatura}</span>
                        </td>
                        <td className="px-3 py-2 text-xs text-slate-600 whitespace-nowrap">
                          {item.ultimoMovimientoFecha
                            ? formatDate(item.ultimoMovimientoFecha)
                            : 'Sin movimientos'}
                        </td>
                        <td className="px-3 py-2 text-center whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleVerKardex(item.idProducto)}
                            className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-blue-600 hover:bg-blue-50 hover:text-blue-700"
                          >
                            <BookOpen className="h-3.5 w-3.5" />
                            Ver
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

export default DashboardPage;
