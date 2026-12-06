import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Pencil, Plus, Power, RotateCcw, Star, Trash2, Warehouse } from 'lucide-react';
import type { BodegaDTO } from '@shared/types/maestros.types';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Input,
  Modal,
  StatusBadge,
  TableSkeleton,
  useToast
} from '../../components/ui';

export function BodegasTab() {
  const toast = useToast();

  const [bodegas, setBodegas] = useState<BodegaDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editando, setEditando] = useState<BodegaDTO | null>(null);
  const [nombre, setNombre] = useState('');
  const [ubicacion, setUbicacion] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [esPrincipal, setEsPrincipal] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [confirmAction, setConfirmAction] = useState<{
    tipo: 'desactivar' | 'eliminar';
    bodega: BodegaDTO;
  } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const cargarBodegas = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await window.api.maestros.bodegas.listar();
      if (res.ok) {
        setBodegas(res.data);
      } else {
        setError(res.error.mensaje);
      }
    } catch {
      setError('No fue posible cargar las bodegas.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void cargarBodegas();
  }, [cargarBodegas]);

  const totalActivas = useMemo(
    () => bodegas.filter((b) => b.activa).length,
    [bodegas]
  );

  const abrirNueva = () => {
    setEditando(null);
    setNombre('');
    setUbicacion('');
    setDescripcion('');
    setEsPrincipal(false);
    setFormError(null);
    setModalOpen(true);
  };

  const abrirEditar = (b: BodegaDTO) => {
    setEditando(b);
    setNombre(b.nombre);
    setUbicacion(b.ubicacion ?? '');
    setDescripcion(b.descripcion ?? '');
    setEsPrincipal(b.esPrincipal);
    setFormError(null);
    setModalOpen(true);
  };

  const handleGuardar = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!nombre.trim()) {
      setFormError('El nombre de la bodega es obligatorio.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        nombre: nombre.trim(),
        ubicacion: ubicacion.trim() || null,
        descripcion: descripcion.trim() || null,
        esPrincipal
      };

      const res = editando
        ? await window.api.maestros.bodegas.actualizar({ id: editando.id, ...payload })
        : await window.api.maestros.bodegas.crear(payload);

      if (res.ok) {
        setModalOpen(false);
        toast.success(editando ? 'Bodega actualizada' : 'Bodega creada', res.data.nombre);
        void cargarBodegas();
      } else {
        setFormError(res.error.mensaje);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleReactivar = async (b: BodegaDTO) => {
    const res = await window.api.maestros.bodegas.cambiarEstado({ id: b.id, activa: true });
    if (res.ok) {
      toast.success('Bodega reactivada', b.nombre);
      void cargarBodegas();
    } else {
      toast.error('Error al reactivar', res.error.mensaje);
    }
  };

  const ejecutarConfirm = async () => {
    if (!confirmAction) return;
    setActionLoading(true);
    try {
      if (confirmAction.tipo === 'desactivar') {
        const res = await window.api.maestros.bodegas.cambiarEstado({
          id: confirmAction.bodega.id,
          activa: false
        });
        if (res.ok) {
          toast.success('Bodega desactivada', confirmAction.bodega.nombre);
          setConfirmAction(null);
          void cargarBodegas();
        } else {
          toast.error('No se pudo desactivar', res.error.mensaje);
          setConfirmAction(null);
        }
      } else {
        const res = await window.api.maestros.bodegas.eliminar({
          id: confirmAction.bodega.id
        });
        if (res.ok) {
          toast.success('Bodega eliminada', confirmAction.bodega.nombre);
          setConfirmAction(null);
          void cargarBodegas();
        } else {
          toast.error('No se pudo eliminar', res.error.mensaje);
          setConfirmAction(null);
        }
      }
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3.5 shadow-sm">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Bodegas y Ubicaciones Físicas</h2>
          <p className="text-xs text-slate-500">
            Administra los almacenes donde se controla el stock. Siempre debe existir al menos una
            bodega activa.
          </p>
        </div>
        <Button leftIcon={<Plus className="h-4 w-4" />} onClick={abrirNueva}>
          Nueva Bodega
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

      {loading ? (
        <TableSkeleton rows={4} columns={6} />
      ) : bodegas.length === 0 ? (
        <EmptyState
          icon={<Warehouse className="h-6 w-6 text-slate-400" />}
          title="No hay bodegas registradas"
          action={
            <Button leftIcon={<Plus className="h-4 w-4" />} onClick={abrirNueva}>
              Crear primera bodega
            </Button>
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
          <table className="w-full border-collapse text-left">
            <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50">
              <tr className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-3">Nombre</th>
                <th className="py-2.5 px-3">Ubicación</th>
                <th className="py-2.5 px-3">Descripción</th>
                <th className="py-2.5 px-3 text-center">Principal</th>
                <th className="py-2.5 px-3 text-center">Estado</th>
                <th className="py-2.5 px-3 text-center">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm text-slate-800">
              {bodegas.map((b) => {
                const esUnicaActiva = b.activa && totalActivas <= 1;
                return (
                  <tr key={b.id} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-3 font-medium text-slate-900">{b.nombre}</td>
                    <td className="py-2.5 px-3 text-xs text-slate-600">{b.ubicacion ?? '—'}</td>
                    <td className="py-2.5 px-3 text-xs text-slate-600">{b.descripcion ?? '—'}</td>
                    <td className="py-2.5 px-3 text-center">
                      {b.esPrincipal ? (
                        <StatusBadge variant="info" dot={false}>
                          <Star className="h-3 w-3 fill-current" />
                          Principal
                        </StatusBadge>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <StatusBadge variant={b.activa ? 'success' : 'neutral'}>
                        {b.activa ? 'Activa' : 'Inactiva'}
                      </StatusBadge>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center justify-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          title="Editar bodega"
                          onClick={() => abrirEditar(b)}
                          className="px-2"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        {b.activa ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={esUnicaActiva}
                            title={
                              esUnicaActiva
                                ? 'Debe existir al menos una bodega activa'
                                : 'Desactivar bodega'
                            }
                            onClick={() => setConfirmAction({ tipo: 'desactivar', bodega: b })}
                            className="px-2 text-amber-700 hover:bg-amber-50"
                          >
                            <Power className="h-3.5 w-3.5" />
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            title="Reactivar bodega"
                            onClick={() => void handleReactivar(b)}
                            className="px-2 text-emerald-700 hover:bg-emerald-50"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={esUnicaActiva}
                          title={
                            esUnicaActiva
                              ? 'Debe existir al menos una bodega activa'
                              : 'Eliminar bodega (solo si no tiene historial ni stock)'
                          }
                          onClick={() => setConfirmAction({ tipo: 'eliminar', bodega: b })}
                          className="px-2 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={saving ? () => undefined : () => setModalOpen(false)}
        title={editando ? 'Editar Bodega' : 'Nueva Bodega'}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancelar
            </Button>
            <Button type="submit" form="bodega-form" loading={saving} loadingText="Guardando...">
              Guardar
            </Button>
          </>
        }
      >
        <form id="bodega-form" onSubmit={handleGuardar} className="space-y-3.5">
          {formError ? (
            <div
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
            >
              {formError}
            </div>
          ) : null}

          <Input
            label="Nombre"
            required
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Ej. Bodega Norte, Local Centro..."
          />
          <Input
            label="Ubicación"
            value={ubicacion}
            onChange={(e) => setUbicacion(e.target.value)}
            placeholder="Dirección o referencia física (opcional)"
          />
          <div className="flex flex-col">
            <label className="mb-1 text-xs font-medium text-slate-700">Descripción</label>
            <textarea
              rows={2}
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              placeholder="Notas adicionales (opcional)..."
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition-colors focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 resize-none"
            />
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-md border border-slate-200 bg-slate-50 p-3 select-none">
            <input
              type="checkbox"
              checked={esPrincipal}
              disabled={editando !== null && !editando.activa}
              onChange={(e) => setEsPrincipal(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500/30"
            />
            <div className="text-xs">
              <div className="font-medium text-slate-800">Marcar como bodega principal</div>
              <div className="text-slate-500">
                Se preseleccionará por defecto al registrar nuevas operaciones.
              </div>
            </div>
          </label>
        </form>
      </Modal>

      <ConfirmDialog
        open={confirmAction !== null}
        onClose={() => setConfirmAction(null)}
        onConfirm={ejecutarConfirm}
        loading={actionLoading}
        variant={confirmAction?.tipo === 'eliminar' ? 'danger' : 'warning'}
        title={
          confirmAction?.tipo === 'eliminar'
            ? `Eliminar bodega "${confirmAction.bodega.nombre}"`
            : `Desactivar bodega "${confirmAction?.bodega.nombre ?? ''}"`
        }
        description={
          confirmAction?.tipo === 'eliminar'
            ? 'La bodega se eliminará permanentemente solo si no tiene movimientos, tomas físicas ni existencias.'
            : 'Al desactivar esta bodega dejará de aparecer en nuevas operaciones, conservando su historial.'
        }
        confirmLabel={confirmAction?.tipo === 'eliminar' ? 'Eliminar' : 'Desactivar'}
      />
    </div>
  );
}
