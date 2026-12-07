import { useState } from 'react';
import {
  AlertCircle,
  Boxes,
  Building2,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FolderTree,
  Layers,
  Package,
  Ruler,
  Upload,
  Users,
  Warehouse
} from 'lucide-react';
import type { EntidadExcel, ImportarExcelResult } from '@shared/types/importacion.types';
import { Button, Card, CardBody, CardHeader, StatusBadge, useToast } from '../../components/ui';
import { useConfig } from '../../context/ConfigContext';

interface EntidadCardDef {
  id: Exclude<EntidadExcel, 'todo'>;
  titulo: string;
  descripcion: string;
  columnas: string;
  icon: typeof Building2;
}

const ENTIDADES_INDIVIDUALES: readonly EntidadCardDef[] = [
  {
    id: 'empresas',
    titulo: 'Empresas',
    descripcion: 'Crea o actualiza las empresas del contador con su NIT y color pastel identificador.',
    columnas: 'nombre, nit, color_id',
    icon: Building2
  },
  {
    id: 'categorias',
    titulo: 'Categorías y Subcategorías',
    descripcion: 'Importa categorías raíz y subcategorías de nivel 2 automáticamente en orden.',
    columnas: 'nombre, categoria_padre',
    icon: FolderTree
  },
  {
    id: 'unidades',
    titulo: 'Unidades de Medida',
    descripcion: 'Administra unidades (UND, KG, LT, CAJ, DOC) indicando si permiten decimales.',
    columnas: 'nombre, abreviatura, permite_decimales',
    icon: Ruler
  },
  {
    id: 'bodegas',
    titulo: 'Bodegas / Ubicaciones',
    descripcion: 'Registra múltiples sedes, estanterías o almacenes físicos.',
    columnas: 'nombre, ubicacion, descripcion, es_principal',
    icon: Warehouse
  },
  {
    id: 'terceros',
    titulo: 'Terceros (Proveedores y Clientes)',
    descripcion: 'Directorio unificado clasificado como PROVEEDOR, CLIENTE o AMBOS por documento.',
    columnas: 'tipo, documento, nombre, telefono, email, direccion',
    icon: Users
  },
  {
    id: 'productos',
    titulo: 'Catálogo de Productos',
    descripcion: 'Carga masiva de referencias, códigos de barras, precios y mínimos/máximos.',
    columnas: 'sku, codigo_barras, nombre, categoria, unidad, marca, stock_min, stock_max, costo_promedio, precio_venta',
    icon: Package
  },
  {
    id: 'inventario',
    titulo: 'Inventario Inicial (Stock)',
    descripcion: 'Carga existencias iniciales generando un documento formal de Ajuste de Entrada en el Kardex.',
    columnas: 'sku, bodega, cantidad, costo_unitario, observacion',
    icon: Boxes
  }
];

