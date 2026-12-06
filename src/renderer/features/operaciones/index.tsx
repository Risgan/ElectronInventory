import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  History,
  PackageMinus,
  PackagePlus,
  SlidersHorizontal
} from 'lucide-react';
import type { BodegaDTO, TerceroDTO } from '@shared/types/maestros.types';
import { AjusteForm } from './AjusteForm';
import { EntradaForm } from './EntradaForm';
import { HistorialTab } from './HistorialTab';
import { SalidaForm } from './SalidaForm';
import { TrasladoForm } from './TrasladoForm';

type OperacionTabId = 'entradas' | 'salidas' | 'ajustes' | 'traslados' | 'historial';

export interface OperacionesPageProps {
  initialTab?: string;
  autoFocus?: boolean;
}

const TABS: Array<{ id: OperacionTabId; label: string; icon: typeof PackagePlus }> = [
  { id: 'entradas', label: 'Entradas', icon: PackagePlus },
  { id: 'salidas', label: 'Salidas', icon: PackageMinus },
  { id: 'ajustes', label: 'Ajustes', icon: SlidersHorizontal },
  { id: 'traslados', label: 'Traslados', icon: ArrowLeftRight },
  { id: 'historial', label: 'Historial y Anulación', icon: History },
];

function resolveInitialTab(raw?: string): OperacionTabId {
  if (!raw) return 'entradas';
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'salidas' || normalized === 'salida') return 'salidas';
  if (normalized === 'ajustes' || normalized === 'ajuste') return 'ajustes';
  if (normalized === 'traslados' || normalized === 'traslado') return 'traslados';
  if (normalized === 'historial' || normalized === 'anulacion') return 'historial';
  return 'entradas';
}

export function OperacionesPage({ initialTab, autoFocus = false }: OperacionesPageProps) {
  const [activeTab, setActiveTab] = useState<OperacionTabId>(() =>
    resolveInitialTab(initialTab)
  );
  const [bodegas, setBodegas] = useState<BodegaDTO[]>([]);
  const [terceros, setTerceros] = useState<TerceroDTO[]>([]);
  const [historialRefresh, setHistorialRefresh] = useState(0);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(resolveInitialTab(initialTab));
    }
  }, [initialTab]);

  const cargarCatalogos = useCallback(async () => {
    try {
      const [bodegasRes, tercerosRes] = await Promise.all([
        window.api.maestros.bodegas.listar({ soloActivas: true }),
        window.api.maestros.terceros.listar({ soloActivos: true }),
      ]);
      if (bodegasRes.ok) {
        setBodegas(bodegasRes.data);
      }
      if (tercerosRes.ok) {
        setTerceros(tercerosRes.data);
      }
    } catch {
      // Errores manejados individualmente si es necesario
    }
  }, []);

  useEffect(() => {
    void cargarCatalogos();
  }, [cargarCatalogos]);

  const proveedores = useMemo(
    () => terceros.filter((t) => t.tipo === 'PROVEEDOR' || t.tipo === 'AMBOS'),
    [terceros]
  );

  const clientes = useMemo(
    () => terceros.filter((t) => t.tipo === 'CLIENTE' || t.tipo === 'AMBOS'),
    [terceros]
  );

  const handleMovimientoRegistrado = useCallback(() => {
    setHistorialRefresh((n) => n + 1);
  }, []);

  return (
    <div className="space-y-4">
      {/* Encabezado y pestañas superiores */}
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Operaciones de Inventario</h1>
          <p className="text-xs text-slate-500">
            Registra entradas, salidas, ajustes, traslados y gestiona anulaciones por
            contra-asiento.
          </p>
        </div>

        <nav aria-label="Tipos de operación" className="flex flex-wrap gap-1">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={[
                  'inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition-colors',
                  isActive
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 hover:text-slate-900',
                ].join(' ')}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Contenido de la pestaña activa */}
      {activeTab === 'entradas' ? (
        <EntradaForm
          bodegas={bodegas}
          proveedores={proveedores}
          autoFocus={autoFocus}
          onMovimientoRegistrado={handleMovimientoRegistrado}
        />
      ) : null}

      {activeTab === 'salidas' ? (
        <SalidaForm
          bodegas={bodegas}
          clientes={clientes}
          autoFocus={autoFocus}
          onMovimientoRegistrado={handleMovimientoRegistrado}
        />
      ) : null}

      {activeTab === 'ajustes' ? (
        <AjusteForm
          bodegas={bodegas}
          autoFocus={autoFocus}
          onMovimientoRegistrado={handleMovimientoRegistrado}
        />
      ) : null}

      {activeTab === 'traslados' ? (
        <TrasladoForm
          bodegas={bodegas}
          autoFocus={autoFocus}
          onMovimientoRegistrado={handleMovimientoRegistrado}
        />
      ) : null}

      {activeTab === 'historial' ? (
        <HistorialTab terceros={terceros} refreshTrigger={historialRefresh} />
      ) : null}
    </div>
  );
}
