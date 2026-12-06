import { useState, type FormEvent } from 'react';
import { Building2, Check, Sparkles } from 'lucide-react';
import {
  COLOR_EMPRESA_DEFAULT_ID,
  PALETA_COLORES_EMPRESA,
  getColorPastelById
} from '@shared/constants/paleta-colores';
import { Button, Input, useToast } from './ui';
import { useConfig } from '../context/ConfigContext';

export function PrimeraEmpresaScreen() {
  const { reloadConfig } = useConfig();
  const toast = useToast();

  const [nombre, setNombre] = useState('');
  const [nit, setNit] = useState('');
  const [colorId, setColorId] = useState<string>(COLOR_EMPRESA_DEFAULT_ID);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const colorSeleccionado = getColorPastelById(colorId);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const nombreLimpio = nombre.trim();
    if (!nombreLimpio) {
      setError('Escribe el nombre de tu primera empresa para comenzar.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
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
      await reloadConfig();
      toast.success(
        '¡Primera empresa creada!',
        `Ya puedes gestionar el inventario de "${res.data.empresa.nombre}".`
      );
    } catch {
      setError('No fue posible crear la empresa.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex min-h-screen w-screen items-center justify-center bg-slate-50 p-6 text-slate-900">
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg">
        {/* Franja pastel dinámica */}
        <div
          className="h-2 w-full transition-colors duration-200"
          style={{ backgroundColor: colorSeleccionado.hex }}
        />

        <div className="space-y-6 p-7">
          <div className="space-y-2 text-center">
            <div
              className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border shadow-sm transition-colors"
              style={{
                backgroundColor: colorSeleccionado.bgSoft,
                borderColor: colorSeleccionado.border,
                color: colorSeleccionado.text
              }}
            >
              <Building2 className="h-6 w-6" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              Bienvenido al Sistema de Inventario
            </h1>
            <p className="text-sm text-slate-500">
              Aún no tienes ninguna empresa registrada. Crea tu primera empresa para empezar;
              después podrás agregar más empresas, cada una con su propio inventario separado.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error ? (
              <div
                role="alert"
                className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
              >
                {error}
              </div>
            ) : null}

            {/* Vista previa en vivo */}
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
                  <Sparkles className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">
                    {nombre.trim() || 'Tu Primera Empresa'}
                  </p>
                  <p className="truncate text-[11px] opacity-80">
                    {nit.trim() ? `NIT: ${nit.trim()}` : `Color: ${colorSeleccionado.nombre}`}
                  </p>
                </div>
              </div>
              <span
                className="shrink-0 rounded-full border bg-white px-2.5 py-0.5 text-[11px] font-medium"
                style={{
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
                placeholder="Ej. Ferretería Central S.A.S."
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
                  Elige el color identificador <span className="text-slate-400">(24 tonos pasteles)</span>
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
                        'relative flex h-8 w-full items-center justify-center rounded-md border transition-transform',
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

            <div className="pt-2">
              <Button
                type="submit"
                className="w-full"
                loading={saving}
                loadingText="Creando empresa..."
              >
                Crear mi primera empresa y entrar
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
