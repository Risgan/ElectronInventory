import { describe, expect, it } from 'vitest';
import {
  calcularCppAnulacionEntrada,
  calcularCppEntrada,
  calcularValorTotal
} from '../../src/main/core/cpp';
import { add, formatCosto, formatMoneda, toDecimal } from '../../src/main/core/decimal';

describe('Aritmética decimal exacta y Costo Promedio Ponderado (CPP)', () => {
  it('evita errores de punto flotante IEEE 754', () => {
    expect(add('0.1', '0.2').toFixed()).toBe('0.3');
    const total = calcularValorTotal(toDecimal('3'), toDecimal('0.1'), 2);
    expect(formatMoneda(total, 2)).toBe('0.30');
  });

  it('calcula CPP en entrada con stock inicial 0', () => {
    const cpp = calcularCppEntrada({
      stockGlobalActual: toDecimal('0'),
      costoActual: toDecimal('0'),
      cantidadEntrada: toDecimal('10'),
      costoEntrada: toDecimal('1250.50')
    });
    expect(formatCosto(cpp)).toBe('1250.5');
  });

  it('calcula CPP ponderado con stock previo positivo y redondeo ROUND_HALF_UP a 4 decimales', () => {
    // (10 * 1000 + 20 * 1300) / 30 = 36000 / 30 = 1200
    const cpp1 = calcularCppEntrada({
      stockGlobalActual: toDecimal('10'),
      costoActual: toDecimal('1000'),
      cantidadEntrada: toDecimal('20'),
      costoEntrada: toDecimal('1300')
    });
    expect(formatCosto(cpp1)).toBe('1200');

    // (1 * 100 + 2 * 101) / 3 = 302 / 3 = 100.666666... -> 100.6667
    const cpp2 = calcularCppEntrada({
      stockGlobalActual: toDecimal('1'),
      costoActual: toDecimal('100'),
      cantidadEntrada: toDecimal('2'),
      costoEntrada: toDecimal('101')
    });
    expect(formatCosto(cpp2)).toBe('100.6667');
  });

  it('maneja correctamente stock previo negativo', () => {
    // Stock -5 + entrada 10 = +5 (> 0) => adopta costo de entrada
    const cppPos = calcularCppEntrada({
      stockGlobalActual: toDecimal('-5'),
      costoActual: toDecimal('900'),
      cantidadEntrada: toDecimal('10'),
      costoEntrada: toDecimal('1100')
    });
    expect(formatCosto(cppPos)).toBe('1100');

    // Stock -10 + entrada 4 = -6 (<= 0) y C_ent > 0 => adopta C_ent
    const cppNegConCosto = calcularCppEntrada({
      stockGlobalActual: toDecimal('-10'),
      costoActual: toDecimal('900'),
      cantidadEntrada: toDecimal('4'),
      costoEntrada: toDecimal('1050')
    });
    expect(formatCosto(cppNegConCosto)).toBe('1050');

    // Stock -10 + entrada 4 = -6 (<= 0) y C_ent = 0 => conserva C_act
    const cppNegSinCosto = calcularCppEntrada({
      stockGlobalActual: toDecimal('-10'),
      costoActual: toDecimal('900'),
      cantidadEntrada: toDecimal('4'),
      costoEntrada: toDecimal('0')
    });
    expect(formatCosto(cppNegSinCosto)).toBe('900');
  });

  it('recalcula CPP al anular una entrada al costo original', () => {
    // Stock actual 30 a CPP 1200 (= 36000). Anulamos entrada de 20 a 1300 (= 26000)
    // Quedan 10 unidades por valor 10000 => CPP = 1000
    const cppRevertido = calcularCppAnulacionEntrada({
      stockGlobalActual: toDecimal('30'),
      costoActual: toDecimal('1200'),
      cantidadOriginal: toDecimal('20'),
      costoOriginal: toDecimal('1300')
    });
    expect(formatCosto(cppRevertido)).toBe('1000');

    // Si el saldo resultante queda en 0 => CPP = 0
    const cppCero = calcularCppAnulacionEntrada({
      stockGlobalActual: toDecimal('10'),
      costoActual: toDecimal('1000'),
      cantidadOriginal: toDecimal('10'),
      costoOriginal: toDecimal('1000')
    });
    expect(formatCosto(cppCero)).toBe('0');
  });
});
