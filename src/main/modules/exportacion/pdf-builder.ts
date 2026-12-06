import fs from 'node:fs';
import path from 'node:path';
import { DomainError } from '../../core/errors';
import { resolveSafeMediaPath } from '../../db/paths';

export interface EmpresaHeaderInfo {
  nombre: string;
  nit: string | null;
  direccion: string | null;
  telefono: string | null;
  logoDataUri: string | null;
  monedaCodigo: string;
  monedaSimbolo: string;
}

export interface PdfColumn {
  key: string;
  label: string;
  align?: 'left' | 'center' | 'right';
  width?: string;
  mono?: boolean;
}

export interface PdfMetadataItem {
  label: string;
  value: string;
}

export interface PdfTotalItem {
  label: string;
  value: string;
  destacado?: boolean;
}

export interface PdfDocumentSpec {
  titulo: string;
  subtitulo?: string;
  consecutivo?: string;
  fechaDocumento?: string;
  orientacion: 'portrait' | 'landscape';
  metadatos: PdfMetadataItem[];
  columnas: PdfColumn[];
  filas: Array<Record<string, string>>;
  totales?: PdfTotalItem[];
  observacion?: string | null;
  firmas?: string[];
  mensajeVacio?: string;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function detectMimeType(filePath: string): string | null {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case '.png':
      return 'image/png';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.webp':
      return 'image/webp';
    case '.gif':
      return 'image/gif';
    case '.svg':
      return 'image/svg+xml';
    default:
      return null;
  }
}

export function cargarLogoBase64(logoPath: string | null): string | null {
  if (!logoPath || !logoPath.trim()) {
    return null;
  }

  const resolved = resolveSafeMediaPath(logoPath.trim());
  if (!resolved || !fs.existsSync(resolved)) {
    return null;
  }

  const mime = detectMimeType(resolved);
  if (!mime) {
    return null;
  }

  try {
    const buffer = fs.readFileSync(resolved);
    return `data:${mime};base64,${buffer.toString('base64')}`;
  } catch {
    return null;
  }
}

