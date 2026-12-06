import type Decimal from 'decimal.js';
import type { SubtipoAjuste, TipoMovimiento } from '../../shared/constants/enums';
import type {
  AnulacionRegistradaResult,
  AnularMovimientoInput,
  MovimientoRegistradoResult,
  RegistrarAjusteInput,
  RegistrarEntradaInput,
  RegistrarSalidaInput,
  RegistrarTrasladoInput
} from '../../shared/types/operaciones.types';
import type { ConciliacionTomaResult } from '../../shared/types/toma-fisica.types';
import type { AppDatabase } from '../db/connection';
import { generarConsecutivoTx } from './consecutivos';
import { calcularCppAnulacionEntrada, calcularCppEntrada, calcularValorTotal } from './cpp';
import {
  abs,
  add,
  contarDecimalesSignificativos,
  formatCantidad,
  formatCosto,
  formatMoneda,
  sub,
  toDecimal,
  ZERO
} from './decimal';
import { DomainError } from './errors';

export interface ConciliarTomaFisicaInput {
  idTomaFisica: number;
  observacion?: string | null;
}

interface ConfigMotorRow {
  decimales_cantidad: number;
  decimales_moneda: number;
  permitir_stock_negativo: number;
}

interface ProductoMotorRow {
  id: number;
  sku: string;
  nombre: string;
  costo_promedio: string;
  activo: number;
  permite_decimales: number;
}

interface BodegaMotorRow {
  id: number;
  nombre: string;
  activa: number;
}

interface TerceroMotorRow {
  id: number;
  tipo: 'PROVEEDOR' | 'CLIENTE' | 'AMBOS';
  nombre: string;
  activo: number;
}

interface StockRow {
  cantidad_actual: string;
}

interface MovimientoOriginalRow {
  id: number;
  consecutivo: string;
  tipo: TipoMovimiento;
  subtipo: string | null;
  fecha: string;
  id_tercero: number | null;
  id_bodega_origen: number | null;
  id_bodega_destino: number | null;
  estado: 'ACTIVO' | 'ANULADO';
}

interface MovimientoDetalleRow {
  id: number;
  id_producto: number;
  id_bodega: number;
  direccion: 'ENTRADA' | 'SALIDA';
  cantidad: string;
  costo_unitario: string;
  precio_unitario: string | null;
  valor_total: string;
}

interface TomaFisicaRow {
  id: number;
  consecutivo: string;
  id_bodega: number;
  estado: 'EN_PROGRESO' | 'CONCILIADA' | 'CANCELADA';
  observacion: string | null;
}

interface TomaFisicaDetalleRow {
  id: number;
  id_producto: number;
  stock_teorico: string;
  stock_fisico: string | null;
  diferencia: string | null;
  costo_unitario_momento: string;
  aprobado: number;
}

interface AjusteInternoInput {
  tipo: 'AJUSTE_ENTRADA' | 'AJUSTE_SALIDA';
  subtipo: SubtipoAjuste;
  idBodega: number;
  fecha: string;
  observacion: string;
  items: Array<{
    idProducto: number;
    cantidad: string;
    costoUnitario?: string | null;
  }>;
}

export class MotorContable {
  constructor(private readonly db: AppDatabase) {}

  registrarEntrada(input: RegistrarEntradaInput): MovimientoRegistradoResult {
    const tx = this.db.transaction((): MovimientoRegistradoResult => {
      if (!input.items || input.items.length === 0) {
        throw new DomainError('VALIDACION', 'Debe agregar al menos un producto a la entrada.');
      }

      const config = this.obtenerConfiguracion();
      this.validarTercero(input.idTercero, ['PROVEEDOR', 'AMBOS'], 'proveedor');
      this.validarBodegaActiva(input.idBodegaDestino, 'bodega destino');

      const consecutivo = generarConsecutivoTx(this.db, 'ENTRADA');
      const fecha = input.fecha.trim();

      const insertMov = this.db
        .prepare(
          `INSERT INTO movimientos (
            consecutivo, tipo, subtipo, fecha, numero_referencia,
            id_tercero, id_bodega_origen, id_bodega_destino, observacion, estado
          ) VALUES (?, 'ENTRADA', NULL, ?, ?, ?, NULL, ?, ?, 'ACTIVO')`
        )
        .run(
          consecutivo,
          fecha,
          input.numeroReferencia?.trim() || null,
          input.idTercero,
          input.idBodegaDestino,
          input.observacion?.trim() || null
        );

      const idMovimiento = insertMov.lastInsertRowid;
      let valorTotalDocumento = ZERO;

      for (const item of input.items) {
        const producto = this.validarProductoActivo(item.idProducto);
        const cantidad = this.validarCantidad(
          item.cantidad,
          producto,
          config.decimales_cantidad
        );
        const costoEntrada = this.validarDecimalNoNegativo(item.costoUnitario, 'costo unitario');

        const saldoAnteriorBodega = this.obtenerStockBodega(producto.id, input.idBodegaDestino);
        const saldoAnteriorGlobal = this.obtenerStockGlobal(producto.id);
        const costoActual = toDecimal(producto.costo_promedio);

        const nuevoCpp = calcularCppEntrada({
          stockGlobalActual: saldoAnteriorGlobal,
          costoActual,
          cantidadEntrada: cantidad,
          costoEntrada
        });

        const saldoPosteriorBodega = add(saldoAnteriorBodega, cantidad);
        const saldoPosteriorGlobal = add(saldoAnteriorGlobal, cantidad);
        const valorLinea = calcularValorTotal(cantidad, costoEntrada, config.decimales_moneda);
        valorTotalDocumento = add(valorTotalDocumento, valorLinea);

        this.upsertStockBodega(
          producto.id,
          input.idBodegaDestino,
          saldoPosteriorBodega,
          config.decimales_cantidad
        );
        this.actualizarCostoPromedio(producto.id, nuevoCpp);

        this.insertarDetalle({
          idMovimiento,
          idProducto: producto.id,
          idBodega: input.idBodegaDestino,
          direccion: 'ENTRADA',
          cantidad: formatCantidad(cantidad, config.decimales_cantidad),
          costoUnitario: formatCosto(costoEntrada),
          precioUnitario: null,
          valorTotal: formatMoneda(valorLinea, config.decimales_moneda),
          saldoAnteriorBodega: formatCantidad(saldoAnteriorBodega, config.decimales_cantidad),
          saldoPosteriorBodega: formatCantidad(saldoPosteriorBodega, config.decimales_cantidad),
          saldoAnteriorGlobal: formatCantidad(saldoAnteriorGlobal, config.decimales_cantidad),
          saldoPosteriorGlobal: formatCantidad(saldoPosteriorGlobal, config.decimales_cantidad),
          costoPromedioMomento: formatCosto(nuevoCpp)
        });
      }

      return {
        id: idMovimiento,
        consecutivo,
        tipo: 'ENTRADA',
        valorTotal: formatMoneda(valorTotalDocumento, config.decimales_moneda)
      };
    });

    return tx();
  }

