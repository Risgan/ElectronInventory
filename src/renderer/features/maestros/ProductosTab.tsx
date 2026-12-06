import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Package,
  Pencil,
  Plus,
  Power,
  RotateCcw,
  Search,
  Trash2
} from 'lucide-react';
import type {
  CategoriaDTO,
  ProductoListadoDTO,
  UnidadMedidaDTO
} from '@shared/types/maestros.types';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Input,
  Select,
  StatusBadge,
  TableSkeleton,
  useToast
} from '../../components/ui';
import { useConfig } from '../../context/ConfigContext';
import { ProductoFormModal } from './ProductoFormModal';

export interface ProductosTabProps {
  onVerKardex?: (productoId: number) => void;
  onIrACategorias?: () => void;
}

type EstadoFiltro = 'activos' | 'inactivos' | 'todos';

export function ProductosTab({ onVerKardex, onIrACategorias }: ProductosTabProps) {
  const { formatCurrency, formatQuantity } = useConfig();
  const toast = useToast();

  const [productos, setProductos] = useState<ProductoListadoDTO[]>([]);
  const [categorias, setCategorias] = useState<CategoriaDTO[]>([]);
  const [unidades, setUnidades] = useState<UnidadMedidaDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [busqueda, setBusqueda] = useState('');
  const [idCategoriaFiltro, setIdCategoriaFiltro] = useState('');
  const [estadoFiltro, setEstadoFiltro] = useState<EstadoFiltro>('activos');

  const [modalOpen, setModalOpen] = useState(false);
  const [productoEditando, setProductoEditando] = useState<ProductoListadoDTO | null>(null);

  const [confirmAction, setConfirmAction] = useState<{
    tipo: 'desactivar' | 'eliminar';
    producto: ProductoListadoDTO;
  } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const cargarCatalogosAuxiliares = useCallback(async () => {
    const [catRes, uniRes] = await Promise.all([
      window.api.maestros.categorias.listar(),
      window.api.maestros.unidades.listar()
    ]);
    if (catRes.ok) {
      setCategorias(catRes.data);
    }
    if (uniRes.ok) {
      setUnidades(uniRes.data);
    }
  }, []);

  const cargarProductos = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const soloActivos =
        estadoFiltro === 'activos' ? true : estadoFiltro === 'inactivos' ? false : undefined;
      const res = await window.api.maestros.productos.listar({
        busqueda: busqueda.trim() || undefined,
        idCategoria: idCategoriaFiltro ? Number(idCategoriaFiltro) : null,
        soloActivos
      });
      if (res.ok) {
        setProductos(res.data);
      } else {
        setError(res.error.mensaje);
      }
    } catch {
      setError('No fue posible cargar el listado de productos.');
    } finally {
      setLoading(false);
    }
  }, [busqueda, idCategoriaFiltro, estadoFiltro]);

  useEffect(() => {
    void cargarCatalogosAuxiliares();
  }, [cargarCatalogosAuxiliares]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void cargarProductos();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [cargarProductos]);

  const categoriaFiltroOptions = useMemo(() => {
    const opts = [{ value: '', label: 'Todas las categorías' }];
    for (const c of categorias) {
      const label = c.nombrePadre ? `${c.nombrePadre} / ${c.nombre}` : c.nombre;
      opts.push({ value: String(c.id), label });
    }
    return opts;
  }, [categorias]);

  const hayFiltrosActivos =
    busqueda.trim().length > 0 || idCategoriaFiltro !== '' || estadoFiltro !== 'activos';

  const limpiarFiltros = () => {
    setBusqueda('');
    setIdCategoriaFiltro('');
    setEstadoFiltro('activos');
  };

  const abrirNuevo = () => {
    setProductoEditando(null);
    void cargarCatalogosAuxiliares();
    setModalOpen(true);
  };

  const abrirEditar = (prod: ProductoListadoDTO) => {
    setProductoEditando(prod);
    void cargarCatalogosAuxiliares();
    setModalOpen(true);
  };

  const handleSaved = (prod: ProductoListadoDTO, isEdit: boolean) => {
    setModalOpen(false);
    setProductoEditando(null);
    toast.success(
      isEdit ? 'Producto actualizado' : 'Producto creado',
      `${prod.sku} — ${prod.nombre}`
    );
    void cargarProductos();
  };

  const handleReactivar = async (prod: ProductoListadoDTO) => {
    const res = await window.api.maestros.productos.cambiarEstado({
      id: prod.id,
      activo: true
    });
    if (res.ok) {
      toast.success('Producto reactivado', `${prod.sku} — ${prod.nombre}`);
      void cargarProductos();
    } else {
      toast.error('Error al reactivar', res.error.mensaje);
    }
  };

  const handleConfirmAction = async () => {
    if (!confirmAction) return;
    setActionLoading(true);
    try {
      if (confirmAction.tipo === 'desactivar') {
        const res = await window.api.maestros.productos.cambiarEstado({
          id: confirmAction.producto.id,
          activo: false
        });
        if (res.ok) {
          toast.success(
            'Producto desactivado',
            `${confirmAction.producto.sku} dejará de aparecer en nuevos movimientos.`
          );
          setConfirmAction(null);
          void cargarProductos();
        } else {
          toast.error('No se pudo desactivar', res.error.mensaje);
        }
      } else {
        const res = await window.api.maestros.productos.eliminar({
          id: confirmAction.producto.id
        });
        if (res.ok) {
          toast.success(
            'Producto eliminado',
            `${confirmAction.producto.sku} fue eliminado del catálogo.`
          );
          setConfirmAction(null);
          void cargarProductos();
        } else {
          toast.error('No se pudo eliminar', res.error.mensaje);
        }
      }
    } finally {
      setActionLoading(false);
    }
  };

  const renderStockBadge = (prod: ProductoListadoDTO) => {
    const stock = Number(prod.stockGlobal);
    const min = Number(prod.stockMin);
    if (stock <= 0) {
      return <StatusBadge variant="danger">Agotado</StatusBadge>;
    }
    if (stock <= min) {
      return <StatusBadge variant="warning">Reorden</StatusBadge>;
    }
    return <StatusBadge variant="success">Normal</StatusBadge>;
  };

  return (
    <div className="space-y-4">
      {/* Barra de herramientas */}
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3.5 shadow-sm">
        <div className="flex flex-wrap items-end gap-3 flex-1 min-w-[260px]">
          <Input
            label="Buscar producto"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="SKU, código de barras o nombre..."
            leftIcon={<Search className="h-4 w-4" />}
            containerClassName="w-full sm:w-72"
          />
          <Select
            label="Categoría"
            value={idCategoriaFiltro}
            onChange={(e) => setIdCategoriaFiltro(e.target.value)}
            options={categoriaFiltroOptions}
            containerClassName="w-full sm:w-56"
          />
          <Select
            label="Estado"
            value={estadoFiltro}
            onChange={(e) => setEstadoFiltro(e.target.value as EstadoFiltro)}
            options={[
              { value: 'activos', label: 'Activos' },
              { value: 'inactivos', label: 'Inactivos' },
              { value: 'todos', label: 'Todos' }
            ]}
            containerClassName="w-full sm:w-36"
          />
          {hayFiltrosActivos ? (
            <Button variant="secondary" size="md" onClick={limpiarFiltros}>
              Limpiar filtros
            </Button>
          ) : null}
        </div>

        <Button leftIcon={<Plus className="h-4 w-4" />} onClick={abrirNuevo}>
          Nuevo Producto
        </Button>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      ) : null}

      {/* Tabla de productos */}
      {loading ? (
        <TableSkeleton rows={8} columns={9} />
      ) : productos.length === 0 ? (
        hayFiltrosActivos ? (
          <EmptyState
            icon={<Search className="h-6 w-6 text-slate-400" />}
            title="No se encontraron productos con los filtros aplicados"
            description="Ajusta el término de búsqueda, la categoría o el filtro de estado."
            action={
              <Button variant="secondary" size="sm" onClick={limpiarFiltros}>
                Limpiar filtros
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={<Package className="h-6 w-6 text-slate-400" />}
            title="No hay productos registrados"
            description="Crea el primer producto de tu catálogo maestro para comenzar a registrar movimientos."
            action={
              <Button leftIcon={<Plus className="h-4 w-4" />} onClick={abrirNuevo}>
                Crear primer producto
              </Button>
            }
          />
        )
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
          <table className="w-full border-collapse text-left">
            <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50">
              <tr className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 pl-3 pr-2 w-12">Foto</th>
                <th className="py-2.5 px-3">SKU</th>
                <th className="py-2.5 px-3">Nombre / Marca</th>
                <th className="py-2.5 px-3">Categoría</th>
                <th className="py-2.5 px-3 text-center">Unidad</th>
                <th className="py-2.5 px-3 text-right">Stock Global</th>
                <th className="py-2.5 px-3 text-right">Costo Prom.</th>
                <th className="py-2.5 px-3 text-right">Precio Venta</th>
                <th className="py-2.5 px-3 text-center">Estado</th>
                <th className="py-2.5 px-3 text-center">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm text-slate-800">
              {productos.map((prod) => {
                const puedeEliminarFisico =
                  !prod.tieneMovimientos && Number(prod.stockGlobal) === 0;
                return (
                  <tr
                    key={prod.id}
                    className={`transition-colors hover:bg-slate-50/80 ${!prod.activo ? 'bg-slate-50/40 text-slate-500' : ''}`}
                  >
                    <td className="py-2 pl-3 pr-2">
                      <div className="flex h-8 w-8 items-center justify-center overflow-hidden rounded border border-slate-200 bg-slate-50">
                        {prod.imagenPath ? (
                          <img
                            src={`app-media://${prod.imagenPath}`}
                            alt={prod.nombre}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Package className="h-4 w-4 text-slate-300" />
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-xs font-medium text-slate-900">
                      <div>{prod.sku}</div>
                      {prod.codigoBarras ? (
                        <div className="text-[11px] font-normal text-slate-400">
                          {prod.codigoBarras}
                        </div>
                      ) : null}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-medium text-slate-900">{prod.nombre}</div>
                      {prod.marca ? (
                        <div className="text-xs text-slate-500">{prod.marca}</div>
                      ) : null}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-600">{prod.categoriaNombre}</td>
                    <td className="py-2.5 px-3 text-center">
                      <span className="inline-block rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-700">
                        {prod.unidadAbreviatura}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">
                      <div className="flex items-center justify-end gap-2">
                        <span className="font-semibold text-slate-900">
                          {formatQuantity(prod.stockGlobal, prod.permiteDecimales)}
                        </span>
                        {renderStockBadge(prod)}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-slate-700">
                      {formatCurrency(prod.costoPromedio)}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums font-medium text-slate-900">
                      {formatCurrency(prod.precioVenta)}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <StatusBadge variant={prod.activo ? 'success' : 'neutral'}>
                        {prod.activo ? 'Activo' : 'Inactivo'}
                      </StatusBadge>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center justify-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          title="Editar producto"
                          onClick={() => abrirEditar(prod)}
                          className="px-2"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        {onVerKardex ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            title="Consultar Kardex"
                            onClick={() => onVerKardex(prod.id)}
                            className="px-2 text-blue-600 hover:bg-blue-50 hover:text-blue-700"
                          >
                            <BookOpen className="h-3.5 w-3.5" />
                          </Button>
                        ) : null}
                        {prod.activo ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            title="Desactivar producto"
                            onClick={() =>
                              setConfirmAction({ tipo: 'desactivar', producto: prod })
                            }
                            className="px-2 text-amber-700 hover:bg-amber-50 hover:text-amber-800"
                          >
                            <Power className="h-3.5 w-3.5" />
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            title="Reactivar producto"
                            onClick={() => void handleReactivar(prod)}
                            className="px-2 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        {puedeEliminarFisico ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            title="Eliminar producto (sin historial)"
                            onClick={() =>
                              setConfirmAction({ tipo: 'eliminar', producto: prod })
                            }
                            className="px-2 text-red-600 hover:bg-red-50 hover:text-red-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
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
      )}

      <ProductoFormModal
        open={modalOpen}
        producto={productoEditando}
        categorias={categorias}
        unidades={unidades}
        onClose={() => {
          setModalOpen(false);
          setProductoEditando(null);
        }}
        onSaved={handleSaved}
        onCategoriaCreated={(nueva) => {
          setCategorias((prev) => [...prev, nueva]);
        }}
        onIrACategorias={
          onIrACategorias
            ? () => {
                setModalOpen(false);
                setProductoEditando(null);
                onIrACategorias();
              }
            : undefined
        }
      />

      <ConfirmDialog
        open={confirmAction !== null}
        onClose={() => setConfirmAction(null)}
        onConfirm={handleConfirmAction}
        loading={actionLoading}
        variant={confirmAction?.tipo === 'eliminar' ? 'danger' : 'warning'}
        title={
          confirmAction?.tipo === 'eliminar'
            ? `Eliminar producto ${confirmAction.producto.sku}`
            : `Desactivar producto ${confirmAction?.producto.sku ?? ''}`
        }
        description={
          confirmAction?.tipo === 'eliminar'
            ? `¿Desea eliminar permanentemente "${confirmAction.producto.nombre}"? Esta acción solo está disponible porque el producto no tiene movimientos ni existencias.`
            : confirmAction?.producto.tieneMovimientos
              ? 'Este producto tiene historial y no se eliminará físicamente. Al desactivarlo dejará de aparecer en nuevos movimientos, conservando intacto su Kardex.'
              : `Al desactivar "${confirmAction?.producto.nombre ?? ''}" dejará de estar disponible para nuevos movimientos.`
        }
        confirmLabel={confirmAction?.tipo === 'eliminar' ? 'Eliminar' : 'Desactivar'}
      />
    </div>
  );
}
