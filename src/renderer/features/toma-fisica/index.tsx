import { useCallback, useEffect, useMemo, useState } from 'react';
import { ClipboardCheck, Eye, Play, Plus } from 'lucide-react';
import type { EstadoTomaFisica } from '@shared/constants/enums';
import type { BodegaDTO, CategoriaDTO } from '@shared/types/maestros.types';
import type { TomaFisicaResumenDTO } from '@shared/types/toma-fisica.types';
import {
  Button,
  Card,
  CardBody,
  EmptyState,
  Input,
  Modal,
  Select,
  StatusBadge,
  TableSkeleton,
  useToast
} from '@renderer/components/ui';
import { formatDateTime } from '@renderer/lib/formatters';
import {
  ESTADO_TOMA_BADGE,
  ESTADO_TOMA_LABEL,
  TomaFisicaDetalleView
} from './TomaFisicaDetalleView';

const ESTADO_FILTRO_OPTIONS = [
  { value: '', label: 'Todos los estados' },
  { value: 'EN_PROGRESO', label: 'En progreso' },
  { value: 'CONCILIADA', label: 'Conciliada' },
  { value: 'CANCELADA', label: 'Cancelada' },
];

export function TomaFisicaPage() {
  const toast = useToast();

  const [tomas, setTomas] = useState<TomaFisicaResumenDTO[]>([]);
  const [bodegas, setBodegas] = useState<BodegaDTO[]>([]);
  const [categorias, setCategorias] = useState<CategoriaDTO[]>([]);

  const [estadoFiltro, setEstadoFiltro] = useState('');
  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [tomaActivaId, setTomaActivaId] = useState<number | null>(null);

  // Modal Nueva Toma Física
  const [modalOpen, setModalOpen] = useState(false);
  const [idBodega, setIdBodega] = useState('');
  const [idCategoria, setIdCategoria] = useState('');
  const [ocultarStockTeorico, setOcultarStockTeorico] = useState(false);
  const [observacion, setObservacion] = useState('');
  const [creando, setCreando] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const cargarListado = useCallback(async () => {
    setLoading(true);
    setErrorBanner(null);
    try {
      const res = await window.api.tomaFisica.listar(
        estadoFiltro ? { estado: estadoFiltro as EstadoTomaFisica } : undefined
      );
      if (!res.ok) {
        setErrorBanner(res.error.mensaje);
        setTomas([]);
        return;
      }
      setTomas(res.data);
    } catch {
      setErrorBanner('No fue posible cargar las tomas físicas.');
    } finally {
      setLoading(false);
    }
  }, [estadoFiltro]);

  const cargarMaestros = useCallback(async () => {
    try {
      const [bodRes, catRes] = await Promise.all([
        window.api.maestros.bodegas.listar({ soloActivas: true }),
        window.api.maestros.categorias.listar({ soloActivas: true }),
      ]);
      if (bodRes.ok) {
        setBodegas(bodRes.data);
        const principal = bodRes.data.find((b) => b.esPrincipal && b.activa) ?? bodRes.data[0];
        if (principal) {
          setIdBodega((prev) => prev || String(principal.id));
        }
      }
      if (catRes.ok) {
        setCategorias(catRes.data);
      }
    } catch {
      // Silencioso
    }
  }, []);

  useEffect(() => {
    void cargarMaestros();
  }, [cargarMaestros]);

  useEffect(() => {
    if (tomaActivaId === null) {
      void cargarListado();
    }
  }, [cargarListado, tomaActivaId]);

  const abrirModalNueva = () => {
    setModalError(null);
    setIdCategoria('');
    setOcultarStockTeorico(false);
    setObservacion('');
    setModalOpen(true);
  };

  const handleCrearToma = async () => {
    if (!idBodega) {
      setModalError('Debes seleccionar una bodega activa.');
      return;
    }

    setCreando(true);
    setModalError(null);
    try {
      const res = await window.api.tomaFisica.crear({
        idBodega: Number(idBodega),
        idCategoria: idCategoria ? Number(idCategoria) : null,
        ocultarStockTeorico,
        observacion: observacion.trim() || null,
      });

      if (!res.ok) {
        setModalError(res.error.mensaje);
        return;
      }

      toast.success(
        `Toma física ${res.data.consecutivo} creada`,
        `Se congelaron ${res.data.totalProductos} productos para el conteo.`
      );
      setModalOpen(false);
      setTomaActivaId(res.data.id);
    } catch {
      setModalError('Ocurrió un error al crear la toma física.');
    } finally {
      setCreando(false);
    }
  };

  const bodegaOptions = useMemo(
    () =>
      bodegas.map((b) => ({
        value: String(b.id),
        label: b.esPrincipal ? `${b.nombre} (Principal)` : b.nombre,
      })),
    [bodegas]
  );

  const categoriaOptions = useMemo(
    () => [
      { value: '', label: 'Todas las categorías' },
      ...categorias.map((c) => ({
        value: String(c.id),
        label: c.nombrePadre ? `${c.nombrePadre} › ${c.nombre}` : c.nombre,
      })),
    ],
    [categorias]
  );

  if (tomaActivaId !== null) {
    return (
      <TomaFisicaDetalleView
        idTomaFisica={tomaActivaId}
        onVolver={() => setTomaActivaId(null)}
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* Encabezado */}
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Toma Física (Inventario Físico)</h1>
          <p className="text-xs text-slate-500">
            Congela existencias teóricas por bodega, captura el conteo físico y concilia
            diferencias en una sola transacción.
          </p>
        </div>

        <Button
          variant="primary"
          leftIcon={<Plus className="h-4 w-4" />}
          onClick={abrirModalNueva}
        >
          Nueva Toma Física
        </Button>
      </div>

      {errorBanner ? (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {errorBanner}
        </div>
      ) : null}

      {/* Filtro */}
      <Card>
        <CardBody className="flex flex-wrap items-end justify-between gap-3 p-4">
          <Select
            label="Filtrar por estado"
            containerClassName="w-full sm:w-64"
            value={estadoFiltro}
            onChange={(e) => setEstadoFiltro(e.target.value)}
            options={ESTADO_FILTRO_OPTIONS}
          />
          <p className="text-xs text-slate-500">
            Total mostradas: <strong className="text-slate-700">{tomas.length}</strong>
          </p>
        </CardBody>
      </Card>

      {/* Tabla de tomas físicas */}
      {loading ? (
        <TableSkeleton rows={6} columns={7} />
      ) : tomas.length === 0 ? (
        <EmptyState
          icon={<ClipboardCheck className="h-6 w-6" />}
          title={
            estadoFiltro
              ? 'No se encontraron tomas físicas con el filtro seleccionado'
              : 'No hay tomas físicas registradas'
          }
          description="Crea una planilla de conteo para auditar tus existencias por bodega y aplicar ajustes automáticos."
          action={
            estadoFiltro ? (
              <Button variant="secondary" size="sm" onClick={() => setEstadoFiltro('')}>
                Limpiar filtro
              </Button>
            ) : (
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={abrirModalNueva}
              >
                Crear primera toma física
              </Button>
            )
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <th className="px-3.5 py-2.5 text-left">Consecutivo</th>
                  <th className="px-3.5 py-2.5 text-left">Fecha Inicio</th>
                  <th className="px-3.5 py-2.5 text-left">Fecha Cierre</th>
                  <th className="px-3.5 py-2.5 text-left">Bodega</th>
                  <th className="px-3.5 py-2.5 text-left">Categoría</th>
                  <th className="px-3.5 py-2.5 text-right">Contados / Total</th>
                  <th className="px-3.5 py-2.5 text-center">Estado</th>
                  <th className="px-3.5 py-2.5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tomas.map((t) => (
                  <tr key={t.id} className="transition-colors hover:bg-slate-50">
                    <td className="px-3.5 py-2.5 font-mono text-xs font-semibold text-slate-900">
                      {t.consecutivo}
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-2.5 text-xs text-slate-600 tabular-nums">
                      {formatDateTime(t.fechaInicio)}
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-2.5 text-xs text-slate-600 tabular-nums">
                      {t.fechaCierre ? formatDateTime(t.fechaCierre) : '—'}
                    </td>
                    <td className="px-3.5 py-2.5 text-xs font-medium text-slate-800">
                      {t.bodegaNombre}
                    </td>
                    <td className="px-3.5 py-2.5 text-xs text-slate-600">
                      {t.categoriaNombre ?? 'Todas'}
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-2.5 text-right text-xs font-medium text-slate-700 tabular-nums">
                      {t.totalContados} / {t.totalProductos}
                    </td>
                    <td className="px-3.5 py-2.5 text-center">
                      <StatusBadge variant={ESTADO_TOMA_BADGE[t.estado]}>
                        {ESTADO_TOMA_LABEL[t.estado]}
                      </StatusBadge>
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-2.5 text-right">
                      <Button
                        variant={t.estado === 'EN_PROGRESO' ? 'primary' : 'secondary'}
                        size="sm"
                        leftIcon={
                          t.estado === 'EN_PROGRESO' ? (
                            <Play className="h-3.5 w-3.5" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" />
                          )
                        }
                        onClick={() => setTomaActivaId(t.id)}
                      >
                        {t.estado === 'EN_PROGRESO' ? 'Continuar conteo' : 'Ver resumen'}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Modal Nueva Toma Física */}
      <Modal
        open={modalOpen}
        onClose={() => !creando && setModalOpen(false)}
        title="Nueva Toma Física"
        description="Se congelará el stock teórico y el costo promedio vigente de los productos activos en el alcance seleccionado."
        size="md"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setModalOpen(false)}
              disabled={creando}
            >
              Cancelar
            </Button>
            <Button
              variant="primary"
              onClick={() => void handleCrearToma()}
              loading={creando}
              loadingText="Creando planilla..."
            >
              Iniciar Toma Física
            </Button>
          </>
        }
      >
        <div className="space-y-3.5">
          {modalError ? (
            <div
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
            >
              {modalError}
            </div>
          ) : null}

          <Select
            label="Bodega a auditar"
            required
            placeholder="Selecciona una bodega..."
            value={idBodega}
            onChange={(e) => setIdBodega(e.target.value)}
            options={bodegaOptions}
          />

          <Select
            label="Categoría (opcional)"
            value={idCategoria}
            onChange={(e) => setIdCategoria(e.target.value)}
            options={categoriaOptions}
            helperText="Déjalo en 'Todas las categorías' para incluir todo el catálogo activo."
          />

          <label className="flex cursor-pointer items-start gap-2.5 rounded-md border border-slate-200 bg-slate-50 p-3 select-none">
            <input
              type="checkbox"
              checked={ocultarStockTeorico}
              onChange={(e) => setOcultarStockTeorico(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500/30"
            />
            <div>
              <span className="text-xs font-semibold text-slate-800">
                Ocultar stock teórico durante el conteo (conteo ciego)
              </span>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Evita sesgos ocultando las existencias del sistema en pantalla y en la planilla PDF
                impresa.
              </p>
            </div>
          </label>

          <Input
            label="Observación (opcional)"
            placeholder="Ej. Conteo mensual de cierre de mes..."
            value={observacion}
            onChange={(e) => setObservacion(e.target.value)}
          />
        </div>
      </Modal>
    </div>
  );
}
