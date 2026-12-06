import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CornerDownRight,
  FolderTree,
  Pencil,
  Plus,
  Power,
  RotateCcw,
  Ruler,
  Trash2
} from 'lucide-react';
import type { CategoriaDTO, UnidadMedidaDTO } from '@shared/types/maestros.types';
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  ConfirmDialog,
  EmptyState,
  Input,
  Modal,
  Select,
  StatusBadge,
  TableSkeleton,
  useToast
} from '../../components/ui';

export function CategoriasUnidadesTab() {
  const toast = useToast();

  const [categorias, setCategorias] = useState<CategoriaDTO[]>([]);
  const [unidades, setUnidades] = useState<UnidadMedidaDTO[]>([]);
  const [loading, setLoading] = useState(true);

  // Modal Categoría
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [catEditando, setCatEditando] = useState<CategoriaDTO | null>(null);
  const [catNombre, setCatNombre] = useState('');
  const [catIdPadre, setCatIdPadre] = useState('');
  const [catError, setCatError] = useState<string | null>(null);
  const [catSaving, setCatSaving] = useState(false);

  // Modal Unidad
  const [uniModalOpen, setUniModalOpen] = useState(false);
  const [uniEditando, setUniEditando] = useState<UnidadMedidaDTO | null>(null);
  const [uniNombre, setUniNombre] = useState('');
  const [uniAbreviatura, setUniAbreviatura] = useState('');
  const [uniPermiteDecimales, setUniPermiteDecimales] = useState(false);
  const [uniError, setUniError] = useState<string | null>(null);
  const [uniSaving, setUniSaving] = useState(false);

  // Confirmación eliminar
  const [confirmEliminar, setConfirmEliminar] = useState<
    | { entidad: 'categoria'; item: CategoriaDTO }
    | { entidad: 'unidad'; item: UnidadMedidaDTO }
    | null
  >(null);
  const [deleting, setDeleting] = useState(false);

  const cargarTodo = useCallback(async () => {
    setLoading(true);
    try {
      const [catRes, uniRes] = await Promise.all([
        window.api.maestros.categorias.listar(),
        window.api.maestros.unidades.listar()
      ]);
      if (catRes.ok) setCategorias(catRes.data);
      if (uniRes.ok) setUnidades(uniRes.data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void cargarTodo();
  }, [cargarTodo]);

  // Árbol de 2 niveles: raíces con sus subcategorías
  const arbolCategorias = useMemo(() => {
    const raices = categorias.filter((c) => c.idPadre === null);
    const hijasMap = new Map<number, CategoriaDTO[]>();
    for (const c of categorias) {
      if (c.idPadre !== null) {
        const list = hijasMap.get(c.idPadre) ?? [];
        list.push(c);
        hijasMap.set(c.idPadre, list);
      }
    }
    return raices.map((raiz) => ({
      raiz,
      subcategorias: hijasMap.get(raiz.id) ?? []
    }));
  }, [categorias]);

  // Solo categorías raíz activas pueden ser padre (impide 3er nivel)
  const padresDisponibles = useMemo(() => {
    const opts = [{ value: '', label: 'Ninguna (Categoría raíz)' }];
    for (const c of categorias) {
      if (c.idPadre === null && c.activa && c.id !== catEditando?.id) {
        opts.push({ value: String(c.id), label: c.nombre });
      }
    }
    return opts;
  }, [categorias, catEditando]);

  // --- Handlers Categorías ---
  const abrirNuevaCategoria = (idPadreDefault?: number) => {
    setCatEditando(null);
    setCatNombre('');
    setCatIdPadre(idPadreDefault ? String(idPadreDefault) : '');
    setCatError(null);
    setCatModalOpen(true);
  };

  const abrirEditarCategoria = (cat: CategoriaDTO) => {
    setCatEditando(cat);
    setCatNombre(cat.nombre);
    setCatIdPadre(cat.idPadre ? String(cat.idPadre) : '');
    setCatError(null);
    setCatModalOpen(true);
  };

  const guardarCategoria = async (e: FormEvent) => {
    e.preventDefault();
    setCatError(null);
    if (!catNombre.trim()) {
      setCatError('El nombre de la categoría es obligatorio.');
      return;
    }

    setCatSaving(true);
    try {
      const idPadre = catIdPadre ? Number(catIdPadre) : null;
      const res = catEditando
        ? await window.api.maestros.categorias.actualizar({
            id: catEditando.id,
            nombre: catNombre.trim(),
            idPadre
          })
        : await window.api.maestros.categorias.crear({
            nombre: catNombre.trim(),
            idPadre
          });

      if (res.ok) {
        setCatModalOpen(false);
        toast.success(catEditando ? 'Categoría actualizada' : 'Categoría creada', res.data.nombre);
        void cargarTodo();
      } else {
        setCatError(res.error.mensaje);
      }
    } finally {
      setCatSaving(false);
    }
  };

  const toggleEstadoCategoria = async (cat: CategoriaDTO) => {
    const res = await window.api.maestros.categorias.cambiarEstado({
      id: cat.id,
      activa: !cat.activa
    });
    if (res.ok) {
      toast.success(
        res.data.activa ? 'Categoría activada' : 'Categoría desactivada',
        res.data.nombre
      );
      void cargarTodo();
    } else {
      toast.error('Error al cambiar estado', res.error.mensaje);
    }
  };

  // --- Handlers Unidades ---
  const abrirNuevaUnidad = () => {
    setUniEditando(null);
    setUniNombre('');
    setUniAbreviatura('');
    setUniPermiteDecimales(false);
    setUniError(null);
    setUniModalOpen(true);
  };

  const abrirEditarUnidad = (uni: UnidadMedidaDTO) => {
    setUniEditando(uni);
    setUniNombre(uni.nombre);
    setUniAbreviatura(uni.abreviatura);
    setUniPermiteDecimales(uni.permiteDecimales);
    setUniError(null);
    setUniModalOpen(true);
  };

  const guardarUnidad = async (e: FormEvent) => {
    e.preventDefault();
    setUniError(null);
    if (!uniNombre.trim() || !uniAbreviatura.trim()) {
      setUniError('El nombre y la abreviatura son obligatorios.');
      return;
    }

    setUniSaving(true);
    try {
      const res = uniEditando
        ? await window.api.maestros.unidades.actualizar({
            id: uniEditando.id,
            nombre: uniNombre.trim(),
            abreviatura: uniAbreviatura.trim(),
            permiteDecimales: uniPermiteDecimales
          })
        : await window.api.maestros.unidades.crear({
            nombre: uniNombre.trim(),
            abreviatura: uniAbreviatura.trim(),
            permiteDecimales: uniPermiteDecimales
          });

      if (res.ok) {
        setUniModalOpen(false);
        toast.success(
          uniEditando ? 'Unidad actualizada' : 'Unidad creada',
          `${res.data.nombre} (${res.data.abreviatura})`
        );
        void cargarTodo();
      } else {
        setUniError(res.error.mensaje);
      }
    } finally {
      setUniSaving(false);
    }
  };

  const toggleEstadoUnidad = async (uni: UnidadMedidaDTO) => {
    const res = await window.api.maestros.unidades.cambiarEstado({
      id: uni.id,
      activa: !uni.activa
    });
    if (res.ok) {
      toast.success(res.data.activa ? 'Unidad activada' : 'Unidad desactivada', res.data.nombre);
      void cargarTodo();
    } else {
      toast.error('Error al cambiar estado', res.error.mensaje);
    }
  };

  const ejecutarEliminar = async () => {
    if (!confirmEliminar) return;
    setDeleting(true);
    try {
      const res =
        confirmEliminar.entidad === 'categoria'
          ? await window.api.maestros.categorias.eliminar({ id: confirmEliminar.item.id })
          : await window.api.maestros.unidades.eliminar({ id: confirmEliminar.item.id });

      if (res.ok) {
        toast.success(
          confirmEliminar.entidad === 'categoria' ? 'Categoría eliminada' : 'Unidad eliminada',
          confirmEliminar.item.nombre
        );
        setConfirmEliminar(null);
        void cargarTodo();
      } else {
        toast.error('No se pudo eliminar', res.error.mensaje);
        setConfirmEliminar(null);
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {/* Columna izquierda: Categorías (2 niveles) */}
      <Card>
        <CardHeader
          title="Categorías y Subcategorías"
          subtitle="Jerarquía máxima de 2 niveles (Categoría raíz → Subcategoría)"
          action={
            <Button
              size="sm"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => abrirNuevaCategoria()}
            >
              Nueva Categoría
            </Button>
          }
        />
        <CardBody className="p-0">
          {loading ? (
            <div className="p-4">
              <TableSkeleton rows={5} columns={3} />
            </div>
          ) : arbolCategorias.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={<FolderTree className="h-6 w-6 text-slate-400" />}
                title="No hay categorías registradas"
                description="Crea categorías para organizar tu catálogo y filtrar reportes."
              />
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {arbolCategorias.map(({ raiz, subcategorias }) => (
                <div key={raiz.id}>
                  <div className="flex items-center justify-between gap-2 px-4 py-2.5 hover:bg-slate-50/80">
                    <div className="flex items-center gap-2 min-w-0">
                      <FolderTree className="h-4 w-4 shrink-0 text-slate-400" />
                      <span className="truncate text-sm font-medium text-slate-900">
                        {raiz.nombre}
                      </span>
                      <StatusBadge variant={raiz.activa ? 'success' : 'neutral'}>
                        {raiz.activa ? 'Activa' : 'Inactiva'}
                      </StatusBadge>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {raiz.activa ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          title="Agregar subcategoría"
                          onClick={() => abrirNuevaCategoria(raiz.id)}
                          className="px-2 text-blue-600 hover:bg-blue-50"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </Button>
                      ) : null}
                      <Button
                        variant="ghost"
                        size="sm"
                        title="Editar"
                        onClick={() => abrirEditarCategoria(raiz)}
                        className="px-2"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        title={raiz.activa ? 'Desactivar' : 'Reactivar'}
                        onClick={() => void toggleEstadoCategoria(raiz)}
                        className={`px-2 ${raiz.activa ? 'text-amber-700 hover:bg-amber-50' : 'text-emerald-700 hover:bg-emerald-50'}`}
                      >
                        {raiz.activa ? (
                          <Power className="h-3.5 w-3.5" />
                        ) : (
                          <RotateCcw className="h-3.5 w-3.5" />
                        )}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        title="Eliminar"
                        onClick={() => setConfirmEliminar({ entidad: 'categoria', item: raiz })}
                        className="px-2 text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>

                  {subcategorias.map((sub) => (
                    <div
                      key={sub.id}
                      className="flex items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/40 py-2 pl-9 pr-4 hover:bg-slate-50"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <CornerDownRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span className="truncate text-sm text-slate-700">{sub.nombre}</span>
                        <StatusBadge variant={sub.activa ? 'success' : 'neutral'}>
                          {sub.activa ? 'Activa' : 'Inactiva'}
                        </StatusBadge>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          variant="ghost"
                          size="sm"
                          title="Editar subcategoría"
                          onClick={() => abrirEditarCategoria(sub)}
                          className="px-2"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          title={sub.activa ? 'Desactivar' : 'Reactivar'}
                          onClick={() => void toggleEstadoCategoria(sub)}
                          className={`px-2 ${sub.activa ? 'text-amber-700 hover:bg-amber-50' : 'text-emerald-700 hover:bg-emerald-50'}`}
                        >
                          {sub.activa ? (
                            <Power className="h-3.5 w-3.5" />
                          ) : (
                            <RotateCcw className="h-3.5 w-3.5" />
                          )}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          title="Eliminar subcategoría"
                          onClick={() => setConfirmEliminar({ entidad: 'categoria', item: sub })}
                          className="px-2 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      {/* Columna derecha: Unidades de Medida */}
      <Card>
        <CardHeader
          title="Unidades de Medida"
          subtitle="Define si cada unidad admite cantidades enteras o decimales"
          action={
            <Button
              size="sm"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={abrirNuevaUnidad}
            >
              Nueva Unidad
            </Button>
          }
        />
        <CardBody className="p-0">
          {loading ? (
            <div className="p-4">
              <TableSkeleton rows={6} columns={5} />
            </div>
          ) : unidades.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={<Ruler className="h-6 w-6 text-slate-400" />}
                title="No hay unidades registradas"
                description="Registra unidades de medida como Unidad (UND) o Kilogramo (KG)."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead className="border-b border-slate-200 bg-slate-50">
                  <tr className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 px-3">Nombre</th>
                    <th className="py-2.5 px-3 text-center">Abrev.</th>
                    <th className="py-2.5 px-3 text-center">¿Decimales?</th>
                    <th className="py-2.5 px-3 text-center">Estado</th>
                    <th className="py-2.5 px-3 text-center">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm text-slate-800">
                  {unidades.map((uni) => (
                    <tr key={uni.id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-3 font-medium text-slate-900">{uni.nombre}</td>
                      <td className="py-2.5 px-3 text-center">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-700">
                          {uni.abreviatura}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center text-xs text-slate-600">
                        {uni.permiteDecimales ? 'Sí' : 'No'}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <StatusBadge variant={uni.activa ? 'success' : 'neutral'}>
                          {uni.activa ? 'Activa' : 'Inactiva'}
                        </StatusBadge>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center justify-center gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            title="Editar unidad"
                            onClick={() => abrirEditarUnidad(uni)}
                            className="px-2"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            title={uni.activa ? 'Desactivar' : 'Reactivar'}
                            onClick={() => void toggleEstadoUnidad(uni)}
                            className={`px-2 ${uni.activa ? 'text-amber-700 hover:bg-amber-50' : 'text-emerald-700 hover:bg-emerald-50'}`}
                          >
                            {uni.activa ? (
                              <Power className="h-3.5 w-3.5" />
                            ) : (
                              <RotateCcw className="h-3.5 w-3.5" />
                            )}
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            title="Eliminar unidad"
                            onClick={() => setConfirmEliminar({ entidad: 'unidad', item: uni })}
                            className="px-2 text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      {/* Modal Categoría */}
      <Modal
        open={catModalOpen}
        onClose={catSaving ? () => undefined : () => setCatModalOpen(false)}
        title={catEditando ? 'Editar Categoría' : 'Nueva Categoría'}
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setCatModalOpen(false)}
              disabled={catSaving}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              form="categoria-form"
              loading={catSaving}
              loadingText="Guardando..."
            >
              Guardar
            </Button>
          </>
        }
      >
        <form id="categoria-form" onSubmit={guardarCategoria} className="space-y-3.5">
          {catError ? (
            <div
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
            >
              {catError}
            </div>
          ) : null}
          <Input
            label="Nombre"
            required
            value={catNombre}
            onChange={(e) => setCatNombre(e.target.value)}
            placeholder="Ej. Ferretería, Tornillería..."
          />
          <Select
            label="Categoría padre (opcional)"
            value={catIdPadre}
            onChange={(e) => setCatIdPadre(e.target.value)}
            options={padresDisponibles}
            helperText="Solo se listan categorías raíz activas (máx. 2 niveles)."
          />
        </form>
      </Modal>

      {/* Modal Unidad */}
      <Modal
        open={uniModalOpen}
        onClose={uniSaving ? () => undefined : () => setUniModalOpen(false)}
        title={uniEditando ? 'Editar Unidad de Medida' : 'Nueva Unidad de Medida'}
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setUniModalOpen(false)}
              disabled={uniSaving}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              form="unidad-form"
              loading={uniSaving}
              loadingText="Guardando..."
            >
              Guardar
            </Button>
          </>
        }
      >
        <form id="unidad-form" onSubmit={guardarUnidad} className="space-y-3.5">
          {uniError ? (
            <div
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
            >
              {uniError}
            </div>
          ) : null}
          <Input
            label="Nombre"
            required
            value={uniNombre}
            onChange={(e) => setUniNombre(e.target.value)}
            placeholder="Ej. Kilogramo"
          />
          <Input
            label="Abreviatura"
            required
            value={uniAbreviatura}
            onChange={(e) => setUniAbreviatura(e.target.value)}
            placeholder="Ej. KG"
            className="font-mono uppercase"
          />
          <label className="flex cursor-pointer items-start gap-2.5 rounded-md border border-slate-200 bg-slate-50 p-3 select-none">
            <input
              type="checkbox"
              checked={uniPermiteDecimales}
              onChange={(e) => setUniPermiteDecimales(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500/30"
            />
            <div className="text-xs">
              <div className="font-medium text-slate-800">Permite cantidades decimales</div>
              <div className="text-slate-500">
                Si está desmarcado, las operaciones solo aceptarán números enteros.
              </div>
            </div>
          </label>
        </form>
      </Modal>

      <ConfirmDialog
        open={confirmEliminar !== null}
        onClose={() => setConfirmEliminar(null)}
        onConfirm={ejecutarEliminar}
        loading={deleting}
        variant="danger"
        title={
          confirmEliminar?.entidad === 'categoria'
            ? `Eliminar categoría "${confirmEliminar.item.nombre}"`
            : `Eliminar unidad "${confirmEliminar?.item.nombre ?? ''}"`
        }
        description="Esta acción eliminará el registro permanentemente si no tiene productos ni historial asociados. De lo contrario, deberá desactivarlo."
        confirmLabel="Eliminar"
      />
    </div>
  );
}