function formatFechaGeneracion(date: Date = new Date()): string {
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function construirHtmlPdf(empresa: EmpresaHeaderInfo, doc: PdfDocumentSpec): string {
  const firmas = doc.firmas ?? ['Elaboró', 'Revisó / Bodega', 'Aprobó / Recibió'];
  const generadoEl = formatFechaGeneracion();
  const isLandscape = doc.orientacion === 'landscape';

  const contactoParts: string[] = [];
  if (empresa.direccion && empresa.direccion.trim()) {
    contactoParts.push(empresa.direccion.trim());
  }
  if (empresa.telefono && empresa.telefono.trim()) {
    contactoParts.push(`Tel: ${empresa.telefono.trim()}`);
  }

  const logoHtml = empresa.logoDataUri
    ? `<div class="logo-box"><img src="${empresa.logoDataUri}" alt="Logo" /></div>`
    : '';

  const metadatosHtml =
    doc.metadatos.length > 0
      ? `<div class="meta-grid">
          ${doc.metadatos
            .map(
              (m) => `<div class="meta-item">
                <span class="meta-label">${escapeHtml(m.label)}:</span>
                <span class="meta-value">${escapeHtml(m.value)}</span>
              </div>`
            )
            .join('')}
        </div>`
      : '';

  const colHeadersHtml = doc.columnas
    .map((col) => {
      const alignClass =
        col.align === 'right'
          ? 'text-right'
          : col.align === 'center'
            ? 'text-center'
            : 'text-left';
      const widthStyle = col.width ? ` style="width: ${escapeHtml(col.width)};"` : '';
      return `<th class="${alignClass}"${widthStyle}>${escapeHtml(col.label)}</th>`;
    })
    .join('');

  const rowsHtml =
    doc.filas.length === 0
      ? `<tr>
          <td colspan="${doc.columnas.length}" class="empty-row">
            ${escapeHtml(doc.mensajeVacio ?? 'No se encontraron registros para los criterios seleccionados.')}
          </td>
        </tr>`
      : doc.filas
          .map((fila) => {
            const cells = doc.columnas
              .map((col) => {
                const rawVal = fila[col.key] ?? '';
                const classes: string[] = [
                  col.align === 'right'
                    ? 'text-right tabular-nums'
                    : col.align === 'center'
                      ? 'text-center'
                      : 'text-left'
                ];
                if (col.mono) {
                  classes.push('font-mono');
                }
                return `<td class="${classes.join(' ')}">${escapeHtml(rawVal)}</td>`;
              })
              .join('');
            return `<tr>${cells}</tr>`;
          })
          .join('');

  const totalesHtml =
    doc.totales && doc.totales.length > 0
      ? `<div class="totals-wrapper">
          <div class="totals-box">
            ${doc.totales
              .map(
                (t) => `<div class="total-row${t.destacado ? ' total-row-highlight' : ''}">
                  <span class="total-label">${escapeHtml(t.label)}</span>
                  <span class="total-value tabular-nums">${escapeHtml(t.value)}</span>
                </div>`
              )
              .join('')}
          </div>
        </div>`
      : '';

  const observacionHtml =
    doc.observacion && doc.observacion.trim()
      ? `<div class="obs-box">
          <span class="obs-label">Observaciones:</span>
          <span class="obs-text">${escapeHtml(doc.observacion.trim())}</span>
        </div>`
      : '';

  const firmasHtml = `<div class="signatures-grid" style="grid-template-columns: repeat(${firmas.length}, 1fr);">
      ${firmas
        .map(
          (f) => `<div class="signature-item">
            <div class="signature-line"></div>
            <div class="signature-label">${escapeHtml(f)}</div>
          </div>`
        )
        .join('')}
    </div>`;

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(doc.titulo)}</title>
  <style>
    @page {
      size: ${isLandscape ? 'letter landscape' : 'letter portrait'};
      margin: 12mm 12mm 14mm 12mm;
    }
    * {
      box-sizing: border-box;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #0f172a;
      font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
      font-size: ${isLandscape ? '9.5px' : '10.5px'};
      line-height: 1.4;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .doc-container {
      width: 100%;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      padding-bottom: 10px;
      border-bottom: 2px solid #0f172a;
      margin-bottom: 12px;
    }
    .company-block {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
    }
    .logo-box {
      width: 58px;
      height: 58px;
      flex-shrink: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      border: 1px solid #e2e8f0;
      border-radius: 4px;
      padding: 2px;
      background: #ffffff;
    }
    .logo-box img {
      max-width: 100%;
      max-height: 100%;
      object-fit: contain;
    }
    .company-name {
      font-size: 15px;
      font-weight: 700;
      color: #0f172a;
      margin: 0;
      letter-spacing: -0.01em;
    }
    .company-detail {
      font-size: 9.5px;
      color: #475569;
      margin: 2px 0 0 0;
    }
    .doc-block {
      text-align: right;
      flex-shrink: 0;
    }
    .doc-title {
      font-size: 13.5px;
      font-weight: 700;
      color: #0f172a;
      margin: 0;
      text-transform: uppercase;
      letter-spacing: 0.02em;
    }
    .doc-subtitle {
      font-size: 9.5px;
      color: #475569;
      margin: 2px 0 0 0;
    }
    .doc-consecutivo {
      font-family: "Cascadia Mono", "Consolas", monospace;
      font-size: 11px;
      font-weight: 700;
      color: #0f172a;
      margin-top: 4px;
    }
    .doc-date {
      font-size: 9.5px;
      color: #475569;
      margin-top: 2px;
    }
    .meta-grid {
      display: flex;
      flex-wrap: wrap;
      gap: 6px 18px;
      padding: 8px 10px;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 4px;
      margin-bottom: 12px;
      font-size: 9.5px;
    }
    .meta-item {
      display: inline-flex;
      gap: 4px;
    }
    .meta-label {
      font-weight: 600;
      color: #475569;
    }
    .meta-value {
      color: #0f172a;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 12px;
    }
    thead {
      display: table-header-group;
    }
    tr {
      page-break-inside: avoid;
    }
    th {
      background: #f1f5f9;
      color: #334155;
      font-weight: 700;
      font-size: ${isLandscape ? '8.5px' : '9px'};
      text-transform: uppercase;
      letter-spacing: 0.03em;
      padding: 6px 6px;
      border: 1px solid #cbd5e1;
    }
    td {
      padding: 5px 6px;
      border: 1px solid #cbd5e1;
      color: #0f172a;
      vertical-align: top;
      word-break: break-word;
    }
    tbody tr:nth-child(even) {
      background: #f8fafc;
    }
    .empty-row {
      text-align: center;
      padding: 16px;
      color: #64748b;
      font-style: italic;
    }
    .text-left { text-align: left; }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .tabular-nums { font-variant-numeric: tabular-nums; }
    .font-mono { font-family: "Cascadia Mono", "Consolas", monospace; }
    .totals-wrapper {
      display: flex;
      justify-content: flex-end;
      margin-bottom: 12px;
      page-break-inside: avoid;
    }
    .totals-box {
      min-width: 260px;
      border: 1px solid #cbd5e1;
      border-radius: 4px;
      overflow: hidden;
    }
    .total-row {
      display: flex;
      justify-content: space-between;
      gap: 16px;
      padding: 5px 10px;
      border-bottom: 1px solid #e2e8f0;
      font-size: 10px;
    }
    .total-row:last-child {
      border-bottom: none;
    }
    .total-row-highlight {
      background: #f1f5f9;
      font-weight: 700;
      font-size: 10.5px;
    }
    .total-label {
      color: #334155;
    }
    .total-value {
      color: #0f172a;
      font-weight: 600;
    }
    .obs-box {
      padding: 8px 10px;
      border: 1px solid #cbd5e1;
      border-radius: 4px;
      background: #ffffff;
      margin-bottom: 16px;
      font-size: 9.5px;
      page-break-inside: avoid;
    }
    .obs-label {
      font-weight: 700;
      color: #334155;
      margin-right: 4px;
    }
    .obs-text {
      color: #0f172a;
    }
    .signatures-grid {
      display: grid;
      gap: 28px;
      margin-top: 34px;
      margin-bottom: 16px;
      page-break-inside: avoid;
    }
    .signature-item {
      text-align: center;
    }
    .signature-line {
      border-top: 1px solid #334155;
      margin-bottom: 5px;
      height: 1px;
    }
    .signature-label {
      font-size: 9.5px;
      font-weight: 600;
      color: #334155;
    }
    .footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-top: 1px solid #e2e8f0;
      padding-top: 6px;
      margin-top: 10px;
      font-size: 8.5px;
      color: #64748b;
    }
  </style>
</head>
<body>
  <div class="doc-container">
    <div class="header">
      <div class="company-block">
        ${logoHtml}
        <div>
          <h1 class="company-name">${escapeHtml(empresa.nombre)}</h1>
          ${empresa.nit ? `<p class="company-detail">NIT / RUT: ${escapeHtml(empresa.nit)}</p>` : ''}
          ${contactoParts.length > 0 ? `<p class="company-detail">${escapeHtml(contactoParts.join(' · '))}</p>` : ''}
        </div>
      </div>
      <div class="doc-block">
        <h2 class="doc-title">${escapeHtml(doc.titulo)}</h2>
        ${doc.subtitulo ? `<p class="doc-subtitle">${escapeHtml(doc.subtitulo)}</p>` : ''}
        ${doc.consecutivo ? `<div class="doc-consecutivo">N.º ${escapeHtml(doc.consecutivo)}</div>` : ''}
        ${doc.fechaDocumento ? `<div class="doc-date">Fecha: ${escapeHtml(doc.fechaDocumento)}</div>` : ''}
      </div>
    </div>

    ${metadatosHtml}

    <table>
      <thead>
        <tr>${colHeadersHtml}</tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>

    ${totalesHtml}
    ${observacionHtml}
    ${firmasHtml}

    <div class="footer">
      <span>Generado el ${escapeHtml(generadoEl)} · Moneda: ${escapeHtml(empresa.monedaCodigo)} (${escapeHtml(empresa.monedaSimbolo)})</span>
      <span>Sistema de Inventario Desktop</span>
    </div>
  </div>
</body>
</html>`;
}

export async function renderizarHtmlAPdf(
  html: string,
  outputPath: string,
  landscape: boolean
): Promise<void> {
  // Carga perezosa de Electron para permitir pruebas unitarias de construirHtmlPdf en Node/Vitest
  let BrowserWindowCtor: typeof import('electron').BrowserWindow | undefined;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const electron = require('electron') as typeof import('electron');
    BrowserWindowCtor = electron.BrowserWindow;
  } catch {
    BrowserWindowCtor = undefined;
  }

  if (!BrowserWindowCtor) {
    throw new DomainError(
      'ERROR_INTERNO',
      'La generación de PDF requiere ejecutarse dentro del entorno de escritorio Electron.'
    );
  }

  const parentDir = path.dirname(path.resolve(outputPath));
  if (!fs.existsSync(parentDir)) {
    fs.mkdirSync(parentDir, { recursive: true });
  }

  const win = new BrowserWindowCtor({
    show: false,
    width: landscape ? 1200 : 900,
    height: 800,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  try {
    const dataUrl = `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
    await win.loadURL(dataUrl);

    const pdfBuffer = await win.webContents.printToPDF({
      landscape,
      printBackground: true,
      pageSize: 'Letter',
      margins: {
        marginType: 'default'
      }
    });

    fs.writeFileSync(outputPath, pdfBuffer);
  } finally {
    if (!win.isDestroyed()) {
      win.destroy();
    }
  }
}
