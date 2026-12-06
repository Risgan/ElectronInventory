import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ExternalLink, ImagePlus, Info, Lock, Package, Plus, Trash2 } from 'lucide-react';
import type {
  CategoriaDTO,
  ProductoListadoDTO,
  UnidadMedidaDTO
} from '@shared/types/maestros.types';
import type { AppError } from '@shared/types/ipc.types';
import { Button, Input, Modal, Select } from '../../components/ui';
import { useConfig } from '../../context/ConfigContext';

export interface ProductoFormModalProps {
  open: boolean;
  producto: ProductoListadoDTO | null;
  categorias: CategoriaDTO[];
  unidades: UnidadMedidaDTO[];
  onClose: () => void;
  onSaved: (producto: ProductoListadoDTO, isEdit: boolean) => void;
  onCategoriaCreated?: (categoria: CategoriaDTO) => void;
  onIrACategorias?: () => void;
}

interface FormState {
  sku: string;
  codigoBarras: string;
  nombre: string;
  marca: string;
  descripcion: string;
  idCategoria: string;
  idUnidad: string;
  stockMin: string;
  stockMax: string;
  costoPromedio: string;
  precioVenta: string;
  imagenPath: string | null;
}

const EMPTY_FORM: FormState = {
  sku: '',
  codigoBarras: '',
  nombre: '',
  marca: '',
  descripcion: '',
  idCategoria: '',
  idUnidad: '',
  stockMin: '0',
  stockMax: '0',
  costoPromedio: '0',
  precioVenta: '0',
  imagenPath: null
};

