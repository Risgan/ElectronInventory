import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Pencil, Plus, Power, RotateCcw, Search, Trash2, Users } from 'lucide-react';
import type { TipoTercero } from '@shared/constants/enums';
import type { TerceroDTO } from '@shared/types/maestros.types';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Input,
  Modal,
  Select,
  StatusBadge,
  TableSkeleton,
  useToast
} from '../../components/ui';

type EstadoFiltro = 'activos' | 'inactivos' | 'todos';

const TIPO_LABELS: Record<TipoTercero, string> = {
  PROVEEDOR: 'Proveedor',
  CLIENTE: 'Cliente',
  AMBOS: 'Ambos'
};

export function TercerosTab() {
  const toast = useToast();

  const [terceros, setTerceros] = useState<TerceroDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [busqueda, setBusqueda] = useState('');
  const [tipoFiltro, setTipoFiltro] = useState<string>('');
  const [estadoFiltro, setEstadoFiltro] = useState<EstadoFiltro>('activos');

  // Modal formulario
  const [modalOpen, setModalOpen] = useState(false);
  const [editando, setEditando] = useState<TerceroDTO | null>(null);
  const [tipo, setTipo] = useState<TipoTercero>('PROVEEDOR');
  const [documento, setDocumento] = useState('');
  const [nombre, setNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [email, setEmail] = useState('');
  const [direccion, setDireccion] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Confirmación
  const [confirmAction, setConfirmAction] = useState<{
    tipo: 'desactivar' | 'eliminar';
    tercero: TerceroDTO;
  } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const cargarTerceros = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const soloActivos =
        estadoFiltro === 'activos' ? true : estadoFiltro === 'inactivos' ? false : undefined;
      const res = await window.api.maestros.terceros.listar({
        busqueda: busqueda.trim() || undefined,
        tipo: (tipoFiltro || null) as TipoTercero | null,
        soloActivos
      });
      if (res.ok) {
        setTerceros(res.data);
      } else {
        setError(res.error.mensaje);
      }
    } catch {
      setError('No fue posible cargar el listado de terceros.');
    } finally {
      setLoading(false);
    }
  }, [busqueda, tipoFiltro, estadoFiltro]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void cargarTerceros();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [cargarTerceros]);

  const hayFiltros =
    busqueda.trim().length > 0 || tipoFiltro !== '' || estadoFiltro !== 'activos';

  const limpiarFiltros = () => {
    setBusqueda('');
    setTipoFiltro('');
    setEstadoFiltro('activos');
  };

  const abrirNuevo = () => {
    setEditando(null);
    setTipo('PROVEEDOR');
    setDocumento('');
    setNombre('');
    setTelefono('');
    setEmail('');
    setDireccion('');
    setFormError(null);
    setModalOpen(true);
  };

  const abrirEditar = (t: TerceroDTO) => {
    setEditando(t);
    setTipo(t.tipo);
    setDocumento(t.documento);
    setNombre(t.nombre);
    setTelefono(t.telefono ?? '');
    setEmail(t.email ?? '');
    setDireccion(t.direccion ?? '');
    setFormError(null);
    setModalOpen(true);
  };

  const handleGuardar = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!documento.trim() || !nombre.trim()) {
      setFormError('El documento y el nombre o razón social son obligatorios.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        tipo,
        documento: documento.trim(),
        nombre: nombre.trim(),
        telefono: telefono.trim() || null,
        email: email.trim() || null,
        direccion: direccion.trim() || null
      };

      const res = editando
        ? await window.api.maestros.terceros.actualizar({ id: editando.id, ...payload })
        : await window.api.maestros.terceros.crear(payload);

      if (res.ok) {
        setModalOpen(false);
        toast.success(
          editando ? 'Tercero actualizado' : 'Tercero creado',
          `${res.data.documento} — ${res.data.nombre}`
        );
        void cargarTerceros();
      } else {
        setFormError(res.error.mensaje);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleReactivar = async (t: TerceroDTO) => {
    const res = await window.api.maestros.terceros.cambiarEstado({ id: t.id, activo: true });
    if (res.ok) {
      toast.success('Tercero reactivado', t.nombre);
      void cargarTerceros();
    } else {
      toast.error('Error al reactivar', res.error.mensaje);
    }
  };

  const ejecutarConfirm = async () => {
    if (!confirmAction) return;
    setActionLoading(true);
    try {
      if (confirmAction.tipo === 'desactivar') {
        const res = await window.api.maestros.terceros.cambiarEstado({
          id: confirmAction.tercero.id,
          activo: false
        });
        if (res.ok) {
          toast.success('Tercero desactivado', confirmAction.tercero.nombre);
          setConfirmAction(null);
          void cargarTerceros();
        } else {
          toast.error('No se pudo desactivar', res.error.mensaje);
        }
      } else {
        const res = await window.api.maestros.terceros.eliminar({
          id: confirmAction.tercero.id
        });
        if (res.ok) {
          toast.success('Tercero eliminado', confirmAction.tercero.nombre);
          setConfirmAction(null);
          void cargarTerceros();
        } else {
          toast.error('No se pudo eliminar', res.error.mensaje);
        }
      }
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3.5 shadow-sm">
        <div className="flex flex-wrap items-end gap-3 flex-1 min-w-[260px]">
          <Input
            label="Buscar tercero"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="NIT, cédula o nombre..."
            leftIcon={<Search className="h-4 w-4" />}
            containerClassName="w-full sm:w-64"
          />
          <Select
            label="Tipo"
            value={tipoFiltro}
            onChange={(e) => setTipoFiltro(e.target.value)}
            options={[
              { value: '', label: 'Todos los tipos' },
              { value: 'PROVEEDOR', label: 'Proveedor' },
              { value: 'CLIENTE', label: 'Cliente' },
              { value: 'AMBOS', label: 'Ambos' }
            ]}
            containerClassName="w-full sm:w-44"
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
          {hayFiltros ? (
            <Button variant="secondary" onClick={limpiarFiltros}>
              Limpiar filtros
            </Button>
          ) : null}
        </div>

        <Button leftIcon={<Plus className="h-4 w-4" />} onClick={abrirNuevo}>
          Nuevo Tercero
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
        <TableSkeleton rows={6} columns={7} />
      ) : terceros.length === 0 ? (
        hayFiltros ? (
          <EmptyState
            icon={<Search className="h-6 w-6 text-slate-400" />}
            title="No se encontraron terceros con los filtros aplicados"
            action={
              <Button variant="secondary" size="sm" onClick={limpiarFiltros}>
                Limpiar filtros
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={<Users className="h-6 w-6 text-slate-400" />}
            title="No hay terceros registrados"
            description="Registra proveedores y clientes para vincularlos a tus entradas y salidas."
            action={
              <Button leftIcon={<Plus className="h-4 w-4" />} onClick={abrirNuevo}>
                Crear primer tercero
              </Button>
            }
          />
        )
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
          <table className="w-full border-collapse text-left">
            <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50">
              <tr className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-3 text-center">Tipo</th>
                <th className="py-2.5 px-3">NIT / Cédula</th>
                <th className="py-2.5 px-3">Nombre / Razón Social</th>
                <th className="py-2.5 px-3">Teléfono</th>
                <th className="py-2.5 px-3">Correo</th>
                <th className="py-2.5 px-3 text-center">Estado</th>
                <th className="py-2.5 px-3 text-center">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm text-slate-800">
              {terceros.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50/80">
                  <td className="py-2.5 px-3 text-center">
                    <StatusBadge
                      variant={
                        t.tipo === 'PROVEEDOR'
                          ? 'info'
                          : t.tipo === 'CLIENTE'
                            ? 'success'
                            : 'warning'
                      }
                      dot={false}
                    >
                      {TIPO_LABELS[t.tipo]}
                    </StatusBadge>
                  </td>
                  <td className="py-2.5 px-3 font-mono text-xs font-medium text-slate-900">
                    {t.documento}
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="font-medium text-slate-900">{t.nombre}</div>
                    {t.direccion ? (
                      <div className="text-xs text-slate-500">{t.direccion}</div>
                    ) : null}
                  </td>
                  <td className="py-2.5 px-3 text-xs text-slate-600">{t.telefono ?? '—'}</td>
                  <td className="py-2.5 px-3 text-xs text-slate-600">{t.email ?? '—'}</td>
                  <td className="py-2.5 px-3 text-center">
                    <StatusBadge variant={t.activo ? 'success' : 'neutral'}>
                      {t.activo ? 'Activo' : 'Inactivo'}
                    </StatusBadge>
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="flex items-center justify-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        title="Editar tercero"
                        onClick={() => abrirEditar(t)}
                        className="px-2"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      {t.activo ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          title="Desactivar tercero"
                          onClick={() => setConfirmAction({ tipo: 'desactivar', tercero: t })}
                          className="px-2 text-amber-700 hover:bg-amber-50"
                        >
                          <Power className="h-3.5 w-3.5" />
                        </Button>
                      ) : (
                        <Button
                          variant="ghost"
                          size="sm"
                          title="Reactivar tercero"
                          onClick={() => void handleReactivar(t)}
                          className="px-2 text-emerald-700 hover:bg-emerald-50"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      {!t.tieneMovimientos ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          title="Eliminar tercero (sin movimientos)"
                          onClick={() => setConfirmAction({ tipo: 'eliminar', tercero: t })}
                          className="px-2 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={saving ? () => undefined : () => setModalOpen(false)}
        title={editando ? 'Editar Tercero' : 'Nuevo Tercero'}
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancelar
            </Button>
            <Button type="submit" form="tercero-form" loading={saving} loadingText="Guardando...">
              Guardar
            </Button>
          </>
        }
      >
        <form id="tercero-form" onSubmit={handleGuardar} className="space-y-3.5">
          {formError ? (
            <div
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
            >
              {formError}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              label="Tipo de tercero"
              required
              value={tipo}
              onChange={(e) => setTipo(e.target.value as TipoTercero)}
              options={[
                { value: 'PROVEEDOR', label: 'Proveedor' },
                { value: 'CLIENTE', label: 'Cliente' },
                { value: 'AMBOS', label: 'Proveedor y Cliente (Ambos)' }
              ]}
            />
            <Input
              label="NIT / Cédula"
              required
              value={documento}
              onChange={(e) => setDocumento(e.target.value)}
              placeholder="Ej. 900123456-1"
              className="font-mono"
            />
          </div>

          <Input
            label="Nombre / Razón Social"
            required
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Nombre completo o razón social"
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Teléfono"
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
              placeholder="Opcional"
            />
            <Input
              label="Correo electrónico"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="correo@ejemplo.com"
            />
          </div>

          <Input
            label="Dirección"
            value={direccion}
            onChange={(e) => setDireccion(e.target.value)}
            placeholder="Dirección física (opcional)"
          />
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
            ? `Eliminar tercero "${confirmAction.tercero.nombre}"`
            : `Desactivar tercero "${confirmAction?.tercero.nombre ?? ''}"`
        }
        description={
          confirmAction?.tipo === 'eliminar'
            ? 'Este tercero no tiene movimientos asociados y será eliminado permanentemente.'
            : confirmAction?.tercero.tieneMovimientos
              ? 'Este registro tiene historial y no se eliminará físicamente. Al desactivarlo dejará de aparecer en nuevos movimientos, conservando su historial.'
              : 'Al desactivar este tercero dejará de aparecer en nuevos movimientos.'
        }
        confirmLabel={confirmAction?.tipo === 'eliminar' ? 'Eliminar' : 'Desactivar'}
      />
    </div>
  );
}
