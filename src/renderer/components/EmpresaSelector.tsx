import { useEffect, useRef, useState } from 'react';
import {
  Archive,
  Building2,
  Check,
  ChevronsUpDown,
  Pencil,
  Plus,
  RotateCcw
} from 'lucide-react';
import { getColorPastelById } from '@shared/constants/paleta-colores';
import type { EmpresaDTO } from '@shared/types/empresas.types';
import { useConfig } from '../context/ConfigContext';
import { useToast } from './ui';
import { EmpresaModal } from './EmpresaModal';

export function EmpresaSelector() {
  const {
    empresas,
    empresaActiva,
    colorEmpresa,
    cambiandoEmpresa,
    seleccionarEmpresa,
    reloadConfig
  } = useConfig();
  const toast = useToast();

  const [menuOpen, setMenuOpen] = useState(false);
  const [mostrarArchivadas, setMostrarArchivadas] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [empresaEditando, setEmpresaEditando] = useState<EmpresaDTO | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [menuOpen]);

  const empresasActivas = empresas.filter((e) => e.activa);
  const empresasArchivadas = empresas.filter((e) => !e.activa);

  const handleSeleccionar = async (empresa: EmpresaDTO) => {
    setMenuOpen(false);
    if (empresa.id === empresaActiva?.id) {
      return;
    }
    const ok = await seleccionarEmpresa(empresa.id);
    if (ok) {
      toast.success('Empresa activa cambiada', `Ahora estás trabajando en "${empresa.nombre}".`);
    } else {
      toast.error('No se pudo cambiar de empresa');
    }
  };

  const handleToggleEstado = async (empresa: EmpresaDTO) => {
    try {
      const res = await window.api.empresas.cambiarEstado({
        id: empresa.id,
        activa: !empresa.activa
      });
      if (!res.ok) {
        toast.error('No se pudo actualizar la empresa', res.error.mensaje);
        return;
      }
      await reloadConfig();
      toast.success(
        empresa.activa ? 'Empresa archivada' : 'Empresa reactivada',
        empresa.activa
          ? `"${empresa.nombre}" quedó archivada. Sus datos siguen guardados.`
          : `"${empresa.nombre}" está disponible nuevamente.`
      );
    } catch {
      toast.error('Error al actualizar el estado de la empresa');
    }
  };

  return (
    <div ref={containerRef} className="relative border-b border-slate-800 p-3">
      {/* Botón de empresa activa con acento pastel */}
      <button
        type="button"
        disabled={cambiandoEmpresa}
        onClick={() => setMenuOpen((prev) => !prev)}
        className="flex w-full items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors hover:brightness-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60"
        style={{
          backgroundColor: colorEmpresa.bgSoft,
          borderColor: colorEmpresa.border,
          color: colorEmpresa.text
        }}
        title="Cambiar o administrar empresas"
      >
        <span
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border"
          style={{
            backgroundColor: colorEmpresa.hex,
            borderColor: colorEmpresa.border,
            color: colorEmpresa.text
          }}
        >
          <Building2 className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-bold leading-tight">
            {empresaActiva?.nombre ?? 'Sin empresa'}
          </p>
          <p className="truncate text-[10px] opacity-80">
            {empresaActiva?.nit ? `NIT: ${empresaActiva.nit}` : `${empresasActivas.length} ${empresasActivas.length === 1 ? 'empresa' : 'empresas'}`}
          </p>
        </div>
        <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-70" />
      </button>

      {/* Menú desplegable de empresas */}
      {menuOpen ? (
        <div className="absolute left-3 right-3 top-[calc(100%-4px)] z-50 mt-1 overflow-hidden rounded-lg border border-slate-200 bg-white text-slate-900 shadow-xl">
          <div className="border-b border-slate-100 bg-slate-50 px-3 py-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Empresas ({empresasActivas.length})
            </p>
          </div>

          <div className="max-h-64 divide-y divide-slate-100 overflow-y-auto">
            {empresasActivas.map((emp) => {
              const col = getColorPastelById(emp.colorId);
              const isCurrent = emp.id === empresaActiva?.id;
              return (
                <div
                  key={emp.id}
                  className={[
                    'flex items-center gap-2 px-2.5 py-2 transition-colors',
                    isCurrent ? 'bg-slate-50' : 'hover:bg-slate-50'
                  ].join(' ')}
                >
                  <button
                    type="button"
                    onClick={() => void handleSeleccionar(emp)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    <span
                      className="h-4 w-4 shrink-0 rounded-full border"
                      style={{
                        backgroundColor: col.hex,
                        borderColor: col.border
                      }}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-slate-800">
                        {emp.nombre}
                      </p>
                      {emp.nit ? (
                        <p className="truncate text-[10px] text-slate-400">NIT: {emp.nit}</p>
                      ) : null}
                    </div>
                    {isCurrent ? (
                      <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    ) : null}
                  </button>

                  <button
                    type="button"
                    title="Editar nombre o color"
                    onClick={() => {
                      setMenuOpen(false);
                      setEmpresaEditando(emp);
                      setModalOpen(true);
                    }}
                    className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>

                  {empresasActivas.length > 1 ? (
                    <button
                      type="button"
                      title="Archivar empresa"
                      onClick={() => void handleToggleEstado(emp)}
                      className="rounded p-1 text-slate-400 hover:bg-amber-100 hover:text-amber-700"
                    >
                      <Archive className="h-3 w-3" />
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>

          {empresasArchivadas.length > 0 ? (
            <div className="border-t border-slate-100 bg-slate-50/70 px-2.5 py-1.5">
              <button
                type="button"
                onClick={() => setMostrarArchivadas((prev) => !prev)}
                className="text-[11px] font-medium text-slate-500 hover:text-slate-700"
              >
                {mostrarArchivadas
                  ? 'Ocultar archivadas'
                  : `Ver archivadas (${empresasArchivadas.length})`}
              </button>
              {mostrarArchivadas ? (
                <div className="mt-1.5 space-y-1">
                  {empresasArchivadas.map((emp) => {
                    const col = getColorPastelById(emp.colorId);
                    return (
                      <div
                        key={emp.id}
                        className="flex items-center justify-between gap-2 rounded px-1.5 py-1 text-xs text-slate-500"
                      >
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span
                            className="h-3 w-3 shrink-0 rounded-full border opacity-60"
                            style={{ backgroundColor: col.hex, borderColor: col.border }}
                          />
                          <span className="truncate">{emp.nombre}</span>
                        </div>
                        <button
                          type="button"
                          title="Reactivar empresa"
                          onClick={() => void handleToggleEstado(emp)}
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-blue-600 hover:bg-blue-50"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Reactivar
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="border-t border-slate-200 p-2">
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setEmpresaEditando(null);
                setModalOpen(true);
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Nueva Empresa
            </button>
          </div>
        </div>
      ) : null}

      <EmpresaModal
        open={modalOpen}
        empresa={empresaEditando}
        onClose={() => {
          setModalOpen(false);
          setEmpresaEditando(null);
        }}
        onSaved={(emp, isEdit) => {
          setModalOpen(false);
          setEmpresaEditando(null);
          void reloadConfig();
          toast.success(
            isEdit ? 'Empresa actualizada' : 'Empresa creada',
            isEdit
              ? `Se actualizaron los datos de "${emp.nombre}".`
              : `Se creó "${emp.nombre}" con su inventario independiente.`
          );
        }}
      />
    </div>
  );
}