  registrarSalida(input: RegistrarSalidaInput): MovimientoRegistradoResult {
    const tx = this.db.transaction((): MovimientoRegistradoResult => {
      if (!input.items || input.items.length === 0) {
        throw new DomainError('VALIDACION', 'Debe agregar al menos un producto a la salida.');
      }

      if (input.subtipo === 'VENTA' && !input.idTercero) {
        throw new DomainError(
          'VALIDACION',
          'El cliente es obligatorio para salidas de tipo Venta.'
        );
      }

      const config = this.obtenerConfiguracion();

      if (input.idTercero != null) {
        this.validarTercero(input.idTercero, ['CLIENTE', 'AMBOS'], 'cliente');
      }

      this.validarBodegaActiva(input.idBodegaOrigen, 'bodega origen');

      // Validar todos los productos y cantidades primero
      const itemsValidados = input.items.map((item) => {
        const producto = this.validarProductoActivo(item.idProducto);
        const cantidad = this.validarCantidad(
          item.cantidad,
          producto,
          config.decimales_cantidad
        );
        const precioUnitario =
          item.precioUnitario != null && item.precioUnitario.trim() !== ''
            ? this.validarDecimalNoNegativo(item.precioUnitario, 'precio unitario')
            : null;
        return { producto, cantidad, precioUnitario };
      });

      // Validación acumulada de stock disponible si no se permite stock negativo
      if (config.permitir_stock_negativo === 0) {
        this.validarStockAcumulado(
          input.idBodegaOrigen,
          itemsValidados.map((i) => ({
            idProducto: i.producto.id,
            sku: i.producto.sku,
            nombre: i.producto.nombre,
            cantidad: i.cantidad
          })),
          config.decimales_cantidad
        );
      }

      const consecutivo = generarConsecutivoTx(this.db, 'SALIDA');
      const fecha = input.fecha.trim();

      const insertMov = this.db
        .prepare(
          `INSERT INTO movimientos (
            consecutivo, tipo, subtipo, fecha, numero_referencia,
            id_tercero, id_bodega_origen, id_bodega_destino, observacion, estado
          ) VALUES (?, 'SALIDA', ?, ?, ?, ?, ?, NULL, ?, 'ACTIVO')`
        )
        .run(
          consecutivo,
          input.subtipo,
          fecha,
          input.numeroReferencia?.trim() || null,
          input.idTercero ?? null,
          input.idBodegaOrigen,
          input.observacion?.trim() || null
        );

      const idMovimiento = insertMov.lastInsertRowid;
      let valorTotalDocumento = ZERO;

      for (const item of itemsValidados) {
        const productoActual = this.obtenerProductoPorId(item.producto.id);
        const costoActual = toDecimal(productoActual.costo_promedio);
        const saldoAnteriorBodega = this.obtenerStockBodega(productoActual.id, input.idBodegaOrigen);
        const saldoAnteriorGlobal = this.obtenerStockGlobal(productoActual.id);

        const saldoPosteriorBodega = sub(saldoAnteriorBodega, item.cantidad);
        const saldoPosteriorGlobal = sub(saldoAnteriorGlobal, item.cantidad);
        const valorLinea = calcularValorTotal(item.cantidad, costoActual, config.decimales_moneda);
        valorTotalDocumento = add(valorTotalDocumento, valorLinea);

        this.upsertStockBodega(
          productoActual.id,
          input.idBodegaOrigen,
          saldoPosteriorBodega,
          config.decimales_cantidad
        );

        this.insertarDetalle({
          idMovimiento,
          idProducto: productoActual.id,
          idBodega: input.idBodegaOrigen,
          direccion: 'SALIDA',
          cantidad: formatCantidad(item.cantidad, config.decimales_cantidad),
          costoUnitario: formatCosto(costoActual),
          precioUnitario:
            item.precioUnitario !== null
              ? formatMoneda(item.precioUnitario, config.decimales_moneda)
              : null,
          valorTotal: formatMoneda(valorLinea, config.decimales_moneda),
          saldoAnteriorBodega: formatCantidad(saldoAnteriorBodega, config.decimales_cantidad),
          saldoPosteriorBodega: formatCantidad(saldoPosteriorBodega, config.decimales_cantidad),
          saldoAnteriorGlobal: formatCantidad(saldoAnteriorGlobal, config.decimales_cantidad),
          saldoPosteriorGlobal: formatCantidad(saldoPosteriorGlobal, config.decimales_cantidad),
          costoPromedioMomento: formatCosto(costoActual)
        });
      }

      return {
        id: idMovimiento,
        consecutivo,
        tipo: 'SALIDA',
        valorTotal: formatMoneda(valorTotalDocumento, config.decimales_moneda)
      };
    });

    return tx();
  }

  registrarAjuste(input: RegistrarAjusteInput): MovimientoRegistradoResult {
    return this.registrarAjusteInterno(input);
  }