export function ImportarExportarTab() {
  const { reloadConfig, empresaActiva } = useConfig();
  const toast = useToast();

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [ultimoResultado, setUltimoResultado] = useState<ImportarExcelResult | null>(null);

  const handlePlantilla = async (entidad: EntidadExcel, titulo: string) => {
    const key = `tpl:${entidad}`;
    setBusyKey(key);
    try {
      const res = await window.api.importacion.descargarPlantilla({ entidad });
      if (!res.ok) {
        toast.error('No se pudo generar la plantilla', res.error.mensaje);
        return;
      }
      if (!res.data.cancelado) {
        toast.success('Plantilla Excel generada', `Plantilla de ${titulo} lista para diligenciar.`);
      }
    } catch {
      toast.error('Error al generar la plantilla Excel.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleExportar = async (entidad: EntidadExcel, titulo: string) => {
    const key = `exp:${entidad}`;
    setBusyKey(key);
    try {
      const res = await window.api.importacion.exportarDatos({ entidad });
      if (!res.ok) {
        toast.error('No se pudo exportar a Excel', res.error.mensaje);
        return;
      }
      if (!res.data.cancelado) {
        toast.success(
          'Exportación completada',
          `${titulo}: ${res.data.totalRegistros ?? 0} registros exportados en formato compatible.`
        );
      }
    } catch {
      toast.error('Error al exportar los datos a Excel.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleImportar = async (entidad: EntidadExcel, titulo: string) => {
    const key = `imp:${entidad}`;
    setBusyKey(key);
    try {
      const res = await window.api.importacion.importarExcel({ entidad });
      if (!res.ok) {
        toast.error('Error al importar Excel', res.error.mensaje);
        return;
      }
      if (res.data.cancelado) {
        return;
      }

      setUltimoResultado(res.data);

      // Si se importaron empresas o libro completo, refrescar contexto global
      if (entidad === 'empresas' || entidad === 'todo') {
        await reloadConfig();
      }

      const totalCreados = res.data.resumen.reduce((acc, r) => acc + r.creados, 0);
      const totalActualizados = res.data.resumen.reduce((acc, r) => acc + r.actualizados, 0);
      const totalErrores = res.data.errores.length;

      if (totalErrores > 0) {
        toast.warning(
          `Importación de ${titulo} con observaciones`,
          `Creados: ${totalCreados}, Actualizados: ${totalActualizados}, Errores: ${totalErrores}.`
        );
      } else {
        toast.success(
          `Importación de ${titulo} completada`,
          `Creados: ${totalCreados}, Actualizados: ${totalActualizados}.`
        );
      }
    } catch {
      toast.error('Ocurrió un error inesperado al importar el archivo Excel.');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Tarjeta destacada: Libro completo multi-hoja */}
      <Card className="border-blue-200 bg-gradient-to-r from-blue-50/60 via-white to-white">
        <CardHeader
          title="Libro Completo Excel (Todas las entidades en un solo archivo)"
          subtitle={`Empresa activa: ${empresaActiva?.nombre ?? 'Actual'}. Incluye hojas en orden: Empresas, Categorías, Unidades, Bodegas, Terceros, Productos e Inventario Inicial.`}
          action={
            <StatusBadge variant="info" dot={false}>
              Multi-hoja .xlsx
            </StatusBadge>
          }
        />
        <CardBody className="flex flex-wrap items-center gap-3">
          <Button
            variant="secondary"
            leftIcon={<FileSpreadsheet className="h-4 w-4" />}
            loading={busyKey === 'tpl:todo'}
            loadingText="Generando..."
            disabled={busyKey !== null}
            onClick={() => void handlePlantilla('todo', 'Libro Completo')}
          >
            Descargar Plantilla Completa
          </Button>
          <Button
            variant="secondary"
            leftIcon={<Download className="h-4 w-4" />}
            loading={busyKey === 'exp:todo'}
            loadingText="Exportando..."
            disabled={busyKey !== null}
            onClick={() => void handleExportar('todo', 'Libro Completo')}
          >
            Exportar Todo a Excel
          </Button>
          <Button
            variant="primary"
            leftIcon={<Upload className="h-4 w-4" />}
            loading={busyKey === 'imp:todo'}
            loadingText="Importando..."
            disabled={busyKey !== null}
            onClick={() => void handleImportar('todo', 'Libro Completo')}
          >
            Importar Libro Completo
          </Button>
        </CardBody>
      </Card>

      {/* Resultado de la última importación */}
      {ultimoResultado ? (
        <Card
          className={
            ultimoResultado.errores.length > 0 ? 'border-amber-200' : 'border-emerald-200'
          }
        >
          <CardHeader
            title="Resultado de la última importación"
            subtitle={ultimoResultado.rutaArchivo}
            action={
              <Button variant="ghost" size="sm" onClick={() => setUltimoResultado(null)}>
                Ocultar
              </Button>
            }
          />
          <CardBody className="space-y-4">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                    <th className="px-3 py-2">Hoja</th>
                    <th className="px-3 py-2 text-right">Creados</th>
                    <th className="px-3 py-2 text-right">Actualizados</th>
                    <th className="px-3 py-2 text-right">Omitidos</th>
                    <th className="px-3 py-2 text-right">Errores</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ultimoResultado.resumen.map((r) => (
                    <tr key={r.hoja}>
                      <td className="px-3 py-2 font-medium text-slate-900">{r.hoja}</td>
                      <td className="px-3 py-2 text-right font-semibold text-emerald-700 tabular-nums">
                        {r.creados}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold text-blue-700 tabular-nums">
                        {r.actualizados}
                      </td>
                      <td className="px-3 py-2 text-right text-slate-500 tabular-nums">
                        {r.omitidos}
                      </td>
                      <td
                        className={`px-3 py-2 text-right font-semibold tabular-nums ${
                          r.errores > 0 ? 'text-red-600' : 'text-slate-400'
                        }`}
                      >
                        {r.errores}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {ultimoResultado.movimientosGenerados &&
            ultimoResultado.movimientosGenerados.length > 0 ? (
              <div className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  Movimientos contables de inventario inicial generados en Kardex:{' '}
                  <strong className="font-mono">
                    {ultimoResultado.movimientosGenerados.join(', ')}
                  </strong>
                </span>
              </div>
            ) : null}

            {ultimoResultado.errores.length > 0 ? (
              <div className="space-y-1.5 rounded-md border border-red-200 bg-red-50/70 p-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-red-800">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>Filas con error ({ultimoResultado.errores.length})</span>
                </div>
                <ul className="max-h-48 space-y-1 overflow-y-auto text-xs text-red-800">
                  {ultimoResultado.errores.map((e, idx) => (
                    <li key={`${e.hoja}-${e.fila}-${idx}`}>
                      <strong className="font-mono">
                        [{e.hoja} · Fila {e.fila}]
                      </strong>{' '}
                      {e.mensaje}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </CardBody>
        </Card>
      ) : null}

      {/* Tarjetas por entidad individual */}
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
          <Layers className="h-3.5 w-3.5" />
          <span>Importación y Exportación por Módulo Individual</span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {ENTIDADES_INDIVIDUALES.map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.id}>
                <CardBody className="flex h-full flex-col justify-between gap-4 p-4">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-slate-100 text-slate-700">
                        <Icon className="h-4 w-4" />
                      </span>
                      <h3 className="text-sm font-semibold text-slate-900">{item.titulo}</h3>
                    </div>
                    <p className="text-xs text-slate-600">{item.descripcion}</p>
                    <p className="rounded bg-slate-50 px-2 py-1 font-mono text-[11px] text-slate-500">
                      Columnas: {item.columnas}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon={<FileSpreadsheet className="h-3.5 w-3.5" />}
                      loading={busyKey === `tpl:${item.id}`}
                      disabled={busyKey !== null}
                      onClick={() => void handlePlantilla(item.id, item.titulo)}
                    >
                      Plantilla
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon={<Download className="h-3.5 w-3.5" />}
                      loading={busyKey === `exp:${item.id}`}
                      disabled={busyKey !== null}
                      onClick={() => void handleExportar(item.id, item.titulo)}
                    >
                      Exportar
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      leftIcon={<Upload className="h-3.5 w-3.5" />}
                      loading={busyKey === `imp:${item.id}`}
                      disabled={busyKey !== null}
                      onClick={() => void handleImportar(item.id, item.titulo)}
                    >
                      Importar
                    </Button>
                  </div>
                </CardBody>
              </Card>
            );
          })}
        </div>
      </div>
    </div>
  );
}
