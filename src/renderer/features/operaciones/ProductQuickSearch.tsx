import { useCallback, useEffect, useRef, useState } from 'react';
import { Barcode, Loader2, Search } from 'lucide-react';
import type { ProductoBusquedaRapidaDTO } from '@shared/types/maestros.types';
import { useConfig } from '@renderer/context/ConfigContext';

export interface ProductQuickSearchProps {
  idBodega?: number;
  onSelect: (producto: ProductoBusquedaRapidaDTO) => void;
  autoFocus?: boolean;
  disabled?: boolean;
  placeholder?: string;
}

export function ProductQuickSearch({
  idBodega,
  onSelect,
  autoFocus = false,
  disabled = false,
  placeholder = 'Escanear código de barras o buscar por SKU / nombre (F2)...',
}: ProductQuickSearchProps) {
  const { formatQuantity, formatCurrency } = useConfig();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<ProductoBusquedaRapidaDTO[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [noMatchMessage, setNoMatchMessage] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const requestIdRef = useRef(0);

  useEffect(() => {
    if (autoFocus && !disabled) {
      const timer = window.setTimeout(() => {
        inputRef.current?.focus();
      }, 30);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [autoFocus, disabled]);

  // Atajo F2 para enfocar barra de escaneo/búsqueda rápida
  useEffect(() => {
    const handleGlobalKey = (event: KeyboardEvent) => {
      if (event.key === 'F2' && !disabled) {
        event.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    window.addEventListener('keydown', handleGlobalKey);
    return () => window.removeEventListener('keydown', handleGlobalKey);
  }, [disabled]);

  // Cerrar dropdown al hacer clic fuera
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const executeSearch = useCallback(
    async (termino: string): Promise<ProductoBusquedaRapidaDTO[]> => {
      const trimmed = termino.trim();
      if (!trimmed) {
        setResults([]);
        setOpen(false);
        setNoMatchMessage(null);
        return [];
      }

      const currentReqId = ++requestIdRef.current;
      setLoading(true);
      setNoMatchMessage(null);
      try {
        const res = await window.api.maestros.productos.buscarRapido({
          termino: trimmed,
          idBodega,
        });
        if (currentReqId !== requestIdRef.current) {
          return [];
        }
        if (res.ok) {
          setResults(res.data);
          setActiveIndex(0);
          setOpen(true);
          if (res.data.length === 0) {
            setNoMatchMessage(`Sin resultados para "${trimmed}".`);
          }
          return res.data;
        }
        setResults([]);
        setOpen(false);
        return [];
      } catch {
        if (currentReqId === requestIdRef.current) {
          setResults([]);
          setOpen(false);
        }
        return [];
      } finally {
        if (currentReqId === requestIdRef.current) {
          setLoading(false);
        }
      }
    },
    [idBodega]
  );

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setOpen(false);
      setNoMatchMessage(null);
      return;
    }

    const timer = window.setTimeout(() => {
      void executeSearch(trimmed);
    }, 150);

    return () => window.clearTimeout(timer);
  }, [query, executeSearch]);

  const handleChoose = (producto: ProductoBusquedaRapidaDTO) => {
    onSelect(producto);
    setQuery('');
    setResults([]);
    setOpen(false);
    setNoMatchMessage(null);
    setActiveIndex(0);
    window.setTimeout(() => {
      inputRef.current?.focus();
    }, 0);
  };

  const handleKeyDown = async (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      if (results.length > 0) {
        event.preventDefault();
        setOpen(true);
        setActiveIndex((prev) => (prev + 1) % results.length);
      }
      return;
    }

    if (event.key === 'ArrowUp') {
      if (results.length > 0) {
        event.preventDefault();
        setOpen(true);
        setActiveIndex((prev) => (prev - 1 + results.length) % results.length);
      }
      return;
    }

    if (event.key === 'Escape') {
      setOpen(false);
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      const trimmed = query.trim();
      if (!trimmed) return;

      let list = results;
      if (list.length === 0) {
        list = await executeSearch(trimmed);
      }
      if (list.length === 0) return;

      const exact = list.find((p) => p.coincidenciaExacta);
      const chosen = exact ?? list[activeIndex] ?? list[0];
      if (chosen) {
        handleChoose(chosen);
      }
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <div className="relative flex items-center">
        <span className="pointer-events-none absolute left-3 text-slate-400">
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
          ) : (
            <Search className="h-4 w-4" />
          )}
        </span>
        <input
          ref={inputRef}
          type="text"
          value={query}
          disabled={disabled}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => {
            if (results.length > 0 || noMatchMessage) {
              setOpen(true);
            }
          }}
          onKeyDown={(e) => {
            void handleKeyDown(e);
          }}
          placeholder={placeholder}
          className={[
            'h-10 w-full rounded-md border pl-9 pr-24 text-sm text-slate-900 placeholder:text-slate-400',
            'outline-none transition-colors duration-150',
            disabled
              ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-500'
              : 'border-slate-300 bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20',
          ].join(' ')}
        />
        <span className="pointer-events-none absolute right-2.5 flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-medium text-slate-500">
          <Barcode className="h-3.5 w-3.5" />
          F2 · Enter
        </span>
      </div>

      {open && (results.length > 0 || noMatchMessage) ? (
        <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-72 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
          {results.length === 0 ? (
            <div className="px-4 py-3 text-xs text-slate-500">{noMatchMessage}</div>
          ) : (
            <ul role="listbox" className="divide-y divide-slate-100">
              {results.map((prod, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <li
                    key={prod.id}
                    role="option"
                    aria-selected={isActive}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleChoose(prod);
                    }}
                    className={[
                      'flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-sm transition-colors',
                      isActive ? 'bg-blue-50 text-slate-900' : 'hover:bg-slate-50 text-slate-700',
                    ].join(' ')}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-blue-700">
                          {prod.sku}
                        </span>
                        <span className="truncate font-medium text-slate-900">
                          {prod.nombre}
                        </span>
                        {prod.codigoBarras ? (
                          <span className="hidden font-mono text-[11px] text-slate-400 sm:inline">
                            ({prod.codigoBarras})
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-0.5 flex items-center gap-3 text-xs text-slate-500">
                        <span>Unidad: {prod.unidadAbreviatura}</span>
                        <span>Costo prom.: {formatCurrency(prod.costoPromedio)}</span>
                        <span>Precio: {formatCurrency(prod.precioVenta)}</span>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <span
                        className={[
                          'inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium tabular-nums',
                          Number(prod.stockDisponible) > 0
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-red-200 bg-red-50 text-red-700',
                        ].join(' ')}
                      >
                        Disp: {formatQuantity(prod.stockDisponible, prod.permiteDecimales)}{' '}
                        {prod.unidadAbreviatura}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
