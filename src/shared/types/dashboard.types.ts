export interface DashboardResumenDTO {
  kpis: {
    totalReferenciasActivas: number;
    totalUnidadesFisicas: string;
    valorTotalCosto: string;
    valorPotencialVenta: string;
  };
  agotados: Array<{
    idProducto: number;
    sku: string;
    nombre: string;
    unidadAbreviatura: string;
    stockActual: string;
    stockMin: string;
  }>;
  puntoReorden: Array<{
    idProducto: number;
    sku: string;
    nombre: string;
    unidadAbreviatura: string;
    stockActual: string;
    stockMin: string;
  }>;
  topRotacionMes: Array<{
    idProducto: number;
    sku: string;
    nombre: string;
    unidadAbreviatura: string;
    cantidadSalidaMes: string;
    valorSalidaMes: string;
  }>;
  sinMovimiento: Array<{
    idProducto: number;
    sku: string;
    nombre: string;
    unidadAbreviatura: string;
    stockActual: string;
    ultimoMovimientoFecha: string | null;
  }>;
  diasSinMovimiento: 60 | 90;
}
