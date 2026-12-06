import Decimal from 'decimal.js';
import type {
  SubtipoAjusteManual,
  SubtipoSalida,
  TipoMovimiento
} from '@shared/constants/enums';
import type { StatusBadgeVariant } from '@renderer/components/ui';

export const UiDecimal = Decimal.clone({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP
});

export function toUiDecimal(value: string | number | null | undefined): Decimal {
  if (value === null || value === undefined || value === '') {
    return new UiDecimal(0);
  }
  try {
    const d = new UiDecimal(String(value).trim());
    return d.isFinite() ? d : new UiDecimal(0);
  } catch {
    return new UiDecimal(0);
  }
}

export function isValidDecimalString(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  return /^\d+(\.\d+)?$/.test(trimmed);
}

export function validarCantidadInput(
  raw: string,
  permiteDecimales: boolean,
  unidadAbreviatura: string,
  decimalesCantidad: number
): string | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return 'Ingresa una cantidad.';
  }
  if (!isValidDecimalString(trimmed)) {
    return 'Cantidad numérica inválida.';
  }
  const d = toUiDecimal(trimmed);
  if (d.lte(0)) {
    return 'La cantidad debe ser mayor a 0.';
  }
  const decPlaces = d.decimalPlaces();
  if (!permiteDecimales && decPlaces > 0) {
    return `La unidad (${unidadAbreviatura}) no admite decimales.`;
  }
  if (permiteDecimales && decPlaces > decimalesCantidad) {
    return `Máximo ${decimalesCantidad} decimales permitidos.`;
  }
  return null;
}

export function validarMontoNoNegativoInput(raw: string, etiqueta: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return `Ingresa ${etiqueta}.`;
  }
  if (!isValidDecimalString(trimmed)) {
    return `${etiqueta} inválido.`;
  }
  const d = toUiDecimal(trimmed);
  if (d.lt(0)) {
    return `${etiqueta} debe ser mayor o igual a 0.`;
  }
  return null;
}

export function dateTimeLocalToIso(localValue: string): string {
  const trimmed = localValue.trim();
  if (!trimmed) {
    return new Date().toISOString();
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return new Date().toISOString();
  }
  return parsed.toISOString();
}

export const TIPO_MOVIMIENTO_LABEL: Record<TipoMovimiento, string> = {
  ENTRADA: 'Entrada',
  SALIDA: 'Salida',
  AJUSTE_ENTRADA: 'Ajuste (+)',
  AJUSTE_SALIDA: 'Ajuste (-)',
  TRASLADO: 'Traslado',
  ANULACION: 'Anulación'
};

export const TIPO_MOVIMIENTO_BADGE: Record<TipoMovimiento, StatusBadgeVariant> = {
  ENTRADA: 'success',
  SALIDA: 'info',
  AJUSTE_ENTRADA: 'success',
  AJUSTE_SALIDA: 'warning',
  TRASLADO: 'neutral',
  ANULACION: 'danger'
};

export const SUBTIPO_SALIDA_OPTIONS: Array<{ value: SubtipoSalida; label: string }> = [
  { value: 'VENTA', label: 'Venta' },
  { value: 'CONSUMO_INTERNO', label: 'Consumo Interno' },
  { value: 'MUESTRA', label: 'Muestra' }
];

export const SUBTIPO_AJUSTE_OPTIONS: Array<{ value: SubtipoAjusteManual; label: string }> = [
  { value: 'MERMA', label: 'Merma' },
  { value: 'DANO', label: 'Daño' },
  { value: 'ROBO', label: 'Robo' },
  { value: 'VENCIMIENTO', label: 'Vencimiento' },
  { value: 'SOBRANTE', label: 'Sobrante' }
];

export const SUBTIPO_LABEL: Record<string, string> = {
  VENTA: 'Venta',
  CONSUMO_INTERNO: 'Consumo interno',
  MUESTRA: 'Muestra',
  MERMA: 'Merma',
  DANO: 'Daño',
  ROBO: 'Robo',
  VENCIMIENTO: 'Vencimiento',
  SOBRANTE: 'Sobrante',
  TOMA_FISICA: 'Toma física'
};

export function getSubtipoLabel(subtipo: string | null | undefined): string {
  if (!subtipo) return '';
  return SUBTIPO_LABEL[subtipo] ?? subtipo;
}
