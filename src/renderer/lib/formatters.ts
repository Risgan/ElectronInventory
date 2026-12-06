export interface CurrencyFormatOptions {
  simbolo?: string;
  decimales?: number;
}

export interface QuantityFormatOptions {
  permiteDecimales?: boolean;
  decimales?: number;
}

const ES_CO_LOCALE = 'es-CO';

function clampDecimals(decimales: number | undefined, fallback: number): number {
  if (typeof decimales !== 'number' || Number.isNaN(decimales)) {
    return fallback;
  }
  return Math.max(0, Math.min(4, Math.trunc(decimales)));
}

function parseNumericValue(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  const normalized = value.trim().replace(/\s+/g, '');
  if (normalized.length === 0) {
    return null;
  }
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Formatea valores monetarios en locale es-CO con símbolo y decimales dinámicos
 * provenientes de la tabla `configuracion` (por defecto `$` y 2 decimales: `$ 1.250.000,00`).
 */
export function formatCurrency(
  value: string | number | null | undefined,
  options: CurrencyFormatOptions = {}
): string {
  const simbolo = (options.simbolo ?? '$').trim() || '$';
  const decimales = clampDecimals(options.decimales, 2);
  const numeric = parseNumericValue(value);

  if (numeric === null) {
    const zeroFormatted = new Intl.NumberFormat(ES_CO_LOCALE, {
      minimumFractionDigits: decimales,
      maximumFractionDigits: decimales,
    }).format(0);
    return `${simbolo} ${zeroFormatted}`;
  }

  const isNegative = numeric < 0;
  const absFormatted = new Intl.NumberFormat(ES_CO_LOCALE, {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  }).format(Math.abs(numeric));

  return isNegative ? `-${simbolo} ${absFormatted}` : `${simbolo} ${absFormatted}`;
}

/**
 * Formatea cantidades numéricas en locale es-CO respetando `unidades_medida.permite_decimales`
 * y `configuracion.decimales_cantidad`.
 */
export function formatQuantity(
  value: string | number | null | undefined,
  options: QuantityFormatOptions = {}
): string {
  const permiteDecimales = options.permiteDecimales ?? true;
  const decimales = permiteDecimales ? clampDecimals(options.decimales, 2) : 0;
  const numeric = parseNumericValue(value);

  if (numeric === null) {
    return '0';
  }

  return new Intl.NumberFormat(ES_CO_LOCALE, {
    minimumFractionDigits: permiteDecimales ? decimales : 0,
    maximumFractionDigits: permiteDecimales ? decimales : 0,
  }).format(numeric);
}

/**
 * Formatea enteros puros (ej. contador de referencias activas) con separador de miles es-CO.
 */
export function formatInteger(value: string | number | null | undefined): string {
  const numeric = parseNumericValue(value);
  if (numeric === null) {
    return '0';
  }
  return new Intl.NumberFormat(ES_CO_LOCALE, {
    maximumFractionDigits: 0,
  }).format(Math.trunc(numeric));
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function parseDate(input: string | Date | null | undefined): Date | null {
  if (!input) {
    return null;
  }
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : input;
  }
  const trimmed = input.trim();
  if (!trimmed) {
    return null;
  }

  // Si viene solo fecha YYYY-MM-DD, interpretarla en zona local para evitar desplazamiento de día
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]) - 1;
    const day = Number(dateOnlyMatch[3]);
    const d = new Date(year, month, day);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Formatea una fecha a `DD/MM/YYYY` para filtros y tablas resumidas.
 */
export function formatDate(input: string | Date | null | undefined): string {
  const date = parseDate(input);
  if (!date) {
    return '—';
  }
  return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${date.getFullYear()}`;
}

/**
 * Formatea fecha y hora a `DD/MM/YYYY HH:mm` para Kardex, historial de movimientos y PDF.
 */
export function formatDateTime(input: string | Date | null | undefined): string {
  const date = parseDate(input);
  if (!date) {
    return '—';
  }
  return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${date.getFullYear()} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

/**
 * Retorna una cadena `YYYY-MM-DD` en hora local para inputs `<input type="date">`.
 */
export function toLocalDateInputValue(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/**
 * Retorna una cadena `YYYY-MM-DDTHH:mm` en hora local para inputs `<input type="datetime-local">`.
 */
export function toLocalDateTimeInputValue(date: Date = new Date()): string {
  return `${toLocalDateInputValue(date)}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}
