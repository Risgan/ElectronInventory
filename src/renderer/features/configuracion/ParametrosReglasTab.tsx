import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, Save } from 'lucide-react';
import { Button, Card, CardBody, CardHeader, Input, Select, useToast } from '../../components/ui';
import { useConfig } from '../../context/ConfigContext';

const DECIMALES_OPTIONS = [
  { value: '0', label: '0 decimales' },
  { value: '1', label: '1 decimal' },
  { value: '2', label: '2 decimales (Recomendado)' },
  { value: '3', label: '3 decimales' },
  { value: '4', label: '4 decimales' }
];

export function ParametrosReglasTab() {
  const { config, reloadConfig } = useConfig();
  const toast = useToast();

  const [permitirStockNegativo, setPermitirStockNegativo] = useState(
    config.permitirStockNegativo
  );
  const [decimalesCantidad, setDecimalesCantidad] = useState(String(config.decimalesCantidad));
  const [decimalesMoneda, setDecimalesMoneda] = useState(String(config.decimalesMoneda));
  const [prefijoEntrada, setPrefijoEntrada] = useState(config.prefijoEntrada);
  const [prefijoSalida, setPrefijoSalida] = useState(config.prefijoSalida);
  const [prefijoAjuste, setPrefijoAjuste] = useState(config.prefijoAjuste);
  const [prefijoTraslado, setPrefijoTraslado] = useState(config.prefijoTraslado);
  const [prefijoTomaFisica, setPrefijoTomaFisica] = useState(config.prefijoTomaFisica);

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setPermitirStockNegativo(config.permitirStockNegativo);
    setDecimalesCantidad(String(config.decimalesCantidad));
    setDecimalesMoneda(String(config.decimalesMoneda));
    setPrefijoEntrada(config.prefijoEntrada);
    setPrefijoSalida(config.prefijoSalida);
    setPrefijoAjuste(config.prefijoAjuste);
    setPrefijoTraslado(config.prefijoTraslado);
    setPrefijoTomaFisica(config.prefijoTomaFisica);
  }, [config]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (
      !prefijoEntrada.trim() ||
      !prefijoSalida.trim() ||
      !prefijoAjuste.trim() ||
      !prefijoTraslado.trim() ||
      !prefijoTomaFisica.trim()
    ) {
      setError('Todos los prefijos de numeración son obligatorios.');
      return;
    }

    setSaving(true);
    try {
      const res = await window.api.configuracion.actualizarParametros({
        decimalesCantidad: Number(decimalesCantidad),
        decimalesMoneda: Number(decimalesMoneda),
        permitirStockNegativo,
        prefijoEntrada: prefijoEntrada.trim(),
        prefijoSalida: prefijoSalida.trim(),
        prefijoAjuste: prefijoAjuste.trim(),
        prefijoTraslado: prefijoTraslado.trim(),
        prefijoTomaFisica: prefijoTomaFisica.trim(),
        backupAutomaticoAlCerrar: config.backupAutomaticoAlCerrar,
        rutaBackups: config.rutaBackups
      });

      if (res.ok) {
        await reloadConfig();
        toast.success(
          'Parámetros guardados',
          'Las nuevas reglas aplicarán para todas las operaciones futuras.'
        );
      } else {
        setError(res.error.mensaje);
      }
    } catch {
      setError('Ocurrió un error al guardar los parámetros.');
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

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Control de Stock */}
        <Card>
          <CardHeader
            title="Control de Existencias"
            subtitle="Define si se permiten salidas cuando no hay stock suficiente en bodega."
          />
          <CardBody className="space-y-4">
            <label className="flex cursor-pointer items-start justify-between gap-4 rounded-lg border border-slate-200 bg-slate-50 p-4 select-none">
              <div className="space-y-1">
                <div className="text-sm font-medium text-slate-900">Permitir stock negativo</div>
                <p className="text-xs text-slate-600">
                  Cuando está desactivado (por defecto), el sistema bloquea cualquier salida,
                  ajuste de salida o traslado que supere el stock disponible en bodega.
                </p>
              </div>
              <input
                type="checkbox"
                checked={permitirStockNegativo}
                onChange={(e) => setPermitirStockNegativo(e.target.checked)}
                className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300 text-blue-600 focus:ring-blue-500/30"
              />
            </label>

            <div className="flex items-start gap-2.5 rounded-md border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>
                No afecta anulaciones de entradas ni traslados, que siempre validan stock
                suficiente en la bodega destino.
              </span>
            </div>
          </CardBody>
        </Card>

        {/* Precisión numérica */}
        <Card>
          <CardHeader
            title="Precisión Numérica"
            subtitle="Configura la cantidad de decimales visibles en pantallas y reportes."
          />
          <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Decimales en cantidades"
              value={decimalesCantidad}
              onChange={(e) => setDecimalesCantidad(e.target.value)}
              options={DECIMALES_OPTIONS}
              helperText="Aplica a unidades que permiten decimales."
            />
            <Select
              label="Decimales en moneda"
              value={decimalesMoneda}
              onChange={(e) => setDecimalesMoneda(e.target.value)}
              options={DECIMALES_OPTIONS}
              helperText="Formato de precios, costos y totales."
            />
          </CardBody>
        </Card>
      </div>

      {/* Prefijos de numeración */}
      <Card>
        <CardHeader
          title="Prefijos de Numeración de Documentos"
          subtitle="Aplica únicamente a documentos nuevos. Los consecutivos históricos no se modifican."
        />
        <CardBody>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <Input
              label="Entradas"
              required
              value={prefijoEntrada}
              onChange={(e) => setPrefijoEntrada(e.target.value)}
              helperText={`Vista previa: ${prefijoEntrada.trim() || 'ENT-'}0001`}
              className="font-mono"
            />
            <Input
              label="Salidas"
              required
              value={prefijoSalida}
              onChange={(e) => setPrefijoSalida(e.target.value)}
              helperText={`Vista previa: ${prefijoSalida.trim() || 'SAL-'}0001`}
              className="font-mono"
            />
            <Input
              label="Ajustes"
              required
              value={prefijoAjuste}
              onChange={(e) => setPrefijoAjuste(e.target.value)}
              helperText={`Vista previa: ${prefijoAjuste.trim() || 'AJU-'}0001`}
              className="font-mono"
            />
            <Input
              label="Traslados"
              required
              value={prefijoTraslado}
              onChange={(e) => setPrefijoTraslado(e.target.value)}
              helperText={`Vista previa: ${prefijoTraslado.trim() || 'TRA-'}0001`}
              className="font-mono"
            />
            <Input
              label="Toma Física"
              required
              value={prefijoTomaFisica}
              onChange={(e) => setPrefijoTomaFisica(e.target.value)}
              helperText={`Vista previa: ${prefijoTomaFisica.trim() || 'TF-'}0001`}
              className="font-mono"
            />
          </div>
        </CardBody>
      </Card>

      <div className="flex justify-end">
        <Button
          type="submit"
          loading={saving}
          loadingText="Guardando..."
          leftIcon={<Save className="h-4 w-4" />}
        >
          Guardar Parámetros
        </Button>
      </div>
    </form>
  );
}
