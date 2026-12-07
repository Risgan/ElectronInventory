import type { ReactNode } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  ClipboardCheck,
  FileBarChart2,
  HardDriveDownload,
  LayoutDashboard,
  Package,
  Settings,
  type LucideIcon,
} from 'lucide-react';
import logoIcon from '../assets/logo-icon.png';
import { EmpresaSelector } from '../components/EmpresaSelector';
import { useConfig } from '../context/ConfigContext';

export type ModuleId =
  | 'dashboard'
  | 'catalogos'
  | 'operaciones'
  | 'kardex'
  | 'toma-fisica'
  | 'reportes'
  | 'configuracion';

export interface ModuleNavItem {
  id: ModuleId;
  label: string;
  shortLabel: string;
  description: string;
  icon: LucideIcon;
}

export const MODULES: readonly ModuleNavItem[] = [
  {
    id: 'dashboard',
    label: 'Tablero Principal',
    shortLabel: 'Tablero Principal',
    description: 'Resumen de existencias, valorización, alertas y rotación',
    icon: LayoutDashboard,
  },
  {
    id: 'catalogos',
    label: 'Catálogos y Maestros',
    shortLabel: 'Catálogos y Maestros',
    description: 'Productos, categorías, unidades de medida, terceros y bodegas',
    icon: Package,
  },
  {
    id: 'operaciones',
    label: 'Operaciones',
    shortLabel: 'Operaciones',
    description: 'Entradas, salidas, ajustes, traslados e historial de documentos',
    icon: ArrowLeftRight,
  },
  {
    id: 'kardex',
    label: 'Kardex y Valorización',
    shortLabel: 'Kardex y Valorización',
    description: 'Historial cronológico de movimientos y costo promedio ponderado',
    icon: BookOpen,
  },
  {
    id: 'toma-fisica',
    label: 'Toma Física',
    shortLabel: 'Toma Física',
    description: 'Conteo físico, diferencias de inventario y conciliación',
    icon: ClipboardCheck,
  },
  {
    id: 'reportes',
    label: 'Reportes',
    shortLabel: 'Reportes',
    description: 'Inventario valorizado, reabastecimiento e histórico por periodo',
    icon: FileBarChart2,
  },
  {
    id: 'configuracion',
    label: 'Configuración',
    shortLabel: 'Configuración',
    description: 'Perfil de empresa, parámetros contables y copias de seguridad',
    icon: Settings,
  },
] as const;

export interface AppShellProps {
  activeModule: ModuleId;
  onSelectModule: (moduleId: ModuleId) => void;
  onQuickBackup: () => void;
  headerActions?: ReactNode;
  children: ReactNode;
}

export function AppShell({
  activeModule,
  onSelectModule,
  onQuickBackup,
  headerActions,
  children,
}: AppShellProps) {
  const { config, empresaActiva, colorEmpresa } = useConfig();

  const currentModule =
    MODULES.find((item) => item.id === activeModule) ?? MODULES[0];

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-slate-50 text-slate-900">
      {/* Sidebar fijo 240px */}
      <aside className="flex w-60 shrink-0 flex-col bg-slate-900 text-slate-100 select-none">
        <div className="flex items-center gap-2.5 border-b border-slate-800 px-3.5 py-2.5">
          <img
            src={logoIcon}
            alt="Inventario Electron"
            className="h-7 w-7 shrink-0 rounded-md bg-white p-0.5 object-contain"
          />
          <span className="truncate text-sm font-bold tracking-tight text-white">
            Inventario <span className="font-semibold text-blue-300">Electron</span>
          </span>
        </div>
        <EmpresaSelector />

        <nav aria-label="Módulos principales" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {MODULES.map((item) => {
            const Icon = item.icon;
            const isActive = item.id === activeModule;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectModule(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={[
                  'flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm font-medium transition-colors duration-150',
                  'focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60',
                  isActive
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white',
                ].join(' ')}
              >
                <Icon
                  className={[
                    'h-4 w-4 shrink-0',
                    isActive ? 'text-white' : 'text-slate-400',
                  ].join(' ')}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-800 p-3">
          <button
            type="button"
            onClick={onQuickBackup}
            className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60"
          >
            <HardDriveDownload className="h-4 w-4 shrink-0 text-slate-400" />
            <span className="truncate">Respaldo rápido</span>
          </button>
        </div>
      </aside>

      {/* Área principal */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Franja superior sutil con el color pastel de la empresa activa */}
        <div
          className="h-1.5 w-full shrink-0 transition-colors duration-200"
          style={{ backgroundColor: colorEmpresa.hex }}
        />

        {/* Barra superior contextual 56px */}
        <header
          className="flex h-14 shrink-0 items-center justify-between gap-4 border-b px-6 transition-colors duration-200"
          style={{
            backgroundColor: colorEmpresa.bgSoft,
            borderBottomColor: colorEmpresa.border
          }}
        >
          <div className="min-w-0">
            <h1 className="truncate text-xl font-semibold tracking-tight text-slate-900">
              {currentModule.label}
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <div
              className="hidden items-center gap-2 rounded-md border px-2.5 py-1 text-xs sm:flex"
              style={{
                backgroundColor: '#FFFFFF',
                borderColor: colorEmpresa.border,
                color: colorEmpresa.text
              }}
            >
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: colorEmpresa.hex }}
              />
              <span className="font-semibold">{empresaActiva?.nombre ?? config.empresaNombre}</span>
              <span className="opacity-40">|</span>
              <span className="tabular-nums opacity-90">
                Moneda: <strong className="font-semibold">{config.monedaCodigo} ({config.monedaSimbolo})</strong>
              </span>
            </div>
            {headerActions}
          </div>
        </header>

        {/* Contenido con scroll vertical independiente */}
        <main className="flex-1 overflow-y-auto bg-slate-50">
          <div className="mx-auto max-w-[1600px] space-y-5 p-6">{children}</div>
        </main>
      </div>
    </div>
  );
}
