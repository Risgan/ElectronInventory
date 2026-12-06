import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  COLOR_EMPRESA_DEFAULT_ID,
  getColorPastelById,
  type ColorPastelEmpresa,
} from '@shared/constants/paleta-colores';
import type { ConfiguracionDTO } from '@shared/types/configuracion.types';
import type { EmpresaDTO } from '@shared/types/empresas.types';
import {
  formatCurrency as formatCurrencyBase,
  formatQuantity as formatQuantityBase,
} from '../lib/formatters';

export const DEFAULT_CONFIGURACION: ConfiguracionDTO = {
  id: 1,
  empresaNombre: 'Mi Empresa',
  empresaNit: null,
  empresaDireccion: null,
  empresaTelefono: null,
  empresaLogoPath: null,
  monedaCodigo: 'COP',
  monedaSimbolo: '$',
  decimalesCantidad: 2,
  decimalesMoneda: 2,
  permitirStockNegativo: false,
  prefijoEntrada: 'ENT-',
  prefijoSalida: 'SAL-',
  prefijoAjuste: 'AJU-',
  prefijoTraslado: 'TRA-',
  prefijoTomaFisica: 'TF-',
  backupAutomaticoAlCerrar: true,
  rutaBackups: null,
  rutaBackupsEfectiva: '',
};

export interface ConfigContextValue {
  config: ConfiguracionDTO;
  empresas: EmpresaDTO[];
  empresaActiva: EmpresaDTO | null;
  tieneEmpresas: boolean;
  colorEmpresa: ColorPastelEmpresa;
  loading: boolean;
  cambiandoEmpresa: boolean;
  error: string | null;
  reloadConfig: () => Promise<void>;
  reloadEmpresas: () => Promise<void>;
  seleccionarEmpresa: (id: string) => Promise<boolean>;
  formatCurrency: (
    value: string | number | null | undefined,
    decimalesOverride?: number
  ) => string;
  formatQuantity: (
    value: string | number | null | undefined,
    permiteDecimales?: boolean
  ) => string;
}

const ConfigContext = createContext<ConfigContextValue | null>(null);

function mergeWithDefaults(data: Partial<ConfiguracionDTO> | null | undefined): ConfiguracionDTO {
  if (!data) {
    return DEFAULT_CONFIGURACION;
  }
  return {
    ...DEFAULT_CONFIGURACION,
    ...data,
    id: 1,
    empresaNombre: data.empresaNombre?.trim() || DEFAULT_CONFIGURACION.empresaNombre,
    monedaCodigo: data.monedaCodigo?.trim() || DEFAULT_CONFIGURACION.monedaCodigo,
    monedaSimbolo: data.monedaSimbolo?.trim() || DEFAULT_CONFIGURACION.monedaSimbolo,
  };
}

export function ConfigProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<ConfiguracionDTO>(DEFAULT_CONFIGURACION);
  const [empresas, setEmpresas] = useState<EmpresaDTO[]>([]);
  const [empresaActivaId, setEmpresaActivaId] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [cambiandoEmpresa, setCambiandoEmpresa] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const reloadEmpresas = useCallback(async () => {
    try {
      if (!window.api?.empresas?.listar) {
        return;
      }
      const res = await window.api.empresas.listar();
      if (res.ok) {
        setEmpresas(res.data.empresas);
        setEmpresaActivaId(res.data.empresaActivaId);
      }
    } catch {
      // Mantener estado previo
    }
  }, []);

  const reloadConfig = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (!window.api?.configuracion?.obtener) {
        setConfig(DEFAULT_CONFIGURACION);
        return;
      }

      if (window.api?.empresas?.listar) {
        const empResult = await window.api.empresas.listar();
        if (empResult.ok) {
          setEmpresas(empResult.data.empresas);
          setEmpresaActivaId(empResult.data.empresaActivaId);
          if (!empResult.data.empresaActivaId || empResult.data.empresas.length === 0) {
            setConfig(DEFAULT_CONFIGURACION);
            return;
          }
        }
      }

      const cfgResult = await window.api.configuracion.obtener();
      if (cfgResult.ok) {
        setConfig(mergeWithDefaults(cfgResult.data));
      } else {
        setError(cfgResult.error.mensaje);
        setConfig((prev) => prev ?? DEFAULT_CONFIGURACION);
      }
    } catch {
      setError('No fue posible cargar la configuración del sistema.');
      setConfig((prev) => prev ?? DEFAULT_CONFIGURACION);
    } finally {
      setLoading(false);
    }
  }, []);

  const seleccionarEmpresa = useCallback(async (id: string): Promise<boolean> => {
    if (!window.api?.empresas?.seleccionar) {
      return false;
    }
    setCambiandoEmpresa(true);
    try {
      const res = await window.api.empresas.seleccionar({ id });
      if (!res.ok) {
        setError(res.error.mensaje);
        return false;
      }
      setEmpresas(res.data.empresas);
      setEmpresaActivaId(res.data.empresaActivaId);

      const cfgRes = await window.api.configuracion.obtener();
      if (cfgRes.ok) {
        setConfig(mergeWithDefaults(cfgRes.data));
      }
      return true;
    } catch {
      setError('No fue posible cambiar de empresa.');
      return false;
    } finally {
      setCambiandoEmpresa(false);
    }
  }, []);

  useEffect(() => {
    void reloadConfig();
  }, [reloadConfig]);

  const empresaActiva = useMemo<EmpresaDTO | null>(() => {
    if (empresas.length === 0 || !empresaActivaId) {
      return null;
    }
    return empresas.find((e) => e.id === empresaActivaId) ?? empresas[0] ?? null;
  }, [empresas, empresaActivaId]);

  const tieneEmpresas = empresas.length > 0 && empresaActiva !== null;

  const colorEmpresa = useMemo<ColorPastelEmpresa>(
    () => getColorPastelById(empresaActiva?.colorId ?? COLOR_EMPRESA_DEFAULT_ID),
    [empresaActiva?.colorId]
  );

  const formatCurrency = useCallback(
    (value: string | number | null | undefined, decimalesOverride?: number) =>
      formatCurrencyBase(value, {
        simbolo: config.monedaSimbolo,
        decimales: decimalesOverride ?? config.decimalesMoneda,
      }),
    [config.monedaSimbolo, config.decimalesMoneda]
  );

  const formatQuantity = useCallback(
    (value: string | number | null | undefined, permiteDecimales = true) =>
      formatQuantityBase(value, {
        permiteDecimales,
        decimales: config.decimalesCantidad,
      }),
    [config.decimalesCantidad]
  );

  const value = useMemo<ConfigContextValue>(
    () => ({
      config,
      empresas,
      empresaActiva,
      tieneEmpresas,
      colorEmpresa,
      loading,
      cambiandoEmpresa,
      error,
      reloadConfig,
      reloadEmpresas,
      seleccionarEmpresa,
      formatCurrency,
      formatQuantity,
    }),
    [
      config,
      empresas,
      empresaActiva,
      tieneEmpresas,
      colorEmpresa,
      loading,
      cambiandoEmpresa,
      error,
      reloadConfig,
      reloadEmpresas,
      seleccionarEmpresa,
      formatCurrency,
      formatQuantity,
    ]
  );

  return <ConfigContext.Provider value={value}>{children}</ConfigContext.Provider>;
}

export function useConfig(): ConfigContextValue {
  const ctx = useContext(ConfigContext);
  if (!ctx) {
    throw new Error('useConfig debe utilizarse dentro de un ConfigProvider.');
  }
  return ctx;
}
