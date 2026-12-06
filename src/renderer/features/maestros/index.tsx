import { useEffect, useState } from 'react';
import { FolderTree, Package, Users, Warehouse } from 'lucide-react';
import type { NavigateFn } from '../../App';
import { BodegasTab } from './BodegasTab';
import { CategoriasUnidadesTab } from './CategoriasUnidadesTab';
import { ProductosTab } from './ProductosTab';
import { TercerosTab } from './TercerosTab';

export type MaestrosTabId = 'productos' | 'categorias' | 'terceros' | 'bodegas';

export interface MaestrosPageProps {
  initialTab?: string;
  onNavigate?: NavigateFn;
}

const TABS: Array<{ id: MaestrosTabId; label: string; icon: typeof Package }> = [
  { id: 'productos', label: 'Productos', icon: Package },
  { id: 'categorias', label: 'Categorías y Unidades', icon: FolderTree },
  { id: 'terceros', label: 'Terceros', icon: Users },
  { id: 'bodegas', label: 'Bodegas', icon: Warehouse }
];

function resolveTab(tab?: string): MaestrosTabId {
  if (tab === 'categorias' || tab === 'terceros' || tab === 'bodegas' || tab === 'productos') {
    return tab;
  }
  return 'productos';
}

export function MaestrosPage({ initialTab, onNavigate }: MaestrosPageProps) {
  const [activeTab, setActiveTab] = useState<MaestrosTabId>(() => resolveTab(initialTab));

  useEffect(() => {
    if (initialTab) {
      setActiveTab(resolveTab(initialTab));
    }
  }, [initialTab]);

  return (
    <div className="space-y-5">
      {/* Navegación por pestañas */}
      <div className="border-b border-slate-200">
        <nav className="-mb-px flex flex-wrap gap-1" aria-label="Pestañas de catálogos">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={[
                  'inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors',
                  isActive
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900'
                ].join(' ')}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Contenido de pestaña activa */}
      {activeTab === 'productos' ? (
        <ProductosTab
          onVerKardex={
            onNavigate
              ? (productoId) => onNavigate('kardex', { productoId })
              : undefined
          }
          onIrACategorias={() => setActiveTab('categorias')}
        />
      ) : null}
      {activeTab === 'categorias' ? <CategoriasUnidadesTab /> : null}
      {activeTab === 'terceros' ? <TercerosTab /> : null}
      {activeTab === 'bodegas' ? <BodegasTab /> : null}
    </div>
  );
}

export default MaestrosPage;
