import { useEffect, useState } from 'react';
import { Building2, FileSpreadsheet, HardDrive, SlidersHorizontal } from 'lucide-react';
import { CopiasSeguridadTab } from './CopiasSeguridadTab';
import { ImportarExportarTab } from './ImportarExportarTab';
import { ParametrosReglasTab } from './ParametrosReglasTab';
import { PerfilEmpresaTab } from './PerfilEmpresaTab';

export type ConfiguracionTabId = 'perfil' | 'parametros' | 'backups' | 'importar-exportar';

export interface ConfiguracionPageProps {
  initialTab?: string;
}

const TABS: Array<{ id: ConfiguracionTabId; label: string; icon: typeof Building2 }> = [
  { id: 'perfil', label: 'Perfil de la Empresa', icon: Building2 },
  { id: 'parametros', label: 'Parámetros y Reglas', icon: SlidersHorizontal },
  { id: 'importar-exportar', label: 'Importar / Exportar Excel', icon: FileSpreadsheet },
  { id: 'backups', label: 'Copias de Seguridad', icon: HardDrive }
];

function resolveTab(tab?: string): ConfiguracionTabId {
  if (
    tab === 'parametros' ||
    tab === 'backups' ||
    tab === 'perfil' ||
    tab === 'importar-exportar'
  ) {
    return tab;
  }
  return 'perfil';
}

export function ConfiguracionPage({ initialTab }: ConfiguracionPageProps) {
  const [activeTab, setActiveTab] = useState<ConfiguracionTabId>(() => resolveTab(initialTab));

  useEffect(() => {
    if (initialTab) {
      setActiveTab(resolveTab(initialTab));
    }
  }, [initialTab]);

  return (
    <div className="space-y-5">
      <div className="border-b border-slate-200">
        <nav className="-mb-px flex flex-wrap gap-1" aria-label="Pestañas de configuración">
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

      {activeTab === 'perfil' ? <PerfilEmpresaTab /> : null}
      {activeTab === 'parametros' ? <ParametrosReglasTab /> : null}
      {activeTab === 'importar-exportar' ? <ImportarExportarTab /> : null}
      {activeTab === 'backups' ? <CopiasSeguridadTab /> : null}
    </div>
  );
}

export default ConfiguracionPage;
