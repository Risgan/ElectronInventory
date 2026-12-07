import { useCallback, useState } from 'react';
import { PrimeraEmpresaScreen } from './components/PrimeraEmpresaScreen';
import { useConfig } from './context/ConfigContext';
import { AppShell, type ModuleId } from './layouts/AppShell';
import { DashboardPage } from './features/dashboard';
import { MaestrosPage } from './features/maestros';
import { OperacionesPage } from './features/operaciones';
import { KardexPage } from './features/kardex';
import { TomaFisicaPage } from './features/toma-fisica';
import { ReportesPage } from './features/reportes';
import { ConfiguracionPage } from './features/configuracion';

export interface NavigationParams {
  tab?: string;
  productoId?: number;
  movimientoId?: number;
  tomaFisicaId?: number;
  autoFocus?: boolean;
}

export type NavigateFn = (moduleId: ModuleId, params?: NavigationParams) => void;

export function App() {
  const { empresaActiva, tieneEmpresas, loading } = useConfig();
  const [activeModule, setActiveModule] = useState<ModuleId>('dashboard');
  const [navParams, setNavParams] = useState<NavigationParams | null>(null);

  const navigate = useCallback<NavigateFn>((moduleId, params) => {
    setActiveModule(moduleId);
    setNavParams(params ?? null);
  }, []);

  const navigateFromString = useCallback(
    (moduleId: string, params?: Record<string, unknown>) => {
      const normalized = moduleId === 'maestros' ? 'catalogos' : moduleId;
      const validIds: ModuleId[] = [
        'dashboard',
        'catalogos',
        'operaciones',
        'kardex',
        'toma-fisica',
        'reportes',
        'configuracion',
      ];
      const target = validIds.includes(normalized as ModuleId)
        ? (normalized as ModuleId)
        : 'dashboard';
      navigate(target, params as NavigationParams | undefined);
    },
    [navigate]
  );

  const handleSelectModule = useCallback((moduleId: ModuleId) => {
    setActiveModule(moduleId);
    setNavParams(null);
  }, []);

  const handleQuickBackup = useCallback(() => {
    navigate('configuracion', { tab: 'backups' });
  }, [navigate]);

  const handleQuickImportExport = useCallback(() => {
    navigate('configuracion', { tab: 'importar-exportar' });
  }, [navigate]);

  const renderActiveModule = () => {
    switch (activeModule) {
      case 'dashboard':
        return <DashboardPage onNavigate={navigateFromString} />;
      case 'catalogos':
        return <MaestrosPage initialTab={navParams?.tab} onNavigate={navigate} />;
      case 'operaciones':
        return (
          <OperacionesPage
            initialTab={navParams?.tab}
            autoFocus={navParams?.autoFocus}
          />
        );
      case 'kardex':
        return <KardexPage initialProductoId={navParams?.productoId} />;
      case 'toma-fisica':
        return <TomaFisicaPage />;
      case 'reportes':
        return <ReportesPage />;
      case 'configuracion':
        return <ConfiguracionPage initialTab={navParams?.tab} />;
      default:
        return <DashboardPage onNavigate={navigateFromString} />;
    }
  };

  if (!loading && !tieneEmpresas) {
    return <PrimeraEmpresaScreen />;
  }

  return (
    <AppShell
      activeModule={activeModule}
      onSelectModule={handleSelectModule}
      onQuickBackup={handleQuickBackup}
      onQuickImportExport={handleQuickImportExport}
    >
      <div key={empresaActiva?.id ?? 'sin-empresa'}>{renderActiveModule()}</div>
    </AppShell>
  );
}

export default App;