  registrarTraslado(input: RegistrarTrasladoInput): MovimientoRegistradoResult {
    const tx = this.db.transaction((): MovimientoRegistradoResult => {
      if (!input.items || input.items.length === 0) {
        throw new DomainError('VALIDACION', 'Debe agregar al menos un producto al traslado.');
      }

      if (input.idBodegaOrigen === input.idBodegaDestino) {
        throw new DomainError(
          'VALIDACION',
          'La bodega destino debe ser diferente a la bodega origen.'
        );
      }

      const config = this.obtenerConfiguracion();
      this.validarBodegaActiva(input.idBodegaOrigen, 'bodega origen');
      this.validarBodegaActiva(input.idBodegaDestino, 'bodega destino');

      const itemsValidados = input.items.map((item) => {
        const producto = this.validarProductoActivo(item.idProducto);
        const cantidad = this.validarCantidad(
          item.cantidad,
          producto,
          config.decimales_cantidad
        );
        return { producto, cantidad };
      });

      if (config.permitir_stock_negativo === 0) {
        this.validarStockAcumulado(
          input.idBodegaOrigen,
          itemsValidados.map((i) => ({
            idProducto: i.producto.id,
            sku: i.producto.sku,
            nombre: i.producto.nombre,
            cantidad: i.cantidad
          })),
          config.decimales_cantidad
        );
      }

      const consecutivo = generarConsecutivoTx(this.db, 'TRASLADO');
      const fecha = input.fecha.trim();

      const insertMov = this.db
        .prepare(
          `INSERT INTO movimientos (
            consecutivo, tipo, subtipo, fecha, numero_referencia,
            id_tercero, id_bodega_origen, id_bodega_destino, observacion, estado
          ) VALUES (?, 'TRASLADO', NULL, ?, NULL, NULL, ?, ?, ?, 'ACTIVO')`
        )
        .run(
          consecutivo,
          fecha,
          input.idBodegaOrigen,
          input.idBodegaDestino,
          input.observacion?.trim() || null
        );

      const idMovimiento = insertMov.lastInsertRowid;
      let valorTotalDocumento = ZERO;

      for (const item of itemsValidados) {
        const productoActual = this.obtenerProductoPorId(item.producto.id);
        const costoActual = toDecimal(productoActual.costo_promedio);
        const saldoAnteriorOrigen = this.obtenerStockBodega(
          productoActual.id,
          input.idBodegaOrigen
        );
        const saldoAnteriorDestino = this.obtenerStockBodega(
          productoActual.id,
          input.idBodegaDestino
        );
        const saldoGlobal = this.obtenerStockGlobal(productoActual.id);

        const saldoPosteriorOrigen = sub(saldoAnteriorOrigen, item.cantidad);
        const saldoPosteriorDestino = add(saldoAnteriorDestino, item.cantidad);
        const valorLinea = calcularValorTotal(item.cantidad, costoActual, config.decimales_moneda);
        valorTotalDocumento = add(valorTotalDocumento, valorLinea);

        this.upsertStockBodega(
          productoActual.id,
          input.idBodegaOrigen,
          saldoPosteriorOrigen,
          config.decimales_cantidad
        );
        this.upsertStockBodega(
          productoActual.id,
          input.idBodegaDestino,
          saldoPosteriorDestino,
          config.decimales_cantidad
        );

        const cantidadFmt = formatCantidad(item.cantidad, config.decimales_cantidad);
        const costoFmt = formatCosto(costoActual);
        const valorFmt = formatMoneda(valorLinea, config.decimales_moneda);
        const saldoGlobalFmt = formatCantidad(saldoGlobal, config.decimales_cantidad);

        // Línea 1: SALIDA en bodega origen A
        this.insertarDetalle({
          idMovimiento,
          idProducto: productoActual.id,
          idBodega: input.idBodegaOrigen,
          direccion: 'SALIDA',
          cantidad: cantidadFmt,
          costoUnitario: costoFmt,
          precioUnitario: null,
          valorTotal: valorFmt,
          saldoAnteriorBodega: formatCantidad(saldoAnteriorOrigen, config.decimales_cantidad),
          saldoPosteriorBodega: formatCantidad(saldoPosteriorOrigen, config.decimales_cantidad),
          saldoAnteriorGlobal: saldoGlobalFmt,
          saldoPosteriorGlobal: saldoGlobalFmt,
          costoPromedioMomento: costoFmt
        });

        // Línea 2: ENTRADA en bodega destino B
        this.insertarDetalle({
          idMovimiento,
          idProducto: productoActual.id,
          idBodega: input.idBodegaDestino,
          direccion: 'ENTRADA',
          cantidad: cantidadFmt,
          costoUnitario: costoFmt,
          precioUnitario: null,
          valorTotal: valorFmt,
          saldoAnteriorBodega: formatCantidad(saldoAnteriorDestino, config.decimales_cantidad),
          saldoPosteriorBodega: formatCantidad(saldoPosteriorDestino, config.decimales_cantidad),
          saldoAnteriorGlobal: saldoGlobalFmt,
          saldoPosteriorGlobal: saldoGlobalFmt,
          costoPromedioMomento: costoFmt
        });
      }

      return {
        id: idMovimiento,
        consecutivo,
        tipo: 'TRASLADO',
        valorTotal: formatMoneda(valorTotalDocumento, config.decimales_moneda)
      };
    });

    return tx();
  }

