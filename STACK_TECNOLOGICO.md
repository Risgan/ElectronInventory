# Stack Tecnológico y Hoja de Ruta Multi-Implementación (Desktop Windows)

Este repositorio implementa el mismo **Sistema de Inventario Desktop para Windows** —sin backend separado, 100% local con **SQLite**— en **4 tecnologías de escritorio distintas**, ejecutadas en fases independientes y secuenciales.

Todas las implementaciones comparten exactamente:
- La misma especificación funcional: [especificaci_n_sistema_de_inventario_desktop.md](./especificaci_n_sistema_de_inventario_desktop.md)
- El mismo Modelo Entidad-Relación (12 tablas SQLite): [MER_sistema_inventario.md](./MER_sistema_inventario.md)
- Las mismas reglas contables (integridad de saldos, Costo Promedio Ponderado, Kardex congelado, anulaciones por contra-asiento, sin `DELETE` físico).

---

## Resumen de Proyectos y Fases

| Fase | Carpeta | Tecnología Principal | Lenguaje | UI | Acceso a SQLite | Estado |
| :---: | :--- | :--- | :--- | :--- | :--- | :--- |
| **1** | `01-electron/` | **Electron + React** | TypeScript | React + Tailwind CSS | `better-sqlite3` vía IPC (Proceso Main) | **Activa (Inicio)** |
| **2** | `02-dotnet-desktop/` | **.NET 10 Desktop (Avalonia UI)** | C# (.NET 10) | Avalonia UI (XAML moderno) | EF Core 10 + `Microsoft.Data.Sqlite` | Pendiente |
| **3** | `03-winui3/` | **WinUI 3 (Windows App SDK)** | C# (.NET 10) | WinUI 3 nativo Windows 11 | EF Core 10 + `Microsoft.Data.Sqlite` | Pendiente |
| **4** | `04-wpf/` | **WPF (.NET 10)** | C# (.NET 10) | WPF + MVVM | EF Core 10 + `Microsoft.Data.Sqlite` | Pendiente |

> **Nota sobre Fase 2 (`02-dotnet-desktop`):** Como WinUI 3 y WPF tienen sus propias fases (3 y 4), para la Fase 2 de ".NET solo desktop sin backend" se propone **Avalonia UI** (o alternativamente **Photino.Blazor** si prefieres escribir vistas con Razor/HTML en C#). Se confirma antes de iniciar la Fase 2.

---

## Detalle del Stack por Proyecto

### Fase 1: `01-electron` — Electron + React + TypeScript + SQLite *(En curso)*
Aplicación de escritorio Windows sin servidor HTTP externo. Toda la lógica de negocio y el acceso a SQLite viven en el proceso **Main** de Electron, expuestos de forma segura y tipada al **Renderer** (React) mediante `contextBridge` e **IPC**.

- **Runtime Desktop:** Electron (empaquetado a `.exe` / instalador Windows con `electron-builder`)
- **Build & Dev:** `electron-vite` + Vite + TypeScript (strict mode)
- **Interfaz (Renderer):** React 19 + Tailwind CSS + `lucide-react` (iconos) + `recharts` (gráficos del Dashboard)
- **Base de datos:** SQLite embebido con `better-sqlite3` (modo WAL, claves foráneas activas, transacciones ACID síncronas)
- **Precisión contable:** `decimal.js` (evita errores de punto flotante en Costo Promedio Ponderado y Kardex)
- **Validación de esquemas:** `zod` (contratos IPC validados en runtime)
- **Exportación:**
  - **PDF:** `pdfmake` o `webContents.printToPDF` con plantilla limpia (logo de empresa + espacio de firmas)
  - **Excel / CSV:** `exceljs` (hojas limpias sin celdas combinadas)
- **Backups:** `archiver` / `adm-zip` (`.zip` con la base SQLite + carpeta de imágenes/logo, manual y automático al cerrar)
- **Pruebas:** `vitest` (pruebas unitarias obligatorias del motor contable, Kardex, traslados, anulaciones y toma física)

---

### Fase 2: `02-dotnet-desktop` — .NET 10 Desktop (Avalonia UI + SQLite)
Aplicación de escritorio nativa en C# puro sobre .NET 10 sin backend web.

- **Lenguaje y Runtime:** C# 14 / .NET 10 (`decimal` nativo de 128 bits para precisión financiera)
- **Framework UI:** Avalonia UI + `CommunityToolkit.Mvvm` (patrón MVVM)
- **Base de datos:** Entity Framework Core 10 + `Microsoft.Data.Sqlite` (acceso directo local)
- **Exportación:** `QuestPDF` (PDF) + `ClosedXML` (Excel `.xlsx`) + CSV nativo
- **Gráficos:** `LiveChartsCore.SkiaSharpView.Avalonia`
- **Backups:** `System.IO.Compression.ZipFile` (nativo en .NET)
- **Pruebas:** `xUnit` (pruebas del dominio contable en SQLite in-memory)

---

### Fase 3: `03-winui3` — WinUI 3 (Windows App SDK + SQLite)
Aplicación nativa moderna de Windows 11 con diseño Fluent Design.

- **Lenguaje y Runtime:** C# 14 / .NET 10 + Windows App SDK (WinUI 3)
- **UI & Arquitectura:** WinUI 3 + `CommunityToolkit.Mvvm` + `CommunityToolkit.WinUI.UI.Controls` (DataGrid)
- **Base de datos:** Entity Framework Core 10 + `Microsoft.Data.Sqlite`
- **Exportación:** `QuestPDF` (PDF) + `ClosedXML` (Excel `.xlsx`)
- **Gráficos:** `LiveChartsCore.SkiaSharpView.WinUI`
- **Backups:** `System.IO.Compression.ZipFile`
- **Pruebas:** `xUnit`

---

### Fase 4: `04-wpf` — WPF (.NET 10 + SQLite)
Aplicación clásica de escritorio Windows orientada a entornos corporativos y equipos legacy/modernos.

- **Lenguaje y Runtime:** C# 14 / .NET 10 + WPF
- **UI & Arquitectura:** WPF + `WPF-UI` (Fluent) o `MaterialDesignInXAML` + `CommunityToolkit.Mvvm`
- **Base de datos:** Entity Framework Core 10 + `Microsoft.Data.Sqlite`
- **Exportación:** `QuestPDF` (PDF) + `ClosedXML` (Excel `.xlsx`)
- **Gráficos:** `LiveChartsCore.SkiaSharpView.WPF`
- **Backups:** `System.IO.Compression.ZipFile`
- **Pruebas:** `xUnit`

---

## Estrategia de Trabajo

1. **Un proyecto a la vez:** Completamos, probamos y validamos `01-electron` de punta a punta antes de abrir `02-dotnet-desktop`.
2. **Base de datos compatible:** Al mantener el mismo MER en SQLite, la experiencia de uso y las reglas contables serán consistentes en las 4 versiones.
3. **Ventaja en Fases 2, 3 y 4 (.NET):** Al ser las tres en C# / .NET 10, se podrá reutilizar el diseño del dominio contable y las pruebas unitarias como referencia directa.
