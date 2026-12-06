import { useEffect, useState, type FormEvent } from 'react';
import { Building2, Check, ImagePlus, Save, Trash2 } from 'lucide-react';
import {
  PALETA_COLORES_EMPRESA,
  getColorPastelById
} from '@shared/constants/paleta-colores';
import { Button, Card, CardBody, CardHeader, Input, useToast } from '../../components/ui';
import { useConfig } from '../../context/ConfigContext';

export function PerfilEmpresaTab() {
  const { config, empresaActiva, reloadConfig } = useConfig();
  const toast = useToast();

  const [empresaNombre, setEmpresaNombre] = useState(config.empresaNombre);
  const [empresaNit, setEmpresaNit] = useState(config.empresaNit ?? '');
  const [empresaDireccion, setEmpresaDireccion] = useState(config.empresaDireccion ?? '');
  const [empresaTelefono, setEmpresaTelefono] = useState(config.empresaTelefono ?? '');
  const [empresaLogoPath, setEmpresaLogoPath] = useState<string | null>(config.empresaLogoPath);
  const [monedaCodigo, setMonedaCodigo] = useState(config.monedaCodigo);
  const [monedaSimbolo, setMonedaSimbolo] = useState(config.monedaSimbolo);
  const [colorId, setColorId] = useState<string>(empresaActiva?.colorId ?? 'azul-niebla');

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [selectingLogo, setSelectingLogo] = useState(false);

  useEffect(() => {
    setEmpresaNombre(config.empresaNombre);
    setEmpresaNit(config.empresaNit ?? '');
    setEmpresaDireccion(config.empresaDireccion ?? '');
    setEmpresaTelefono(config.empresaTelefono ?? '');
    setEmpresaLogoPath(config.empresaLogoPath);
    setMonedaCodigo(config.monedaCodigo);
    setMonedaSimbolo(config.monedaSimbolo);
    if (empresaActiva?.colorId) {
      setColorId(empresaActiva.colorId);
    }
  }, [config, empresaActiva?.colorId]);

  const colorSeleccionado = getColorPastelById(colorId);

  const handleSeleccionarLogo = async () => {
    setSelectingLogo(true);
    setError(null);
    try {
      const res = await window.api.configuracion.seleccionarLogo();
      if (res.ok && res.data) {
        setEmpresaLogoPath(res.data.rutaRelativa);
      } else if (!res.ok) {
        setError(res.error.mensaje);
      }
    } catch {
      setError('No fue posible seleccionar el logotipo.');
    } finally {
      setSelectingLogo(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!empresaNombre.trim()) {
      setError('El nombre de la empresa es obligatorio.');
      return;
    }
    if (!monedaCodigo.trim() || !monedaSimbolo.trim()) {
      setError('El código y símbolo de moneda son obligatorios.');
      return;
    }

    setSaving(true);
    try {
      const res = await window.api.configuracion.actualizarPerfil({
        empresaNombre: empresaNombre.trim(),
        empresaNit: empresaNit.trim() || null,
        empresaDireccion: empresaDireccion.trim() || null,
        empresaTelefono: empresaTelefono.trim() || null,
        empresaLogoPath,
        monedaCodigo: monedaCodigo.trim().toUpperCase(),
        monedaSimbolo: monedaSimbolo.trim()
      });

      if (res.ok) {
        if (empresaActiva && window.api?.empresas?.actualizar) {
          await window.api.empresas.actualizar({
            id: empresaActiva.id,
            nombre: empresaNombre.trim(),
            nit: empresaNit.trim() || null,
            colorId
          });
        }
        await reloadConfig();
        toast.success(
          'Perfil de empresa guardado',
          'Los cambios de datos, moneda y color se aplicaron correctamente.'
        );
      } else {
        setError(res.error.mensaje);
      }
    } catch {
      setError('Ocurrió un error al guardar el perfil de la empresa.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {error ? (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Datos de la empresa */}
        <Card className="lg:col-span-2">
          <CardHeader
            title="Datos de la Empresa y Moneda"
            subtitle="Esta información aparece en la barra lateral y en todos los comprobantes y reportes PDF."
          />
          <CardBody className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Nombre o Razón Social"
                required
                value={empresaNombre}
                onChange={(e) => setEmpresaNombre(e.target.value)}
                placeholder="Mi Empresa S.A.S."
              />
              <Input
                label="NIT / RUT"
                value={empresaNit}
                onChange={(e) => setEmpresaNit(e.target.value)}
                placeholder="Ej. 900.123.456-1"
                className="font-mono"
              />
              <Input
                label="Dirección"
                value={empresaDireccion}
                onChange={(e) => setEmpresaDireccion(e.target.value)}
                placeholder="Calle / Carrera / Ciudad"
              />
              <Input
                label="Teléfono"
                value={empresaTelefono}
                onChange={(e) => setEmpresaTelefono(e.target.value)}
                placeholder="Ej. +57 300 000 0000"
              />
            </div>

            <div className="border-t border-slate-200 pt-4">
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Moneda Principal
              </h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Código de moneda (ISO)"
                  required
                  value={monedaCodigo}
                  onChange={(e) => setMonedaCodigo(e.target.value)}
                  placeholder="COP"
                  helperText="Por defecto: COP (también USD, MXN, PEN, etc.)"
                  className="font-mono uppercase"
                />
                <Input
                  label="Símbolo de moneda"
                  required
                  value={monedaSimbolo}
                  onChange={(e) => setMonedaSimbolo(e.target.value)}
                  placeholder="$"
                  helperText="Se muestra junto a todas las cifras monetarias."
                  className="font-mono"
                />
              </div>
            </div>

            <div className="border-t border-slate-200 pt-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Color Identificador de la Empresa (24 tonos pasteles)
                </h3>
                <span
                  className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium"
                  style={{
                    backgroundColor: colorSeleccionado.bgSoft,
                    borderColor: colorSeleccionado.border,
                    color: colorSeleccionado.text
                  }}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: colorSeleccionado.hex }}
                  />
                  {colorSeleccionado.nombre}
                </span>
              </div>

              <div
                role="radiogroup"
                aria-label="Color identificador de la empresa"
                className="grid grid-cols-6 gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-8 md:grid-cols-12"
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
          </CardBody>
        </Card>

        {/* Logotipo y vista previa */}
        <Card>
          <CardHeader
            title="Logotipo de la Empresa"
            subtitle="Se incluye en encabezados de reportes y comprobantes PDF."
          />
          <CardBody className="space-y-4">
            <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 p-5 text-center">
              {empresaLogoPath ? (
                <img
                  src={`app-media://${empresaLogoPath}`}
                  alt="Logotipo de la empresa"
                  className="max-h-24 max-w-[180px] object-contain"
                />
              ) : (
                <div className="flex flex-col items-center gap-2 text-slate-400">
                  <Building2 className="h-10 w-10" />
                  <span className="text-xs">Sin logotipo configurado</span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                loading={selectingLogo}
                leftIcon={<ImagePlus className="h-3.5 w-3.5" />}
                onClick={() => void handleSeleccionarLogo()}
              >
                {empresaLogoPath ? 'Cambiar logo...' : 'Seleccionar logo...'}
              </Button>
              {empresaLogoPath ? (
                <Button
                  variant="ghost"
                  size="sm"
                  leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                  onClick={() => setEmpresaLogoPath(null)}
                  className="text-red-600 hover:bg-red-50 hover:text-red-700"
                >
                  Quitar logo
                </Button>
              ) : null}
            </div>

            {/* Vista previa compacta de encabezado PDF */}
            <div className="rounded-md border border-slate-200 bg-white p-3">
              <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Vista previa encabezado PDF
              </div>
              <div className="flex items-center gap-3">
                {empresaLogoPath ? (
                  <img
                    src={`app-media://${empresaLogoPath}`}
                    alt="Miniatura encabezado"
                    className="h-11 w-11 shrink-0 object-contain"
                  />
                ) : null}
                <div className="min-w-0 text-xs">
                  <div className="truncate font-bold text-slate-900">
                    {empresaNombre.trim() || 'Mi Empresa'}
                  </div>
                  {empresaNit.trim() ? (
                    <div className="truncate text-slate-600">NIT: {empresaNit.trim()}</div>
                  ) : null}
                  {empresaDireccion.trim() || empresaTelefono.trim() ? (
                    <div className="truncate text-slate-500">
                      {[empresaDireccion.trim(), empresaTelefono.trim()]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          </CardBody>
        </Card>
      </div>

      <div className="flex justify-end">
        <Button
          type="submit"
          loading={saving}
          loadingText="Guardando..."
          leftIcon={<Save className="h-4 w-4" />}
        >
          Guardar Perfil
        </Button>
      </div>
    </form>
  );
}