  anularMovimiento(input: AnularMovimientoInput): AnulacionRegistradaResult {
    const tx = this.db.transaction((): AnulacionRegistradaResult => {
      const observacion = input.observacion?.trim() ?? '';
      if (observacion.length === 0) {
        throw new DomainError('VALIDACION', 'Debe ingresar el motivo de la anulación.');
      }

      const config = this.obtenerConfiguracion();

      const original = this.db
        .prepare(
          `SELECT id, consecutivo, tipo, subtipo, fecha, id_tercero,
                  id_bodega_origen, id_bodega_destino, estado
           FROM movimientos
           WHERE id = ?`
        )
        .get<MovimientoOriginalRow>(input.idMovimiento);

      if (!original) {
        throw new DomainError('NO_ENCONTRADO', 'El movimiento especificado no existe.');
      }

      if (original.tipo === 'ANULACION') {
        throw new DomainError(
          'REGLA_NEGOCIO',
          'No es posible anular un documento de tipo anulación.'
        );
      }

      if (original.estado === 'ANULADO') {
        throw new DomainError(
          'ESTADO_INVALIDO',
          `El movimiento ${original.consecutivo} ya se encuentra anulado.`
        );
      }

      const anulacionPrevia = this.db
        .prepare('SELECT id FROM movimientos WHERE id_movimiento_anulado = ?')
        .get<{ id: number }>(original.id);

      if (anulacionPrevia) {
        throw new DomainError(
          'ESTADO_INVALIDO',
          `El movimiento ${original.consecutivo} ya cuenta con un contra-asiento de anulación.`
        );
      }

      const lineasOriginales = this.db
        .prepare(
          `SELECT id, id_producto, id_bodega, direccion, cantidad, costo_unitario,
                  precio_unitario, valor_total
           FROM movimientos_detalle
           WHERE id_movimiento = ?
           ORDER BY id ASC`
        )
        .all<MovimientoDetalleRow>(original.id);

      if (lineasOriginales.length === 0) {
        throw new DomainError(
          'ESTADO_INVALIDO',
          'El movimiento original no tiene líneas de detalle para anular.'
        );
      }

      // Validación obligatoria de stock en anulaciones de ENTRADA, AJUSTE_ENTRADA y TRASLADO
      // Aplica SIEMPRE, incluso si permitir_stock_negativo = 1 (regla innegociable)
      if (
        original.tipo === 'ENTRADA' ||
        original.tipo === 'AJUSTE_ENTRADA' ||
        original.tipo === 'TRASLADO'
      ) {
        const salidasRequeridasPorBodega = new Map<
          number,
          Array<{ idProducto: number; sku: string; nombre: string; cantidad: Decimal }>
        >();

        for (const linea of lineasOriginales) {
          if (linea.direccion === 'ENTRADA') {
            const prod = this.obtenerProductoPorId(linea.id_producto);
            const lista = salidasRequeridasPorBodega.get(linea.id_bodega) ?? [];
            lista.push({
              idProducto: prod.id,
              sku: prod.sku,
              nombre: prod.nombre,
              cantidad: toDecimal(linea.cantidad)
            });
            salidasRequeridasPorBodega.set(linea.id_bodega, lista);
          }
        }

        for (const [idBodega, itemsRequeridos] of salidasRequeridasPorBodega.entries()) {
          this.validarStockAcumulado(idBodega, itemsRequeridos, config.decimales_cantidad);
        }
      }

      const consecutivoAnulacion = generarConsecutivoTx(this.db, 'ANULACION');
      const fechaAnulacion = input.fecha?.trim() || new Date().toISOString();

      // Marcar el documento original como ANULADO (nunca DELETE)
      this.db
        .prepare("UPDATE movimientos SET estado = 'ANULADO' WHERE id = ?")
        .run(original.id);

      // Crear encabezado del contra-asiento
      const insertAnulacion = this.db
        .prepare(
          `INSERT INTO movimientos (
            consecutivo, tipo, subtipo, fecha, numero_referencia,
            id_tercero, id_bodega_origen, id_bodega_destino, observacion,
            estado, id_movimiento_anulado
          ) VALUES (?, 'ANULACION', NULL, ?, ?, ?, ?, ?, ?, 'ACTIVO', ?)`
        )
        .run(
          consecutivoAnulacion,
          fechaAnulacion,
          original.consecutivo,
          original.id_tercero,
          original.id_bodega_destino,
          original.id_bodega_origen,
          observacion,
          original.id
        );

      const idMovimientoAnulacion = insertAnulacion.lastInsertRowid;

      if (original.tipo === 'ENTRADA' || original.tipo === 'AJUSTE_ENTRADA') {
        for (const linea of lineasOriginales) {
          const prod = this.obtenerProductoPorId(linea.id_producto);
          const cantidadOrig = toDecimal(linea.cantidad);
          const costoOrig = toDecimal(linea.costo_unitario);
          const saldoAnteriorBodega = this.obtenerStockBodega(prod.id, linea.id_bodega);
          const saldoAnteriorGlobal = this.obtenerStockGlobal(prod.id);
          const costoActual = toDecimal(prod.costo_promedio);

          const nuevoCpp = calcularCppAnulacionEntrada({
            stockGlobalActual: saldoAnteriorGlobal,
            costoActual,
            cantidadOriginal: cantidadOrig,
            costoOriginal: costoOrig
          });

          const saldoPosteriorBodega = sub(saldoAnteriorBodega, cantidadOrig);
          const saldoPosteriorGlobal = sub(saldoAnteriorGlobal, cantidadOrig);
          const valorLinea = calcularValorTotal(cantidadOrig, costoOrig, config.decimales_moneda);

          this.upsertStockBodega(
            prod.id,
            linea.id_bodega,
            saldoPosteriorBodega,
            config.decimales_cantidad
          );
          this.actualizarCostoPromedio(prod.id, nuevoCpp);

          this.insertarDetalle({
            idMovimiento: idMovimientoAnulacion,
            idProducto: prod.id,
            idBodega: linea.id_bodega,
            direccion: 'SALIDA',
            cantidad: formatCantidad(cantidadOrig, config.decimales_cantidad),
            costoUnitario: formatCosto(costoOrig),
            precioUnitario: null,
            valorTotal: formatMoneda(valorLinea, config.decimales_moneda),
            saldoAnteriorBodega: formatCantidad(saldoAnteriorBodega, config.decimales_cantidad),
            saldoPosteriorBodega: formatCantidad(saldoPosteriorBodega, config.decimales_cantidad),
            saldoAnteriorGlobal: formatCantidad(saldoAnteriorGlobal, config.decimales_cantidad),
            saldoPosteriorGlobal: formatCantidad(saldoPosteriorGlobal, config.decimales_cantidad),
            costoPromedioMomento: formatCosto(nuevoCpp)
          });
        }
      } else if (original.tipo === 'SALIDA' || original.tipo === 'AJUSTE_SALIDA') {
        for (const linea of lineasOriginales) {
          const prod = this.obtenerProductoPorId(linea.id_producto);
          const cantidadOrig = toDecimal(linea.cantidad);
          const costoOrig = toDecimal(linea.costo_unitario);
          const saldoAnteriorBodega = this.obtenerStockBodega(prod.id, linea.id_bodega);
          const saldoAnteriorGlobal = this.obtenerStockGlobal(prod.id);
          const costoActual = toDecimal(prod.costo_promedio);

          const nuevoCpp = calcularCppEntrada({
            stockGlobalActual: saldoAnteriorGlobal,
            costoActual,
            cantidadEntrada: cantidadOrig,
            costoEntrada: costoOrig
          });

          const saldoPosteriorBodega = add(saldoAnteriorBodega, cantidadOrig);
          const saldoPosteriorGlobal = add(saldoAnteriorGlobal, cantidadOrig);
          const valorLinea = calcularValorTotal(cantidadOrig, costoOrig, config.decimales_moneda);

          this.upsertStockBodega(
            prod.id,
            linea.id_bodega,
            saldoPosteriorBodega,
            config.decimales_cantidad
          );
          this.actualizarCostoPromedio(prod.id, nuevoCpp);

          this.insertarDetalle({
            idMovimiento: idMovimientoAnulacion,
            idProducto: prod.id,
            idBodega: linea.id_bodega,
            direccion: 'ENTRADA',
            cantidad: formatCantidad(cantidadOrig, config.decimales_cantidad),
            costoUnitario: formatCosto(costoOrig),
            precioUnitario: linea.precio_unitario,
            valorTotal: formatMoneda(valorLinea, config.decimales_moneda),
            saldoAnteriorBodega: formatCantidad(saldoAnteriorBodega, config.decimales_cantidad),
            saldoPosteriorBodega: formatCantidad(saldoPosteriorBodega, config.decimales_cantidad),
            saldoAnteriorGlobal: formatCantidad(saldoAnteriorGlobal, config.decimales_cantidad),
            saldoPosteriorGlobal: formatCantidad(saldoPosteriorGlobal, config.decimales_cantidad),
            costoPromedioMomento: formatCosto(nuevoCpp)
          });
        }
      } else if (original.tipo === 'TRASLADO') {
        // Un traslado siempre tiene pares [SALIDA en A, ENTRADA en B] por producto
        const idBodegaOrigenOriginal = original.id_bodega_origen;
        const idBodegaDestinoOriginal = original.id_bodega_destino;

        if (!idBodegaOrigenOriginal || !idBodegaDestinoOriginal) {
          throw new DomainError(
            'ESTADO_INVALIDO',
            'El traslado original no tiene bodegas origen y destino válidas.'
          );
        }

        const lineasEntradaDestino = lineasOriginales.filter((l) => l.direccion === 'ENTRADA');

        for (const linea of lineasEntradaDestino) {
          const prod = this.obtenerProductoPorId(linea.id_producto);
          const cantidadOrig = toDecimal(linea.cantidad);
          const costoOrig = toDecimal(linea.costo_unitario);
          const costoVigente = toDecimal(prod.costo_promedio);

          const saldoAnteriorB = this.obtenerStockBodega(prod.id, idBodegaDestinoOriginal);
          const saldoAnteriorA = this.obtenerStockBodega(prod.id, idBodegaOrigenOriginal);
          const saldoGlobal = this.obtenerStockGlobal(prod.id);

          const saldoPosteriorB = sub(saldoAnteriorB, cantidadOrig);
          const saldoPosteriorA = add(saldoAnteriorA, cantidadOrig);
          const valorLinea = calcularValorTotal(cantidadOrig, costoOrig, config.decimales_moneda);

          this.upsertStockBodega(
            prod.id,
            idBodegaDestinoOriginal,
            saldoPosteriorB,
            config.decimales_cantidad
          );
          this.upsertStockBodega(
            prod.id,
            idBodegaOrigenOriginal,
            saldoPosteriorA,
            config.decimales_cantidad
          );

          const cantidadFmt = formatCantidad(cantidadOrig, config.decimales_cantidad);
          const costoOrigFmt = formatCosto(costoOrig);
          const costoVigenteFmt = formatCosto(costoVigente);
          const valorFmt = formatMoneda(valorLinea, config.decimales_moneda);
          const saldoGlobalFmt = formatCantidad(saldoGlobal, config.decimales_cantidad);

          // 1. SALIDA en B (bodega destino original)
          this.insertarDetalle({
            idMovimiento: idMovimientoAnulacion,
            idProducto: prod.id,
            idBodega: idBodegaDestinoOriginal,
            direccion: 'SALIDA',
            cantidad: cantidadFmt,
            costoUnitario: costoOrigFmt,
            precioUnitario: null,
            valorTotal: valorFmt,
            saldoAnteriorBodega: formatCantidad(saldoAnteriorB, config.decimales_cantidad),
            saldoPosteriorBodega: formatCantidad(saldoPosteriorB, config.decimales_cantidad),
            saldoAnteriorGlobal: saldoGlobalFmt,
            saldoPosteriorGlobal: saldoGlobalFmt,
            costoPromedioMomento: costoVigenteFmt
          });

          // 2. ENTRADA en A (bodega origen original)
          this.insertarDetalle({
            idMovimiento: idMovimientoAnulacion,
            idProducto: prod.id,
            idBodega: idBodegaOrigenOriginal,
            direccion: 'ENTRADA',
            cantidad: cantidadFmt,
            costoUnitario: costoOrigFmt,
            precioUnitario: null,
            valorTotal: valorFmt,
            saldoAnteriorBodega: formatCantidad(saldoAnteriorA, config.decimales_cantidad),
            saldoPosteriorBodega: formatCantidad(saldoPosteriorA, config.decimales_cantidad),
            saldoAnteriorGlobal: saldoGlobalFmt,
            saldoPosteriorGlobal: saldoGlobalFmt,
            costoPromedioMomento: costoVigenteFmt
          });
        }
      }

      return {
        idMovimientoOriginal: original.id,
        consecutivoOriginal: original.consecutivo,
        idMovimientoAnulacion,
        consecutivoAnulacion
      };
    });

    return tx();
  }

