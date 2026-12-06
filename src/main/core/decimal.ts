import Decimal from 'decimal.js';
import { DEFAULTS_SISTEMA } from '../../shared/constants/defaults';

export const MoneyDecimal = Decimal.clone({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP
});

export type DecimalInput = Decimal.Value;

export function toDecimal(value: DecimalInput): Decimal {
  return new MoneyDecimal(value);
}

export const ZERO = toDecimal(0);

export function normalizeZero(value: Decimal): Decimal {
  return value.isZero() ? ZERO : value;
}

export function add(a: DecimalInput, b: DecimalInput): Decimal {
  return normalizeZero(toDecimal(a).plus(b));
}

export function sub(a: DecimalInput, b: DecimalInput): Decimal {
  return normalizeZero(toDecimal(a).minus(b));
}

export function mul(a: DecimalInput, b: DecimalInput): Decimal {
  return normalizeZero(toDecimal(a).times(b));
}

export function div(a: DecimalInput, b: DecimalInput): Decimal {
  return normalizeZero(toDecimal(a).dividedBy(b));
}

export function abs(a: DecimalInput): Decimal {
  return normalizeZero(toDecimal(a).abs());
}

export function maxDecimal(a: DecimalInput, b: DecimalInput): Decimal {
  const da = toDecimal(a);
  const db = toDecimal(b);
  return da.gte(db) ? normalizeZero(da) : normalizeZero(db);
}

export function formatCosto(value: DecimalInput): string {
  const rounded = normalizeZero(
    toDecimal(value).toDecimalPlaces(
      DEFAULTS_SISTEMA.DECIMALES_COSTO_INTERNO,
      Decimal.ROUND_HALF_UP
    )
  );
  return rounded.toFixed();
}

export function formatMoneda(value: DecimalInput, decimalesMoneda: number): string {
  const rounded = normalizeZero(
    toDecimal(value).toDecimalPlaces(decimalesMoneda, Decimal.ROUND_HALF_UP)
  );
  return rounded.toFixed(decimalesMoneda);
}

export function formatCantidad(value: DecimalInput, decimalesCantidad: number): string {
  const rounded = normalizeZero(
    toDecimal(value).toDecimalPlaces(decimalesCantidad, Decimal.ROUND_HALF_UP)
  );
  return rounded.toFixed();
}

export function contarDecimalesSignificativos(value: DecimalInput): number {
  const d = normalizeZero(toDecimal(value));
  return d.decimalPlaces();
}
