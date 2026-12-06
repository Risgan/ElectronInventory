import Decimal from 'decimal.js';
import { DEFAULTS_SISTEMA } from '../../shared/constants/defaults';
import { maxDecimal, normalizeZero, toDecimal, ZERO } from './decimal';

const ESCALA_COSTO = DEFAULTS_SISTEMA.DECIMALES_COSTO_INTERNO;

function redondearCosto(valor: Decimal): Decimal {
  return normalizeZero(valor.toDecimalPlaces(ESCALA_COSTO, Decimal.ROUND_HALF_UP));
}

/**
 * Calcula el nuevo Costo Promedio Ponderado (CPP) tras una entrada de inventario.
 * Reglas exactas de 01-reglas-negocio.md (Sección 2.1):
 * 1. Stock global > 0: ((S_G * C_act) + (Q_ent * C_ent)) / (S_G + Q_ent)
 * 2. Stock global == 0: C_ent
 * 3. Stock global < 0:
 *    - Si S_G + Q_ent > 0: C_ent
 *    - Si S_G + Q_ent <= 0: C_ent si C_ent > 0; de lo contrario conserva C_act
 */
export function calcularCppEntrada(params: {
  stockGlobalActual: Decimal;
  costoActual: Decimal;
  cantidadEntrada: Decimal;
  costoEntrada: Decimal;
}): Decimal {
  const sg = toDecimal(params.stockGlobalActual);
  const cAct = toDecimal(params.costoActual);
  const qEnt = toDecimal(params.cantidadEntrada);
  const cEnt = toDecimal(params.costoEntrada);

  if (sg.gt(0)) {
    const valorAnterior = sg.times(cAct);
    const valorEntrada = qEnt.times(cEnt);
    const nuevoStock = sg.plus(qEnt);
    return redondearCosto(valorAnterior.plus(valorEntrada).dividedBy(nuevoStock));
  }

  if (sg.isZero()) {
    return redondearCosto(cEnt);
  }

  // Stock global previo negativo (S_G < 0)
  const stockResultante = sg.plus(qEnt);
  if (stockResultante.gt(0)) {
    return redondearCosto(cEnt);
  }

  return cEnt.gt(0) ? redondearCosto(cEnt) : redondearCosto(cAct);
}

/**
 * Calcula el nuevo CPP al anular una entrada (o ajuste de entrada) al costo original.
 * Reglas exactas de 01-reglas-negocio.md (Sección 2.4.1):
 * - S_G_nuevo = S_G - Q_orig
 * - Si S_G_nuevo > 0: max(0, ((S_G * C_act) - (Q_orig * C_orig)) / S_G_nuevo)
 * - Si S_G_nuevo <= 0: 0
 */
export function calcularCppAnulacionEntrada(params: {
  stockGlobalActual: Decimal;
  costoActual: Decimal;
  cantidadOriginal: Decimal;
  costoOriginal: Decimal;
}): Decimal {
  const sg = toDecimal(params.stockGlobalActual);
  const cAct = toDecimal(params.costoActual);
  const qOrig = toDecimal(params.cantidadOriginal);
  const cOrig = toDecimal(params.costoOriginal);

  const sgNuevo = sg.minus(qOrig);
  if (sgNuevo.lte(0)) {
    return ZERO;
  }

  const valorNuevo = sg.times(cAct).minus(qOrig.times(cOrig));
  const cppCalculado = valorNuevo.dividedBy(sgNuevo);
  return redondearCosto(maxDecimal(ZERO, cppCalculado));
}

export function calcularValorTotal(
  cantidad: Decimal,
  costoUnitario: Decimal,
  decimalesMoneda: number
): Decimal {
  return normalizeZero(
    toDecimal(cantidad)
      .times(costoUnitario)
      .toDecimalPlaces(decimalesMoneda, Decimal.ROUND_HALF_UP)
  );
}