  conciliarTomaFisica(input: ConciliarTomaFisicaInput): ConciliacionTomaResult {
    const tx = this.db.transaction((): ConciliacionTomaResult => {
      const toma = this.db
        .prepare(
          `SELECT id, consecutivo, id_bodega, estado, observacion
           FROM tomas_fisicas
           WHERE id = ?`
        )
        .get<TomaFisicaRow>(input.idTomaFisica);

      if (!toma) {
        throw new DomainError('NO_ENCONTRADO', 'La toma física especificada no existe.');
      }

      if (toma.estado !== 'EN_PROGRESO') {
        throw new DomainError(
          'ESTADO_INVALIDO',
          `La toma física ${toma.consecutivo} no está en estado EN_PROGRESO.`
        );
      }

      this.validarBodegaActiva(toma.id_bodega, 'bodega de la toma física');

      const detallesAprobados = this.db
        .prepare(
          `SELECT id, id_producto, stock_teorico, stock_fisico, diferencia,
                  costo_unitario_momento, aprobado
           FROM tomas_fisicas_detalle
           WHERE id_toma_fisica = ? AND aprobado = 1 AND stock_fisico IS NOT NULL
           ORDER BY id ASC`
        )
        .all<TomaFisicaDetalleRow>(toma.id);

      const sobrantes: Array<{ idProducto: number; cantidad: string; costoUnitario: string }> = [];
      const faltantes: Array<{ idProducto: number; cantidad: string }> = [];

      for (const det of detallesAprobados) {
        const diff =
          det.diferencia !== null
            ? toDecimal(det.diferencia)
            : sub(det.stock_fisico!, det.stock_teorico);

        if (diff.gt(0)) {
          sobrantes.push({
            idProducto: det.id_producto,
            cantidad: diff.toFixed(),
            costoUnitario: det.costo_unitario_momento
          });
        } else if (diff.lt(0)) {
          faltantes.push({
            idProducto: det.id_producto,
            cantidad: abs(diff).toFixed()
          });
        }
      }

      const fechaCierre = new Date().toISOString();
      const observacionBase =
        input.observacion?.trim() ||
        toma.observacion?.trim() ||
        `Conciliación automática de toma física ${toma.consecutivo}`;

      let ajusteEntrada: MovimientoRegistradoResult | null = null;
      let ajusteSalida: MovimientoRegistradoResult | null = null;

      if (sobrantes.length > 0) {
        ajusteEntrada = this.registrarAjusteInterno({
          tipo: 'AJUSTE_ENTRADA',
          subtipo: 'TOMA_FISICA',
          idBodega: toma.id_bodega,
          fecha: fechaCierre,
          observacion: `${observacionBase} (Sobrantes ${toma.consecutivo})`,
          items: sobrantes
        });
      }

      if (faltantes.length > 0) {
        ajusteSalida = this.registrarAjusteInterno({
          tipo: 'AJUSTE_SALIDA',
          subtipo: 'TOMA_FISICA',
          idBodega: toma.id_bodega,
          fecha: fechaCierre,
          observacion: `${observacionBase} (Faltantes ${toma.consecutivo})`,
          items: faltantes
        });
      }

      this.db
        .prepare(
          `UPDATE tomas_fisicas
           SET estado = 'CONCILIADA',
               fecha_cierre = ?,
               observacion = ?,
               id_movimiento_ajuste_entrada = ?,
               id_movimiento_ajuste_salida = ?
           WHERE id = ?`
        )
        .run(
          fechaCierre,
          input.observacion?.trim() ?? toma.observacion,
          ajusteEntrada?.id ?? null,
          ajusteSalida?.id ?? null,
          toma.id
        );

      return {
        idTomaFisica: toma.id,
        consecutivoToma: toma.consecutivo,
        estado: 'CONCILIADA',
        fechaCierre,
        idMovimientoAjusteEntrada: ajusteEntrada?.id ?? null,
        consecutivoAjusteEntrada: ajusteEntrada?.consecutivo ?? null,
        idMovimientoAjusteSalida: ajusteSalida?.id ?? null,
        consecutivoAjusteSalida: ajusteSalida?.consecutivo ?? null,
        totalItemsSobrantes: sobrantes.length,
        totalItemsFaltantes: faltantes.length
      };
    });

    return tx();
  }

