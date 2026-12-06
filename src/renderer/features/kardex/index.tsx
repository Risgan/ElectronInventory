import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  Calendar,
  FileDown,
  FileSpreadsheet,
  FileText,
  RotateCcw,
  Search,
  X
} from 'lucide-react';
import type { FormatoExportacion } from '@shared/constants/enums';
import type { KardexConsultaDTO } from '@shared/types/kardex.types';
import type { BodegaDTO, ProductoListadoDTO } from '@shared/types/maestros.types';
import {
  Button,
  Card,
  CardBody,
  EmptyState,
  Input,
  Select,
  StatusBadge,
  TableSkeleton,
  useToast
} from '@renderer/components/ui';
import { useConfig } from '@renderer/context/ConfigContext';
import { formatDateTime, toLocalDateInputValue } from '@renderer/lib/formatters';

export interface KardexPageProps {
  initialProductoId?: number;
}

export function KardexPage({ initialProductoId }: KardexPageProps) {
  const { formatCurrency, formatQuantity } = useConfig();
  const toast = useToast();

  const [productos, setProductos] = useState<ProductoListadoDTO[]>([]);
  const [bodegas, setBodegas] = useState<BodegaDTO[]>([]);

  const [selectedProductoId, setSelectedProductoId] = useState<number | null>(
    initialProductoId ?? null
  );
  const [productoSearch, setProductoSearch] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [activeOptionIdx, setActiveOptionIdx] = useState(0);

  const hoy = useMemo(() => toLocalDateInputValue(), []);
  const [idBodega, setIdBodega] = useState('');
  const [fechaDesde, setFechaDesde] = useState(() => (initialProductoId ? '' : toLocalDateInputValue()));
  const [fechaHasta, setFechaHasta] = useState(() => (initialProductoId ? '' : toLocalDateInputValue()));

  const [kardex, setKardex] = useState<KardexConsultaDTO | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [exportando, setExportando] = useState<FormatoExportacion | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const cargarMaestros = async () => {
      try {
        const [prodRes, bodRes] = await Promise.all([
          window.api.maestros.productos.listar(),
          window.api.maestros.bodegas.listar(),
        ]);
        if (prodRes.ok) {
          setProductos(prodRes.data);
          if (initialProductoId) {
            const match = prodRes.data.find((p) => p.id === initialProductoId);
            if (match) {
              setSelectedProductoId(match.id);
              setProductoSearch(`${match.sku} — ${match.nombre}`);
            }
          }
        }
        if (bodRes.ok) {
          setBodegas(bodRes.data);
        }
      } catch {
        // Manejado silenciosamente
      }
    };
    void cargarMaestros();
  }, [initialProductoId]);

  useEffect(() => {
    if (initialProductoId) {
      setSelectedProductoId(initialProductoId);
      const found = productos.find((p) => p.id === initialProductoId);
      if (found) {
        setProductoSearch(`${found.sku} — ${found.nombre}`);
      }
    }
  }, [initialProductoId, productos]);

  useEffect(() => {
    if (!initialProductoId) {
      const timer = window.setTimeout(() => {
        searchInputRef.current?.focus();
      }, 30);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [initialProductoId]);

  useEffect(() => {
    const onOutsideClick = (event: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutsideClick);
    return () => document.removeEventListener('mousedown', onOutsideClick);
  }, []);

  const productosFiltrados = useMemo(() => {
    const q = productoSearch.trim().toLowerCase();
    if (!q) return productos.slice(0, 30);
    return productos
      .filter(
        (p) =>
          p.sku.toLowerCase().includes(q) ||
          p.nombre.toLowerCase().includes(q) ||
          (p.codigoBarras && p.codigoBarras.toLowerCase().includes(q))
      )
      .slice(0, 30);
  }, [productos, productoSearch]);

  const consultarKardex = useCallback(async () => {
    setLoading(true);
    setErrorBanner(null);
    try {
      const res = await window.api.kardex.consultar({
        idProducto: selectedProductoId,
        idBodega: idBodega ? Number(idBodega) : null,
        fechaDesde: fechaDesde || null,
        fechaHasta: fechaHasta || null,
      });

      if (!res.ok) {
        setErrorBanner(res.error.mensaje);
        setKardex(null);
        return;
      }

      setKardex(res.data);
    } catch {
      setErrorBanner('No fue posible consultar el Kardex.');
    } finally {
      setLoading(false);
    }
  }, [selectedProductoId, idBodega, fechaDesde, fechaHasta]);

  useEffect(() => {
    void consultarKardex();
  }, [consultarKardex]);

  const handleSelectProducto = (prod: ProductoListadoDTO) => {
    setSelectedProductoId(prod.id);
    setProductoSearch(`${prod.sku} — ${prod.nombre}`);
    setDropdownOpen(false);
    setActiveOptionIdx(0);
  };

  const handleVerTodosProductos = () => {
    setSelectedProductoId(null);
    setProductoSearch('');
    setDropdownOpen(false);
    setActiveOptionIdx(0);
  };

  const handleProductKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setDropdownOpen(true);
      if (productosFiltrados.length > 0) {
        setActiveOptionIdx((prev) => (prev + 1) % productosFiltrados.length);
      }
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setDropdownOpen(true);
      if (productosFiltrados.length > 0) {
        setActiveOptionIdx(
          (prev) => (prev - 1 + productosFiltrados.length) % productosFiltrados.length
        );
      }
      return;
    }
    if (event.key === 'Escape') {
      setDropdownOpen(false);
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      const q = productoSearch.trim().toLowerCase();
      const exact = productos.find(
        (p) =>
          p.sku.toLowerCase() === q ||
          (p.codigoBarras && p.codigoBarras.toLowerCase() === q)
      );
      const chosen = exact ?? productosFiltrados[activeOptionIdx] ?? productosFiltrados[0];
      if (chosen) {
        handleSelectProducto(chosen);
      }
    }
  };

  const handleExportar = async (formato: FormatoExportacion) => {
    setExportando(formato);
    try {
      const res = await window.api.exportacion.kardex({
        filtro: {
          idProducto: selectedProductoId,
          idBodega: idBodega ? Number(idBodega) : null,
          fechaDesde: fechaDesde || null,
          fechaHasta: fechaHasta || null,
        },
        formato,
      });

      if (!res.ok) {
        toast.error(`No se pudo exportar el Kardex (${formato})`, res.error.mensaje);
        return;
      }

      if (!res.data.cancelado) {
        toast.success(`Kardex exportado en formato ${formato}`);
      }
    } catch {
      toast.error(`Ocurrió un error al exportar el Kardex en ${formato}.`);
    } finally {
      setExportando(null);
    }
  };

  const limpiarTodosFiltros = () => {
    setSelectedProductoId(null);
    setProductoSearch('');
    setIdBodega('');
    setFechaDesde('');
    setFechaHasta('');
  };

  const filtrarHoy = () => {
    setFechaDesde(hoy);
    setFechaHasta(hoy);
  };

  const bodegaOptions = useMemo(
    () => [
      { value: '', label: 'Consolidado (Todas las bodegas)' },
      ...bodegas.map((b) => ({
        value: String(b.id),
        label: b.activa ? b.nombre : `${b.nombre} (Inactiva)`,
      })),
    ],
    [bodegas]
  );

  const hayFiltrosActivos = Boolean(selectedProductoId || idBodega || fechaDesde || fechaHasta);
  const esVistaGeneral = kardex?.producto === null;

  return (
    <div className="space-y-4">
      {/* Encabezado */}
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Kardex y Valorización</h1>
          <p className="text-xs text-slate-500">
            Historial cronológico con saldos congelados por bodega o consolidado global (CPP).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<FileText className="h-4 w-4" />}
            disabled={!kardex || kardex.filas.length === 0 || loading}
            loading={exportando === 'PDF'}
            loadingText="Exportando..."
            onClick={() => void handleExportar('PDF')}
          >
            PDF
          </Button>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<FileSpreadsheet className="h-4 w-4" />}
            disabled={!kardex || kardex.filas.length === 0 || loading}
            loading={exportando === 'XLSX'}
            loadingText="Exportando..."
            onClick={() => void handleExportar('XLSX')}
          >
            Excel (.xlsx)
          </Button>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<FileDown className="h-4 w-4" />}
            disabled={!kardex || kardex.filas.length === 0 || loading}
            loading={exportando === 'CSV'}
            loadingText="Exportando..."
            onClick={() => void handleExportar('CSV')}
          >
            CSV
          </Button>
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

      {/* Barra de filtros */}
      <Card>
        <CardBody className="p-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-12">
            {/* Selector buscable de Producto */}
            <div ref={pickerRef} className="relative flex flex-col lg:col-span-5">
              <label
                htmlFor="kardex-producto-search"
                className="mb-1 text-xs font-medium text-slate-700"
              >
                Producto <span className="text-slate-400 font-normal">(opcional — vacío muestra todos)</span>
              </label>
              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-2.5 h-4 w-4 text-slate-400" />
                <input
                  ref={searchInputRef}
                  id="kardex-producto-search"
                  type="text"
                  value={productoSearch}
                  onChange={(e) => {
                    const val = e.target.value;
                    setProductoSearch(val);
                    if (!val.trim()) {
                      setSelectedProductoId(null);
                    }
                    setDropdownOpen(true);
                    setActiveOptionIdx(0);
                  }}
                  onFocus={() => setDropdownOpen(true)}
                  onKeyDown={handleProductKeyDown}
                  placeholder="Todos los productos (o buscar por SKU, barras, nombre)..."
                  className="h-9 w-full rounded-md border border-slate-300 bg-white pl-8 pr-8 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                />
                {selectedProductoId !== null || productoSearch ? (
                  <button
                    type="button"
                    title="Mostrar todos los productos"
                    onClick={handleVerTodosProductos}
                    className="absolute right-2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>

              {dropdownOpen ? (
                <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-72 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleVerTodosProductos();
                    }}
                    className="flex w-full items-center justify-between border-b border-slate-100 bg-slate-50/70 px-3 py-2 text-left text-xs font-semibold text-blue-700 hover:bg-blue-50"
                  >
                    <span>Todos los productos (Kardex general)</span>
                    {selectedProductoId === null ? (
                      <span className="text-[10px] font-medium text-emerald-700">Activo</span>
                    ) : null}
                  </button>
                  {productosFiltrados.length === 0 ? (
                    <div className="px-3 py-2.5 text-xs text-slate-500">
                      No se encontraron productos.
                    </div>
                  ) : (
                    <ul role="listbox" className="divide-y divide-slate-100">
                      {productosFiltrados.map((prod, idx) => (
                        <li
                          key={prod.id}
                          role="option"
                          aria-selected={idx === activeOptionIdx}
                          onMouseEnter={() => setActiveOptionIdx(idx)}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            handleSelectProducto(prod);
                          }}
                          className={[
                            'flex cursor-pointer items-center justify-between gap-2 px-3 py-2 text-xs',
                            idx === activeOptionIdx
                              ? 'bg-blue-50 text-slate-900'
                              : 'hover:bg-slate-50 text-slate-700',
                          ].join(' ')}
                        >
                          <div className="min-w-0">
                            <span className="font-mono font-semibold text-blue-700">
                              {prod.sku}
                            </span>{' '}
                            <span className="font-medium text-slate-900">{prod.nombre}</span>
                            {!prod.activo ? (
                              <span className="ml-1.5 text-[11px] text-slate-400">(Inactivo)</span>
                            ) : null}
                          </div>
                          <span className="shrink-0 font-medium text-slate-600 tabular-nums">
                            {formatQuantity(prod.stockGlobal, prod.permiteDecimales)}{' '}
                            {prod.unidadAbreviatura}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : null}
            </div>

            <Select
              label="Bodega"
              containerClassName="lg:col-span-3"
              value={idBodega}
              onChange={(e) => setIdBodega(e.target.value)}
              options={bodegaOptions}
            />

            <Input
              label="Desde"
              type="date"
              containerClassName="lg:col-span-2"
              value={fechaDesde}
              onChange={(e) => setFechaDesde(e.target.value)}
            />

            <Input
              label="Hasta"
              type="date"
              containerClassName="lg:col-span-2"
              value={fechaHasta}
              onChange={(e) => setFechaHasta(e.target.value)}
            />
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-end gap-2">
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<Calendar className="h-3.5 w-3.5" />}
              onClick={filtrarHoy}
            >
              Solo hoy
            </Button>
            {hayFiltrosActivos ? (
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                onClick={limpiarTodosFiltros}
              >
                Ver todo el historial
              </Button>
            ) : null}
          </div>
        </CardBody>
      </Card>

      {/* Resumen compacto (Producto específico o Vista General) */}
      {kardex ? (
        kardex.producto ? (
          <Card className="border-blue-200/80 bg-gradient-to-r from-slate-50 to-white">
            <CardBody className="grid grid-cols-2 gap-4 p-4 md:grid-cols-6">
              <div className="col-span-2 md:col-span-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-blue-700">
                    {kardex.producto.sku}
                  </span>
                  <StatusBadge variant="info" dot={false}>
                    {kardex.bodegaNombre}
                  </StatusBadge>
                </div>
                <p className="mt-1 truncate text-sm font-bold text-slate-900">
                  {kardex.producto.nombre}
                </p>
                <p className="text-xs text-slate-500">
                  {kardex.producto.categoriaNombre} · Unidad: {kardex.producto.unidadAbreviatura}
                </p>
              </div>

              <div className="text-right">
                <span className="text-xs text-slate-500">Stock Actual</span>
                <p className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
                  {formatQuantity(
                    kardex.producto.stockActualVista,
                    kardex.producto.permiteDecimales
                  )}{' '}
                  <span className="text-xs font-normal text-slate-500">
                    {kardex.producto.unidadAbreviatura}
                  </span>
                </p>
              </div>

              <div className="text-right">
                <span className="text-xs text-slate-500">Costo Prom. Vigente</span>
                <p className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
                  {formatCurrency(kardex.producto.costoPromedioVigente)}
                </p>
              </div>

              <div className="col-span-2 text-right md:col-span-2">
                <span className="text-xs text-slate-500">Valorización Actual</span>
                <p className="mt-1 text-lg font-bold text-emerald-700 tabular-nums">
                  {formatCurrency(kardex.producto.valorizacionActual)}
                </p>
              </div>
            </CardBody>
          </Card>
        ) : (
          <Card className="border-slate-200 bg-white">
            <CardBody className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-slate-900">Kardex General (Todos los productos)</span>
                <StatusBadge variant="info" dot={false}>
                  {kardex.bodegaNombre}
                </StatusBadge>
                <span className="text-slate-500">
                  {fechaDesde || fechaHasta
                    ? `Periodo: ${fechaDesde || 'Inicio'} a ${fechaHasta || 'Hoy'}`
                    : 'Periodo: Todo el historial'}
                </span>
              </div>
              <span className="font-semibold text-slate-700 tabular-nums">
                {kardex.filas.length} {kardex.filas.length === 1 ? 'movimiento' : 'movimientos'}
              </span>
            </CardBody>
          </Card>
        )
      ) : null}

      {/* Contenido principal */}
      {loading ? (
        <TableSkeleton rows={8} columns={10} />
      ) : !kardex || kardex.filas.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-6 w-6" />}
          title="No hay movimientos en el Kardex con los filtros aplicados"
          description={
            fechaDesde || fechaHasta
              ? 'No se encontraron movimientos en el rango de fechas seleccionado. Puedes ver todo el historial o registrar una entrada en Operaciones.'
              : 'Aún no se han registrado movimientos de inventario. Registra tu primera entrada en Operaciones para ver el Kardex.'
          }
          action={
            hayFiltrosActivos ? (
              <Button variant="secondary" size="sm" onClick={limpiarTodosFiltros}>
                Ver todo el historial
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  <th
                    colSpan={esVistaGeneral ? 4 : 3}
                    className="border-r border-slate-200 bg-slate-50 px-3 py-2 text-left"
                  >
                    Documento
                  </th>
                  <th
                    colSpan={3}
                    className="border-r border-slate-200 bg-emerald-50/70 px-3 py-2 text-center text-emerald-800"
                  >
                    Entradas
                  </th>
                  <th
                    colSpan={3}
                    className="border-r border-slate-200 bg-red-50/70 px-3 py-2 text-center text-red-800"
                  >
                    Salidas
                  </th>
                  <th
                    colSpan={3}
                    className="bg-slate-100/90 px-3 py-2 text-center text-slate-800"
                  >
                    Saldos
                  </th>
                </tr>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                  <th className="bg-slate-50 px-2.5 py-2 text-left">Fecha y Hora</th>
                  {esVistaGeneral ? (
                    <th className="bg-slate-50 px-2.5 py-2 text-left">Producto</th>
                  ) : null}
                  <th className="bg-slate-50 px-2.5 py-2 text-left">Documento</th>
                  <th className="border-r border-slate-200 bg-slate-50 px-2.5 py-2 text-left">
                    Detalle / Tercero
                  </th>
                  <th className="bg-emerald-50/40 px-2.5 py-2 text-right">Cant.</th>
                  <th className="bg-emerald-50/40 px-2.5 py-2 text-right">Costo Unit.</th>
                  <th className="border-r border-slate-200 bg-emerald-50/40 px-2.5 py-2 text-right">
                    Valor Total
                  </th>
                  <th className="bg-red-50/40 px-2.5 py-2 text-right">Cant.</th>
                  <th className="bg-red-50/40 px-2.5 py-2 text-right">Costo Unit.</th>
                  <th className="border-r border-slate-200 bg-red-50/40 px-2.5 py-2 text-right">
                    Valor Total
                  </th>
                  <th className="bg-slate-100/70 px-2.5 py-2 text-right">Cant.</th>
                  <th className="bg-slate-100/70 px-2.5 py-2 text-right">Costo Prom.</th>
                  <th className="bg-slate-100/70 px-2.5 py-2 text-right">Valor Saldo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {kardex.filas.map((fila) => {
                  const permiteDec = fila.permiteDecimales;
                  return (
                    <tr
                      key={fila.idDetalle}
                      className={[
                        'transition-colors hover:bg-slate-50/80',
                        fila.esTrasladoInternoConsolidado ? 'bg-slate-50/50' : '',
                      ].join(' ')}
                    >
                      <td className="whitespace-nowrap px-2.5 py-2 text-slate-600 tabular-nums">
                        {formatDateTime(fila.fecha)}
                      </td>
                      {esVistaGeneral ? (
                        <td className="whitespace-nowrap px-2.5 py-2">
                          <span className="font-mono font-semibold text-blue-700">
                            {fila.productoSku}
                          </span>{' '}
                          <span className="text-slate-800">{fila.productoNombre}</span>
                        </td>
                      ) : null}
                      <td className="whitespace-nowrap px-2.5 py-2">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-semibold text-slate-900">
                            {fila.consecutivo}
                          </span>
                          {fila.estadoMovimiento === 'ANULADO' ? (
                            <StatusBadge variant="danger" dot={false} className="text-[10px] py-0">
                              Anulado
                            </StatusBadge>
                          ) : null}
                          {fila.tipo === 'ANULACION' ? (
                            <StatusBadge variant="warning" dot={false} className="text-[10px] py-0">
                              Contra-asiento
                            </StatusBadge>
                          ) : null}
                        </div>
                      </td>
                      <td className="border-r border-slate-100 px-2.5 py-2 text-slate-700">
                        {fila.esTrasladoInternoConsolidado ? (
                          <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700">
                            <ArrowLeftRight className="h-3 w-3 shrink-0 text-slate-500" />
                            {fila.detalleTercero}
                          </span>
                        ) : (
                          fila.detalleTercero
                        )}
                      </td>

                      {/* Entradas */}
                      <td className="whitespace-nowrap bg-emerald-50/20 px-2.5 py-2 text-right font-medium text-emerald-800 tabular-nums">
                        {fila.entradaCantidad !== null
                          ? formatQuantity(fila.entradaCantidad, permiteDec)
                          : '—'}
                      </td>
                      <td className="whitespace-nowrap bg-emerald-50/20 px-2.5 py-2 text-right text-slate-600 tabular-nums">
                        {fila.entradaCostoUnitario !== null
                          ? formatCurrency(fila.entradaCostoUnitario)
                          : '—'}
                      </td>
                      <td className="whitespace-nowrap border-r border-slate-100 bg-emerald-50/20 px-2.5 py-2 text-right font-medium text-emerald-800 tabular-nums">
                        {fila.entradaValorTotal !== null
                          ? formatCurrency(fila.entradaValorTotal)
                          : '—'}
                      </td>

                      {/* Salidas */}
                      <td className="whitespace-nowrap bg-red-50/20 px-2.5 py-2 text-right font-medium text-red-700 tabular-nums">
                        {fila.salidaCantidad !== null
                          ? formatQuantity(fila.salidaCantidad, permiteDec)
                          : '—'}
                      </td>
                      <td className="whitespace-nowrap bg-red-50/20 px-2.5 py-2 text-right text-slate-600 tabular-nums">
                        {fila.salidaCostoUnitario !== null
                          ? formatCurrency(fila.salidaCostoUnitario)
                          : '—'}
                      </td>
                      <td className="whitespace-nowrap border-r border-slate-100 bg-red-50/20 px-2.5 py-2 text-right font-medium text-red-700 tabular-nums">
                        {fila.salidaValorTotal !== null
                          ? formatCurrency(fila.salidaValorTotal)
                          : '—'}
                      </td>

                      {/* Saldos */}
                      <td className="whitespace-nowrap bg-slate-50/70 px-2.5 py-2 text-right font-semibold text-slate-900 tabular-nums">
                        {formatQuantity(fila.saldoCantidad, permiteDec)}
                      </td>
                      <td className="whitespace-nowrap bg-slate-50/70 px-2.5 py-2 text-right text-slate-700 tabular-nums">
                        {formatCurrency(fila.saldoCostoPromedio)}
                      </td>
                      <td className="whitespace-nowrap bg-slate-50/70 px-2.5 py-2 text-right font-semibold text-slate-900 tabular-nums">
                        {formatCurrency(fila.saldoValorTotal)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
