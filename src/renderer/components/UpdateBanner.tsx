import { useEffect, useState } from 'react';
import { ArrowDownToLine, RefreshCw, Sparkles, X } from 'lucide-react';
import type { EstadoActualizacionDTO } from '@shared/types/actualizacion.types';
import { Button, useToast } from './ui';

export function UpdateBanner() {
  const toast = useToast();
  const [estado, setEstado] = useState<EstadoActualizacionDTO | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!window.api?.actualizacion) {
      return undefined;
    }

    let active = true;
    void window.api.actualizacion.obtenerEstado().then((res) => {
      if (active && res.ok) {
        setEstado(res.data);
      }
    });

    const unsubscribe = window.api.actualizacion.onEstadoCambio((nuevo) => {
      setEstado(nuevo);
      if (nuevo.estado === 'disponible' || nuevo.estado === 'descargada') {
        setDismissed(false);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  if (
    !estado ||
    dismissed ||
    (estado.estado !== 'disponible' &&
      estado.estado !== 'descargando' &&
      estado.estado !== 'descargada')
  ) {
    return null;
  }

  const handleDescargar = async () => {
    const res = await window.api.actualizacion.descargar();
    if (!res.ok) {
      toast.error('Error al descargar actualización', res.error.mensaje);
    }
  };

  const handleInstalar = async () => {
    const res = await window.api.actualizacion.instalar();
    if (!res.ok) {
      toast.error('No se pudo iniciar la instalación', res.error.mensaje);
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-200 bg-blue-50 px-6 py-2.5 text-xs text-blue-950">
      <div className="flex min-w-0 items-center gap-2.5">
        <Sparkles className="h-4 w-4 shrink-0 text-blue-600" />
        {estado.estado === 'disponible' ? (
          <span>
            Hay una nueva versión disponible:{' '}
            <strong className="font-semibold">v{estado.versionNueva}</strong>{' '}
            <span className="text-blue-700">(actual: v{estado.versionActual})</span>.
          </span>
        ) : null}

        {estado.estado === 'descargando' ? (
          <div className="flex items-center gap-3">
            <span>
              Descargando actualización{' '}
              <strong className="font-semibold">v{estado.versionNueva}</strong>...{' '}
              <span className="tabular-nums font-semibold">{estado.porcentaje ?? 0}%</span>
            </span>
            <div className="h-2 w-32 overflow-hidden rounded-full bg-blue-200">
              <div
                className="h-full bg-blue-600 transition-all duration-200"
                style={{ width: `${estado.porcentaje ?? 0}%` }}
              />
            </div>
          </div>
        ) : null}

        {estado.estado === 'descargada' ? (
          <span>
            La versión <strong className="font-semibold">v{estado.versionNueva}</strong> está
            lista para instalar. Tus datos y empresas se conservarán intactos.
          </span>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {estado.estado === 'disponible' ? (
          <>
            <Button
              size="sm"
              leftIcon={<ArrowDownToLine className="h-3.5 w-3.5" />}
              onClick={() => void handleDescargar()}
            >
              Descargar actualización
            </Button>
            <button
              type="button"
              title="Recordar después"
              onClick={() => setDismissed(true)}
              className="rounded p-1 text-blue-700 hover:bg-blue-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </>
        ) : null}

        {estado.estado === 'descargada' ? (
          <Button
            size="sm"
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={() => void handleInstalar()}
          >
            Reiniciar e instalar ahora
          </Button>
        ) : null}
      </div>
    </div>
  );
}