  private registrarAjusteInterno(input: AjusteInternoInput): MovimientoRegistradoResult {
    const tx = this.db.transaction((): MovimientoRegistradoResult => {
      if (!input.items || input.items.length === 0) {
        throw new DomainError('VALIDACION', 'Debe agregar al menos un producto al ajuste.');
      }

      const observacion = input.observacion?.trim() ?? '';
      if (observacion.length === 0) {
        throw new DomainError('VALIDACION', 'Debe ingresar una observación/motivo para el ajuste.');
      }

      const config = this.obtenerConfiguracion();
      this.validarBodegaActiva(input.idBodega, 'bodega del ajuste');

      const itemsValidados = input.items.map((item) => {
        const producto = this.validarProductoActivo(item.idProducto);
        const cantidad = this.validarCantidad(
          item.cantidad,
          producto,
          config.decimales_cantidad
        );
        const costoExplicito =
          input.tipo === 'AJUSTE_ENTRADA' &&
          item.costoUnitario != null &&
          item.costoUnitario.trim() !== ''
            ? this.validarDecimalNoNegativo(item.costoUnitario, 'costo unitario')
            : null;
        return { producto, cantidad, costoExplicito };
      });

      if (input.tipo === 'AJUSTE_SALIDA' && config.permitir_stock_negativo === 0) {
        this.validarStockAcumulado(
          input.idBodega,
          itemsValidados.map((i) => ({
            idProducto: i.producto.id,
            sku: i.producto.sku,
            nombre: i.producto.nombre,
            cantidad: i.cantidad
          })),
          config.decimales_cantidad
        );
      }

      const consecutivo = generarConsecutivoTx(this.db, 'AJUSTE');
      const fecha = input.fecha.trim();
      const idBodegaOrigen = input.tipo === 'AJUSTE_SALIDA' ? input.idBodega : null;
      const idBodegaDestino = input.tipo === 'AJUSTE_ENTRADA' ? input.idBodega : null;

      const insertMov = this.db
        .prepare(
          `INSERT INTO movimientos (
            consecutivo, tipo, subtipo, fecha, numero_referencia,
            id_tercero, id_bodega_origen, id_bodega_destino, observacion, estado
          ) VALUES (?, ?, ?, ?, NULL, NULL, ?, ?, ?, 'ACTIVO')`
        )
        .run(
          consecutivo,
          input.tipo,
          input.subtipo,
          fecha,
          idBodegaOrigen,
          idBodegaDestino,
          observacion
        );

      const idMovimiento = insertMov.lastInsertRowid;
      let valorTotalDocumento = ZERO;

      for (const item of itemsValidados) {
        const productoActual = this.obtenerProductoPorId(item.producto.id);
        const costoActual = toDecimal(productoActual.costo_promedio);
        const saldoAnteriorBodega = this.obtenerStockBodega(productoActual.id, input.idBodega);
        const saldoAnteriorGlobal = this.obtenerStockGlobal(productoActual.id);

        if (input.tipo === 'AJUSTE_ENTRADA') {
          const costoEntrada = item.costoExplicito ?? costoActual;
          const nuevoCpp = calcularCppEntrada({
            stockGlobalActual: saldoAnteriorGlobal,
            costoActual,
            cantidadEntrada: item.cantidad,
            costoEntrada
          });

          const saldoPosteriorBodega = add(saldoAnteriorBodega, item.cantidad);
          const saldoPosteriorGlobal = add(saldoAnteriorGlobal, item.cantidad);
          const valorLinea = calcularValorTotal(
            item.cantidad,
            costoEntrada,
            config.decimales_moneda
          );
          valorTotalDocumento = add(valorTotalDocumento, valorLinea);

          this.upsertStockBodega(
            productoActual.id,
            input.idBodega,
            saldoPosteriorBodega,
            config.decimales_cantidad
          );
          this.actualizarCostoPromedio(productoActual.id, nuevoCpp);

          this.insertarDetalle({
            idMovimiento,
            idProducto: productoActual.id,
            idBodega: input.idBodega,
            direccion: 'ENTRADA',
            cantidad: formatCantidad(item.cantidad, config.decimales_cantidad),
            costoUnitario: formatCosto(costoEntrada),
            precioUnitario: null,
            valorTotal: formatMoneda(valorLinea, config.decimales_moneda),
            saldoAnteriorBodega: formatCantidad(saldoAnteriorBodega, config.decimales_cantidad),
            saldoPosteriorBodega: formatCantidad(saldoPosteriorBodega, config.decimales_cantidad),
            saldoAnteriorGlobal: formatCantidad(saldoAnteriorGlobal, config.decimales_cantidad),
            saldoPosteriorGlobal: formatCantidad(saldoPosteriorGlobal, config.decimales_cantidad),
            costoPromedioMomento: formatCosto(nuevoCpp)
          });
        } else {
          // AJUSTE_SALIDA: no modifica costo_promedio
          const saldoPosteriorBodega = sub(saldoAnteriorBodega, item.cantidad);
          const saldoPosteriorGlobal = sub(saldoAnteriorGlobal, item.cantidad);
          const valorLinea = calcularValorTotal(
            item.cantidad,
            costoActual,
            config.decimales_moneda
          );
          valorTotalDocumento = add(valorTotalDocumento, valorLinea);

          this.upsertStockBodega(
            productoActual.id,
            input.idBodega,
            saldoPosteriorBodega,
            config.decimales_cantidad
          );

          this.insertarDetalle({
            idMovimiento,
            idProducto: productoActual.id,
            idBodega: input.idBodega,
            direccion: 'SALIDA',
            cantidad: formatCantidad(item.cantidad, config.decimales_cantidad),
            costoUnitario: formatCosto(costoActual),
            precioUnitario: null,
            valorTotal: formatMoneda(valorLinea, config.decimales_moneda),
            saldoAnteriorBodega: formatCantidad(saldoAnteriorBodega, config.decimales_cantidad),
            saldoPosteriorBodega: formatCantidad(saldoPosteriorBodega, config.decimales_cantidad),
            saldoAnteriorGlobal: formatCantidad(saldoAnteriorGlobal, config.decimales_cantidad),
            saldoPosteriorGlobal: formatCantidad(saldoPosteriorGlobal, config.decimales_cantidad),
            costoPromedioMomento: formatCosto(costoActual)
          });
        }
      }

      return {
        id: idMovimiento,
        consecutivo,
        tipo: input.tipo,
        valorTotal: formatMoneda(valorTotalDocumento, config.decimales_moneda)
      };
    });

    return tx();
  }

