import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';

export type TabularColumnType = 'text' | 'number' | 'currency' | 'date';

export interface TabularColumn {
  key: string;
  header: string;
  type: TabularColumnType;
  width?: number;
}

export interface TabularExportSpec {
  sheetName: string;
  columns: TabularColumn[];
  rows: Array<Record<string, string | number | null>>;
  decimalesMoneda?: number;
  decimalesCantidad?: number;
  monedaSimbolo?: string;
}

function buildNumberFormat(decimals: number): string {
  if (decimals <= 0) {
    return '#,##0';
  }
  return `#,##0.${'0'.repeat(decimals)}`;
}

function sanitizeSheetName(name: string): string {
  // Excel prohíbe \ / ? * [ ] : y exige <= 31 caracteres
  const cleaned = name.replace(/[\\/?*[\]:]/g, ' ').trim() || 'Reporte';
  return cleaned.slice(0, 31);
}

function ensureParentDir(outputPath: string): void {
  const dir = path.dirname(path.resolve(outputPath));
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function toNumericOrNull(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Genera un archivo Excel (.xlsx) 100% limpio SIN celdas combinadas:
 * - Fila 1: encabezados puros
 * - Filas 2..N: datos con valores numéricos puros aptos para fórmulas contables
 */
export async function generarArchivoExcel(
  spec: TabularExportSpec,
  outputPath: string
): Promise<void> {
  ensureParentDir(outputPath);

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Sistema de Inventario Desktop';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(sanitizeSheetName(spec.sheetName), {
    views: [{ state: 'frozen', ySplit: 1 }]
  });

  const decMoneda = spec.decimalesMoneda ?? 2;
  const decCantidad = spec.decimalesCantidad ?? 2;
  const simbolo = (spec.monedaSimbolo ?? '$').replace(/"/g, '');

  const monedaFmt = `"${simbolo} "${buildNumberFormat(decMoneda)}`;
  const numeroFmt = buildNumberFormat(decCantidad);

  sheet.columns = spec.columns.map((col) => ({
    header: col.header,
    key: col.key,
    width: col.width ?? Math.max(14, Math.min(38, col.header.length + 6))
  }));

  // Estilo limpio para fila de encabezados (sin combinar celdas)
  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FF0F172A' }, size: 10 };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFF1F5F9' }
  };
  headerRow.alignment = { vertical: 'middle' };
  headerRow.height = 22;

  headerRow.eachCell((cell, colIndex) => {
    const colDef = spec.columns[colIndex - 1];
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'thin', color: { argb: 'FF94A3B8' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } }
    };
    if (colDef && (colDef.type === 'number' || colDef.type === 'currency')) {
      cell.alignment = { horizontal: 'right', vertical: 'middle' };
    }
  });

  for (const rawRow of spec.rows) {
    const rowValues: Record<string, string | number | null> = {};
    for (const col of spec.columns) {
      const val = rawRow[col.key];
      if (col.type === 'number' || col.type === 'currency') {
        rowValues[col.key] = toNumericOrNull(val);
      } else {
        rowValues[col.key] = val === null || val === undefined ? '' : String(val);
      }
    }

    const addedRow = sheet.addRow(rowValues);
    addedRow.eachCell({ includeEmpty: true }, (cell, colIndex) => {
      const colDef = spec.columns[colIndex - 1];
      if (!colDef) return;
      if (colDef.type === 'currency') {
        cell.numFmt = monedaFmt;
        cell.alignment = { horizontal: 'right' };
      } else if (colDef.type === 'number') {
        cell.numFmt = numeroFmt;
        cell.alignment = { horizontal: 'right' };
      }
    });
  }

  await workbook.xlsx.writeFile(outputPath);
}

function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) {
    return '';
  }
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Genera un archivo CSV en UTF-8 con BOM (\uFEFF) limpio y sin celdas combinadas,
 * compatible con apertura directa en Microsoft Excel en Windows.
 */
export async function generarArchivoCsv(
  spec: TabularExportSpec,
  outputPath: string
): Promise<void> {
  ensureParentDir(outputPath);

  const lines: string[] = [];
  lines.push(spec.columns.map((col) => escapeCsvCell(col.header)).join(','));

  for (const row of spec.rows) {
    const cells = spec.columns.map((col) => {
      const val = row[col.key];
      if (col.type === 'number' || col.type === 'currency') {
        const num = toNumericOrNull(val);
        return num === null ? '' : String(num);
      }
      return escapeCsvCell(val);
    });
    lines.push(cells.join(','));
  }

  const content = `\uFEFF${lines.join('\r\n')}\r\n`;
  fs.writeFileSync(outputPath, content, 'utf8');
}