export function ProductoFormModal({
  open,
  producto,
  categorias,
  unidades,
  onClose,
  onSaved,
  onCategoriaCreated,
  onIrACategorias
}: ProductoFormModalProps) {
  const { config, formatQuantity } = useConfig();
  const isEdit = Boolean(producto);
  const costoBloqueado = Boolean(producto?.tieneMovimientos);

  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [selectingImage, setSelectingImage] = useState(false);

  // Creación rápida de categoría sin salir del formulario
  const [creandoCatOpen, setCreandoCatOpen] = useState(false);
  const [nuevaCatNombre, setNuevaCatNombre] = useState('');
  const [nuevaCatError, setNuevaCatError] = useState<string | null>(null);
  const [savingCat, setSavingCat] = useState(false);

  // Construir opciones de categoría agrupadas (Categoría raíz -> Subcategoría)
  const categoriaOptions = useMemo(() => {
    const visibles = categorias.filter(
      (c) => c.activa || (producto !== null && c.id === producto.idCategoria)
    );
    const raices = visibles.filter((c) => c.idPadre === null);
    const hijasPorPadre = new Map<number, CategoriaDTO[]>();

    for (const cat of visibles) {
      if (cat.idPadre !== null) {
        const list = hijasPorPadre.get(cat.idPadre) ?? [];
        list.push(cat);
        hijasPorPadre.set(cat.idPadre, list);
      }
    }

    const opts: Array<{ value: string; label: string }> = [];
    for (const raiz of raices) {
      opts.push({
        value: String(raiz.id),
        label: raiz.activa ? raiz.nombre : `${raiz.nombre} (Inactiva)`
      });
      const hijas = hijasPorPadre.get(raiz.id) ?? [];
      for (const hija of hijas) {
        opts.push({
          value: String(hija.id),
          label: `↳ ${raiz.nombre} / ${hija.nombre}${hija.activa ? '' : ' (Inactiva)'}`
        });
      }
    }

    // Subcategorías huérfanas (si el padre estaba inactivo y no se incluyó)
    for (const cat of visibles) {
      if (cat.idPadre !== null && !opts.some((o) => o.value === String(cat.id))) {
        opts.push({
          value: String(cat.id),
          label: `${cat.nombrePadre ?? 'Categoría'} / ${cat.nombre}`
        });
      }
    }

    return opts;
  }, [categorias, producto]);

  const unidadOptions = useMemo(
    () =>
      unidades
        .filter((u) => u.activa || (producto !== null && u.id === producto.idUnidad))
        .map((u) => ({
          value: String(u.id),
          label: `${u.nombre} (${u.abreviatura})${u.permiteDecimales ? ' · Decimales' : ' · Enteros'}${u.activa ? '' : ' (Inactiva)'}`
        })),
    [unidades, producto]
  );

  useEffect(() => {
    if (!open) {
      return;
    }
    setFieldErrors({});
    setGeneralError(null);
    setCreandoCatOpen(false);
    setNuevaCatNombre('');
    setNuevaCatError(null);
    if (producto) {
      setForm({
        sku: producto.sku,
        codigoBarras: producto.codigoBarras ?? '',
        nombre: producto.nombre,
        marca: producto.marca ?? '',
        descripcion: producto.descripcion ?? '',
        idCategoria: String(producto.idCategoria),
        idUnidad: String(producto.idUnidad),
        stockMin: producto.stockMin,
        stockMax: producto.stockMax,
        costoPromedio: producto.costoPromedio,
        precioVenta: producto.precioVenta,
        imagenPath: producto.imagenPath
      });
    } else {
      const defaultCat = categoriaOptions[0]?.value ?? '';
      const defaultUni = unidadOptions[0]?.value ?? '';
      setForm({
        ...EMPTY_FORM,
        idCategoria: defaultCat,
        idUnidad: defaultUni
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, producto]);

  const handleCrearCategoriaRapida = async () => {
    const nombreLimpio = nuevaCatNombre.trim();
    if (!nombreLimpio) {
      setNuevaCatError('Escribe un nombre para la categoría.');
      return;
    }
    setSavingCat(true);
    setNuevaCatError(null);
    try {
      const res = await window.api.maestros.categorias.crear({
        nombre: nombreLimpio,
        idPadre: null
      });
      if (!res.ok) {
        setNuevaCatError(res.error.mensaje);
        return;
      }
      onCategoriaCreated?.(res.data);
      updateField('idCategoria', String(res.data.id));
      setNuevaCatNombre('');
      setCreandoCatOpen(false);
    } catch {
      setNuevaCatError('No fue posible crear la categoría.');
    } finally {
      setSavingCat(false);
    }
  };

  const updateField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleSeleccionarImagen = async () => {
    setSelectingImage(true);
    try {
      const res = await window.api.maestros.productos.seleccionarImagen();
      if (res.ok && res.data) {
        updateField('imagenPath', res.data.rutaRelativa);
      } else if (!res.ok) {
        setGeneralError(res.error.mensaje);
      }
    } catch {
      setGeneralError('No fue posible seleccionar la imagen.');
    } finally {
      setSelectingImage(false);
    }
  };

  const applyServerError = (error: AppError) => {
    setGeneralError(error.mensaje);
    if (error.detalles && error.detalles.length > 0) {
      const nextErrors: Record<string, string> = {};
      for (const det of error.detalles) {
        if (det.campo) {
          nextErrors[det.campo] = det.mensaje;
        }
      }
      setFieldErrors(nextErrors);
    }
  };

  const validateClient = (): boolean => {
    const errors: Record<string, string> = {};

    if (!form.sku.trim()) {
      errors.sku = 'El SKU es obligatorio.';
    }
    if (!form.nombre.trim()) {
      errors.nombre = 'El nombre del producto es obligatorio.';
    }
    if (!form.idCategoria) {
      errors.idCategoria = 'Seleccione una categoría.';
    }
    if (!form.idUnidad) {
      errors.idUnidad = 'Seleccione una unidad de medida.';
    }

    const numRegex = /^\d+(\.\d{1,6})?$/;
    if (!numRegex.test(form.stockMin.trim())) {
      errors.stockMin = 'Ingrese un valor numérico mayor o igual a 0.';
    }
    if (!numRegex.test(form.stockMax.trim())) {
      errors.stockMax = 'Ingrese un valor numérico mayor o igual a 0.';
    } else if (
      numRegex.test(form.stockMin.trim()) &&
      Number(form.stockMax) > 0 &&
      Number(form.stockMax) < Number(form.stockMin)
    ) {
      errors.stockMax = 'El stock máximo debe ser 0 o mayor o igual al stock mínimo.';
    }

    if (!costoBloqueado && !numRegex.test(form.costoPromedio.trim())) {
      errors.costoPromedio = 'Ingrese un costo numérico mayor o igual a 0.';
    }
    if (!numRegex.test(form.precioVenta.trim())) {
      errors.precioVenta = 'Ingrese un precio numérico mayor o igual a 0.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setGeneralError(null);
    if (!validateClient()) {
      return;
    }

    setSaving(true);
    try {
      const payloadBase = {
        sku: form.sku.trim(),
        codigoBarras: form.codigoBarras.trim() || null,
        nombre: form.nombre.trim(),
        marca: form.marca.trim() || null,
        descripcion: form.descripcion.trim() || null,
        imagenPath: form.imagenPath,
        idCategoria: Number(form.idCategoria),
        idUnidad: Number(form.idUnidad),
        stockMin: form.stockMin.trim(),
        stockMax: form.stockMax.trim(),
        costoPromedio: costoBloqueado ? undefined : form.costoPromedio.trim(),
        precioVenta: form.precioVenta.trim()
      };

      const res = producto
        ? await window.api.maestros.productos.actualizar({
            id: producto.id,
            ...payloadBase
          })
        : await window.api.maestros.productos.crear(payloadBase);

      if (res.ok) {
        onSaved(res.data, isEdit);
      } else {
        applyServerError(res.error);
      }
    } catch {
      setGeneralError('Ocurrió un error al guardar el producto.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={saving ? () => undefined : onClose}
      title={isEdit ? `Editar Producto — ${producto?.sku}` : 'Nuevo Producto'}
      description={
        isEdit
          ? 'Actualice los datos maestros del producto. El stock solo cambia mediante movimientos.'
          : 'Registre un nuevo producto en el catálogo maestro.'
      }
      size="lg"
      closeOnBackdrop={!saving}
      closeOnEsc={!saving}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button
            type="submit"
            form="producto-form"
            loading={saving}
            loadingText="Guardando..."
          >
            {isEdit ? 'Guardar Cambios' : 'Crear Producto'}
          </Button>
        </>
      }
    >
      <form id="producto-form" onSubmit={handleSubmit} className="space-y-4">
        {generalError ? (
          <div
            role="alert"
            className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
          >
            {generalError}
          </div>
        ) : null}

        {isEdit && producto ? (
          <div className="flex items-center justify-between gap-3 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <Info className="h-4 w-4 shrink-0 text-blue-600" />
              <span>El stock se calcula exclusivamente desde Movimientos.</span>
            </div>
            <span className="font-semibold text-slate-900 tabular-nums">
              Stock global actual: {formatQuantity(producto.stockGlobal, producto.permiteDecimales)}{' '}
              {producto.unidadAbreviatura}
            </span>
          </div>
        ) : null}

        {/* Fotografía + Identificación principal */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[120px_1fr]">
          <div className="flex flex-col items-center gap-2">
            <div className="flex h-28 w-28 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
              {form.imagenPath ? (
                <img
                  src={`app-media://${form.imagenPath}`}
                  alt="Vista previa del producto"
                  className="h-full w-full object-cover"
                />
              ) : (
                <Package className="h-9 w-9 text-slate-300" />
              )}
            </div>
            <div className="flex items-center gap-1">
              <Button
                variant="secondary"
                size="sm"
                loading={selectingImage}
                onClick={() => void handleSeleccionarImagen()}
                leftIcon={<ImagePlus className="h-3.5 w-3.5" />}
              >
                {form.imagenPath ? 'Cambiar' : 'Foto'}
              </Button>
              {form.imagenPath ? (
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label="Quitar fotografía"
                  onClick={() => updateField('imagenPath', null)}
                  className="px-1.5 text-red-600 hover:bg-red-50 hover:text-red-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="SKU"
              required
              value={form.sku}
              onChange={(e) => updateField('sku', e.target.value)}
              error={fieldErrors.sku}
              placeholder="Ej. P-001"
              className="font-mono"
            />
            <Input
              label="Código de barras"
              value={form.codigoBarras}
              onChange={(e) => updateField('codigoBarras', e.target.value)}
              error={fieldErrors.codigoBarras}
              placeholder="Opcional (EAN/UPC)"
              className="font-mono"
            />
            <Input
              label="Nombre del producto"
              required
              value={form.nombre}
              onChange={(e) => updateField('nombre', e.target.value)}
              error={fieldErrors.nombre}
              placeholder="Descripción corta comercial"
              containerClassName="sm:col-span-2"
            />
          </div>
        </div>

        {/* Clasificación */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Select
              label="Categoría"
              required
              value={form.idCategoria}
              onChange={(e) => updateField('idCategoria', e.target.value)}
              error={fieldErrors.idCategoria}
              options={categoriaOptions}
              placeholder={
                categoriaOptions.length === 0
                  ? 'Sin categorías creadas...'
                  : 'Seleccionar categoría...'
              }
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  setCreandoCatOpen((prev) => !prev);
                  setNuevaCatError(null);
                }}
                className="inline-flex items-center gap-1 font-medium text-blue-600 hover:text-blue-700"
              >
                <Plus className="h-3.5 w-3.5" />
                {creandoCatOpen ? 'Cancelar' : 'Nueva categoría'}
              </button>
              {onIrACategorias ? (
                <button
                  type="button"
                  onClick={onIrACategorias}
                  className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-700"
                >
                  <span>Ir a Categorías</span>
                  <ExternalLink className="h-3 w-3" />
                </button>
              ) : null}
            </div>
          </div>
          <Select
            label="Unidad de medida"
            required
            value={form.idUnidad}
            onChange={(e) => updateField('idUnidad', e.target.value)}
            error={fieldErrors.idUnidad}
            options={unidadOptions}
            placeholder="Seleccionar unidad..."
          />
          <Input
            label="Marca"
            value={form.marca}
            onChange={(e) => updateField('marca', e.target.value)}
            error={fieldErrors.marca}
            placeholder="Opcional"
          />
        </div>

        {/* Panel rápido para crear categoría sin salir del producto */}
        {creandoCatOpen ? (
          <div className="rounded-md border border-blue-200 bg-blue-50/60 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-blue-900">
                Crear categoría rápida
              </span>
              <span className="text-[11px] text-blue-700">
                Se seleccionará automáticamente al guardarla
              </span>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
              <div className="flex-1">
                <Input
                  value={nuevaCatNombre}
                  onChange={(e) => {
                    setNuevaCatNombre(e.target.value);
                    if (nuevaCatError) setNuevaCatError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleCrearCategoriaRapida();
                    }
                  }}
                  placeholder="Ej. Ferretería, Bebidas, Papelería, General..."
                  error={nuevaCatError ?? undefined}
                  autoFocus
                />
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  loading={savingCat}
                  loadingText="Creando..."
                  onClick={() => void handleCrearCategoriaRapida()}
                >
                  Crear categoría
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={savingCat}
                  onClick={() => {
                    setCreandoCatOpen(false);
                    setNuevaCatError(null);
                  }}
                >
                  Cerrar
                </Button>
              </div>
            </div>
          </div>
        ) : categoriaOptions.length === 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            <span>
              Aún no tienes categorías creadas. Crea una aquí mismo para poder guardar tu primer producto.
            </span>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => setCreandoCatOpen(true)}
            >
              Crear primera categoría
            </Button>
          </div>
        ) : null}

        {/* Límites y Valores */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Input
            label="Stock mínimo"
            required
            type="text"
            inputMode="decimal"
            value={form.stockMin}
            onChange={(e) => updateField('stockMin', e.target.value)}
            error={fieldErrors.stockMin}
            className="text-right tabular-nums"
          />
          <Input
            label="Stock máximo"
            required
            type="text"
            inputMode="decimal"
            value={form.stockMax}
            onChange={(e) => updateField('stockMax', e.target.value)}
            error={fieldErrors.stockMax}
            helperText="0 = sin tope"
            className="text-right tabular-nums"
          />
          <Input
            label={`Costo promedio (${config.monedaSimbolo})`}
            required
            type="text"
            inputMode="decimal"
            value={form.costoPromedio}
            onChange={(e) => updateField('costoPromedio', e.target.value)}
            readOnly={costoBloqueado}
            error={fieldErrors.costoPromedio}
            helperText={
              costoBloqueado
                ? 'Calculado automáticamente por Costo Promedio Ponderado.'
                : 'Editable solo antes del primer movimiento.'
            }
            rightElement={
              costoBloqueado ? (
                <span title="Calculado automáticamente por Costo Promedio Ponderado">
                  <Lock className="h-3.5 w-3.5 text-slate-400" />
                </span>
              ) : undefined
            }
            className="text-right tabular-nums"
          />
          <Input
            label={`Precio de venta (${config.monedaSimbolo})`}
            required
            type="text"
            inputMode="decimal"
            value={form.precioVenta}
            onChange={(e) => updateField('precioVenta', e.target.value)}
            error={fieldErrors.precioVenta}
            className="text-right tabular-nums"
          />
        </div>

        {/* Descripción */}
        <div className="flex flex-col">
          <label className="mb-1 text-xs font-medium text-slate-700">Descripción</label>
          <textarea
            rows={2}
            value={form.descripcion}
            onChange={(e) => updateField('descripcion', e.target.value)}
            placeholder="Especificaciones adicionales del producto (opcional)..."
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition-colors focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 resize-none"
          />
        </div>
      </form>
    </Modal>
  );
}