  private obtenerConfiguracion(): ConfigMotorRow {
    const row = this.db
      .prepare(
        `SELECT decimales_cantidad, decimales_moneda, permitir_stock_negativo
         FROM configuracion
         WHERE id = 1`
      )
      .get<ConfigMotorRow>();

    if (!row) {
      throw new DomainError('ERROR_INTERNO', 'No se encontró la configuración del sistema.');
    }

    return row;
  }

  private obtenerProductoPorId(idProducto: number): ProductoMotorRow {
    const row = this.db
      .prepare(
        `SELECT p.id, p.sku, p.nombre, p.costo_promedio, p.activo, u.permite_decimales
         FROM productos p
         INNER JOIN unidades_medida u ON u.id = p.id_unidad
         WHERE p.id = ?`
      )
      .get<ProductoMotorRow>(idProducto);

    if (!row) {
      throw new DomainError('NO_ENCONTRADO', `El producto con ID ${idProducto} no existe.`);
    }

    return row;
  }

  private validarProductoActivo(idProducto: number): ProductoMotorRow {
    const prod = this.obtenerProductoPorId(idProducto);
    if (prod.activo !== 1) {
      throw new DomainError(
        'REGLA_NEGOCIO',
        `El producto "${prod.nombre}" (${prod.sku}) se encuentra inactivo y no puede recibir movimientos.`
      );
    }
    return prod;
  }

  private validarBodegaActiva(idBodega: number, etiqueta: string): BodegaMotorRow {
    const row = this.db
      .prepare('SELECT id, nombre, activa FROM bodegas WHERE id = ?')
      .get<BodegaMotorRow>(idBodega);

    if (!row) {
      throw new DomainError('NO_ENCONTRADO', `La ${etiqueta} seleccionada no existe.`);
    }

    if (row.activa !== 1) {
      throw new DomainError(
        'REGLA_NEGOCIO',
        `La bodega "${row.nombre}" se encuentra inactiva.`
      );
    }

    return row;
  }

