import { useEffect, useState, type FormEvent } from 'react';
import { Building2, Check } from 'lucide-react';
import {
  COLOR_EMPRESA_DEFAULT_ID,
  PALETA_COLORES_EMPRESA,
  getColorPastelById
} from '@shared/constants/paleta-colores';
import type { EmpresaDTO } from '@shared/types/empresas.types';
import { Button, Input, Modal } from './ui';

export interface EmpresaModalProps {
  open: boolean;
  empresa: EmpresaDTO | null;
  onClose: () => void;
  onSaved: (empresa: EmpresaDTO, isEdit: boolean) => void;
}

export function EmpresaModal({ open, empresa, onClose, onSaved }: EmpresaModalProps) {
  const isEdit = Boolean(empresa);

  const [nombre, setNombre] = useState('');
  const [nit, setNit] = useState('');
  const [colorId, setColorId] = useState<string>(COLOR_EMPRESA_DEFAULT_ID);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (empresa) {
      setNombre(empresa.nombre);
      setNit(empresa.nit ?? '');
      setColorId(empresa.colorId);
    } else {
      setNombre('');
      setNit('');
      // Sugerir un color distinto al por defecto para nuevas empresas
      setColorId(PALETA_COLORES_EMPRESA[Math.floor(Math.random() * PALETA_COLORES_EMPRESA.length)].id);
    }
  }, [open, empresa]);

  const colorSeleccionado = getColorPastelById(colorId);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const nombreLimpio = nombre.trim();
    if (!nombreLimpio) {
      setError('El nombre de la empresa es obligatorio.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      if (isEdit && empresa) {
        const res = await window.api.empresas.actualizar({
          id: empresa.id,
          nombre: nombreLimpio,
          nit: nit.trim() || null,
          colorId
        });
        if (!res.ok) {
          setError(res.error.mensaje);
          return;
        }
        onSaved(res.data.empresa, true);
      } else {
        const res = await window.api.empresas.crear({
          nombre: nombreLimpio,
          nit: nit.trim() || null,
          colorId,
          seleccionarAlCrear: true
        });
        if (!res.ok) {
          setError(res.error.mensaje);
          return;
        }
        onSaved(res.data.empresa, false);
      }
    } catch {
      setError('No fue posible guardar la empresa.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={saving ? () => undefined : onClose}
      title={isEdit ? `Editar Empresa — ${empresa?.nombre}` : 'Nueva Empresa'}
      description={
        isEdit
          ? 'Actualice el nombre, NIT o el color identificador de esta empresa.'
          : 'Cada empresa maneja su propia base de datos SQLite, inventario, Kardex y respaldos completamente aislados.'
      }
      size="md"
      closeOnBackdrop={!saving}
      closeOnEsc={!saving}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button
            type="submit"
            form="empresa-form"
            loading={saving}
            loadingText="Guardando..."
          >
            {isEdit ? 'Guardar Cambios' : 'Crear y Abrir Empresa'}
          </Button>
        </>
      }
    >
      <form id="empresa-form" onSubmit={handleSubmit} className="space-y-4">
        {error ? (
          <div
            role="alert"
            className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
          >
            {error}
          </div>
        ) : null}

        {/* Vista previa en vivo del encabezado de la empresa */}
        <div
          className="flex items-center justify-between rounded-lg border px-3.5 py-2.5 transition-colors"
          style={{
            backgroundColor: colorSeleccionado.bgSoft,
            borderColor: colorSeleccionado.border,
            color: colorSeleccionado.text
          }}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border"
              style={{
                backgroundColor: colorSeleccionado.hex,
                borderColor: colorSeleccionado.border,
                color: colorSeleccionado.text
              }}
            >
              <Building2 className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">
                {nombre.trim() || 'Nombre de la empresa'}
              </p>
              <p className="truncate text-[11px] opacity-80">
                {nit.trim() ? `NIT: ${nit.trim()}` : 'Color identificador: ' + colorSeleccionado.nombre}
              </p>
            </div>
          </div>
          <span
            className="shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium"
            style={{
              backgroundColor: '#FFFFFF',
              borderColor: colorSeleccionado.border,
              color: colorSeleccionado.text
            }}
          >
            {colorSeleccionado.nombre}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            label="Nombre de la empresa"
            required
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Ej. Ferretería El Norte S.A.S."
            autoFocus
          />
          <Input
            label="NIT / RUT"
            value={nit}
            onChange={(e) => setNit(e.target.value)}
            placeholder="Opcional (ej. 900.123.456-7)"
          />
        </div>

        {/* Paleta de 24 colores pasteles */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-slate-700">
              Color identificador <span className="text-slate-400">(24 tonos pasteles)</span>
            </label>
            <span className="text-xs font-medium text-slate-600">{colorSeleccionado.nombre}</span>
          </div>

          <div
            role="radiogroup"
            aria-label="Paleta de colores pasteles"
            className="grid grid-cols-6 gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-8"
          >
            {PALETA_COLORES_EMPRESA.map((color) => {
              const selected = color.id === colorId;
              return (
                <button
                  key={color.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  title={color.nombre}
                  onClick={() => setColorId(color.id)}
                  className={[
                    'group relative flex h-8 w-full items-center justify-center rounded-md border transition-transform',
                    selected
                      ? 'scale-105 ring-2 ring-slate-700 ring-offset-1'
                      : 'hover:scale-105'
                  ].join(' ')}
                  style={{
                    backgroundColor: color.hex,
                    borderColor: color.border
                  }}
                >
                  {selected ? (
                    <Check className="h-4 w-4" style={{ color: color.text }} />
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      </form>
    </Modal>
  );
}