  private validarTercero(
    idTercero: number,
    tiposPermitidos: Array<'PROVEEDOR' | 'CLIENTE' | 'AMBOS'>,
    rolTexto: string
  ): TerceroMotorRow {
    const row = this.db
      .prepare('SELECT id, tipo, nombre, activo FROM terceros WHERE id = ?')
      .get<TerceroMotorRow>(idTercero);

    if (!row) {
      throw new DomainError('NO_ENCONTRADO', `El ${rolTexto} seleccionado no existe.`);
    }

    if (row.activo !== 1) {
      throw new DomainError(
        'REGLA_NEGOCIO',
        `El ${rolTexto} "${row.nombre}" se encuentra inactivo.`
      );
    }

    if (!tiposPermitidos.includes(row.tipo)) {
      throw new DomainError(
        'REGLA_NEGOCIO',
        `El tercero "${row.nombre}" no está habilitado como ${rolTexto}.`
      );
    }

    return row;
  }

  private validarCantidad(
    raw: string,
    producto: ProductoMotorRow,
    decimalesCantidad: number
  ): Decimal {
    const cantidad = toDecimal(raw);
    if (cantidad.lte(0)) {
      throw new DomainError(
        'VALIDACION',
        `La cantidad para "${producto.nombre}" debe ser mayor a cero.`
      );
    }

    const decimales = contarDecimalesSignificativos(cantidad);
    if (producto.permite_decimales === 0 && decimales > 0) {
      throw new DomainError(
        'VALIDACION',
        `El producto "${producto.nombre}" (${producto.sku}) no permite cantidades decimales.`
      );
    }

    if (producto.permite_decimales === 1 && decimales > decimalesCantidad) {
      throw new DomainError(
        'VALIDACION',
        `La cantidad para "${producto.nombre}" supera el máximo de ${decimalesCantidad} decimales configurados.`
      );
    }

    return cantidad;
  }

  private validarDecimalNoNegativo(raw: string, campo: string): Decimal {
    const valor = toDecimal(raw);
    if (valor.lt(0)) {
      throw new DomainError('VALIDACION', `El ${campo} debe ser mayor o igual a cero.`);
    }
    return valor;
  }

  private validarStockAcumulado(
    idBodega: number,
    items: Array<{ idProducto: number; sku: string; nombre: string; cantidad: Decimal }>,
    decimalesCantidad: number
  ): void {
    const acumulado = new Map<
      number,
      { sku: string; nombre: string; cantidadTotal: Decimal }
    >();

    for (const item of items) {
      const actual = acumulado.get(item.idProducto);
      if (actual) {
        actual.cantidadTotal = add(actual.cantidadTotal, item.cantidad);
      } else {
        acumulado.set(item.idProducto, {
          sku: item.sku,
          nombre: item.nombre,
          cantidadTotal: item.cantidad
        });
      }
    }

    for (const [idProducto, req] of acumulado.entries()) {
      const disponible = this.obtenerStockBodega(idProducto, idBodega);
      if (disponible.lt(req.cantidadTotal)) {
        throw new DomainError(
          'STOCK_INSUFICIENTE',
          `Stock insuficiente para "${req.nombre}" (${req.sku}). Disponible en bodega: ${formatCantidad(disponible, decimalesCantidad)}, solicitado: ${formatCantidad(req.cantidadTotal, decimalesCantidad)}.`
        );
      }
    }
  }

  private obtenerStockBodega(idProducto: number, idBodega: number): Decimal {
    const row = this.db
      .prepare(
        'SELECT cantidad_actual FROM stock_bodega WHERE id_producto = ? AND id_bodega = ?'
      )
      .get<StockRow>(idProducto, idBodega);

    return row ? toDecimal(row.cantidad_actual) : ZERO;
  }

  private obtenerStockGlobal(idProducto: number): Decimal {
    const rows = this.db
      .prepare('SELECT cantidad_actual FROM stock_bodega WHERE id_producto = ?')
      .all<StockRow>(idProducto);

    let total = ZERO;
    for (const row of rows) {
      total = add(total, row.cantidad_actual);
    }
    return total;
  }

  private upsertStockBodega(
    idProducto: number,
    idBodega: number,
    nuevaCantidad: Decimal,
    decimalesCantidad: number
  ): void {
    const ahora = new Date().toISOString();
    const cantidadFmt = formatCantidad(nuevaCantidad, decimalesCantidad);

    this.db
      .prepare(
        `INSERT INTO stock_bodega (id_producto, id_bodega, cantidad_actual, actualizado_en)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(id_producto, id_bodega)
         DO UPDATE SET cantidad_actual = excluded.cantidad_actual,
                       actualizado_en = excluded.actualizado_en`
      )
      .run(idProducto, idBodega, cantidadFmt, ahora);
  }

  private actualizarCostoPromedio(idProducto: number, nuevoCpp: Decimal): void {
    const ahora = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE productos
         SET costo_promedio = ?, actualizado_en = ?
         WHERE id = ?`
      )
      .run(formatCosto(nuevoCpp), ahora, idProducto);
  }

  private insertarDetalle(params: {
    idMovimiento: number;
    idProducto: number;
    idBodega: number;
    direccion: 'ENTRADA' | 'SALIDA';
    cantidad: string;
    costoUnitario: string;
    precioUnitario: string | null;
    valorTotal: string;
    saldoAnteriorBodega: string;
    saldoPosteriorBodega: string;
    saldoAnteriorGlobal: string;
    saldoPosteriorGlobal: string;
    costoPromedioMomento: string;
  }): void {
    this.db
      .prepare(
        `INSERT INTO movimientos_detalle (
          id_movimiento, id_producto, id_bodega, direccion, cantidad,
          costo_unitario, precio_unitario, valor_total,
          saldo_anterior_bodega, saldo_posterior_bodega,
          saldo_anterior_global, saldo_posterior_global,
          costo_promedio_momento
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        params.idMovimiento,
        params.idProducto,
        params.idBodega,
        params.direccion,
        params.cantidad,
        params.costoUnitario,
        params.precioUnitario,
        params.valorTotal,
        params.saldoAnteriorBodega,
        params.saldoPosteriorBodega,
        params.saldoAnteriorGlobal,
        params.saldoPosteriorGlobal,
        params.costoPromedioMomento
      );
  }
}
