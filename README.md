# Sistema de Inventario Desktop — `01-electron`

Aplicación de escritorio **100% local para Windows** (sin login y sin servidor externo) para el control práctico e íntegro de inventarios, construida con **Electron 35 + React 19 + TypeScript + Tailwind CSS + SQLite nativo (`node:sqlite`)**.

Sigue el principio contable de **integridad de saldos**: el stock nunca se edita manualmente en la ficha del producto; siempre es el resultado matemático y transaccional (ACID) de los documentos registrados, con aritmética decimal exacta (`decimal.js`, `ROUND_HALF_UP`).

---

## 1. Módulos del Programa

| # | Módulo | Qué puedes hacer |
| :-: | :--- | :--- |
| **1** | **Tablero Principal (Dashboard)** | KPIs en tiempo real (referencias activas, unidades físicas, valor a costo promedio y valor potencial a venta), semáforo de agotados y punto de reorden, accesos directos rápidos, gráfico Top 5 de rotación del mes y productos sin movimiento (60/90 días). |
| **2** | **Catálogos y Maestros** | CRUD de **Productos** (SKU único, código de barras, foto local, categoría/subcategoría, unidad, stock mín/máx, precio de venta y costo promedio en solo lectura con historial; desactivación lógica sin `DELETE`), **Categorías** (hasta 2 niveles), **Unidades de Medida**, **Terceros** (proveedores/clientes) y **Bodegas**. |
| **3** | **Operaciones (Movimientos)** | Registro de **Entradas** (recalcula Costo Promedio Ponderado), **Salidas** (bloqueo de stock negativo configurable), **Ajustes** (motivo obligatorio), **Traslados entre Bodegas** (documento único con impacto espejo) e **Historial con Anulación** por contra-asiento (sin borrado físico). Soporta captura ágil con teclado y lector de código de barras. |
| **4** | **Kardex y Valorización** | Consulta cronológica por producto, rango de fechas y bodega específica o **Consolidado**, leyendo saldos y costos congelados por línea. Exportable a PDF, Excel y CSV. |
| **5** | **Toma Física** | Planilla de conteo por bodega/categoría (con opción de ocultar stock teórico), captura rápida por teclado, cálculo automático de sobrantes (verde) y faltantes (rojo) valorizados, y botón **Aplicar Ajustes** para conciliar automáticamente. |
| **6** | **Reportes y Exportación** | **Inventario Valorizado Actual**, **Reporte de Reabastecimiento** y **Histórico de Movimientos por Periodo**. Exportación a **PDF** (encabezado de empresa, logo y espacio para firmas), **Excel (`.xlsx`)** limpio sin celdas combinadas y **CSV** (UTF-8 BOM). |
| **7** | **Configuración y Mantenimiento** | Perfil de empresa (nombre, NIT/RUT, dirección, teléfono, logotipo), parámetros (moneda `COP $` por defecto, decimales, permitir stock negativo, prefijos `ENT-`/`SAL-`/`AJU-`/`TRA-`/`TF-`) y **Backup/Restauración** en `.zip`. |

---

## 2. Inicio Rápido (Desarrollo)

### Requisitos previos
- **Windows 10 / 11 (x64)**
- **Node.js 22.14+ o 26+** *(incluye `node:sqlite` nativo; no requiere Visual Studio C++ Build Tools)*

### Instalar dependencias e iniciar

Desde la carpeta `01-electron`:

```powershell
cd c:\Proyectos\Inventario\01-electron
npm install
npm run dev
```

> **Nota si tu `npm` bloquea scripts postinstall (`Error: Electron uninstall`):**
> Ejecuta `node node_modules\electron\install.js` (o aprueba los scripts de `electron` y `esbuild` en npm) para descargar/extraer el binario de Electron antes de `npm run dev`.

### Comandos útiles

```powershell
# Verificación estricta de tipos (Main, Preload y Renderer)
npm run typecheck

# Ejecutar suite completa de pruebas unitarias e integración (Vitest)
npm run test

# Compilar los bundles de producción (out/main, out/preload, out/renderer)
npm run build
```

---

## 3. Generar el Instalador y el Ejecutable de Windows

### A. Instalador Windows (`.exe` NSIS) + Ejecutable desempaquetado

```powershell
npm run package:win
```

Esto ejecuta `npm run build` y `electron-builder --win --x64`, generando en `01-electron\dist\`:
- **Instalador clásico de Windows:** `dist\Sistema de Inventario Setup 1.0.0.exe`
- **Carpeta con ejecutable directo (sin instalar):** `dist\win-unpacked\Sistema de Inventario.exe`

### B. Ejecutable portable único (1 solo `.exe` sin instalador)

```powershell
npm run build
npx electron-builder --win portable --x64
```

Genera un único archivo `dist\Sistema de Inventario 1.0.0.exe` listo para ejecutar directamente.

---

## 4. Cómo Instalar en Windows

### Con el instalador (`Setup`)
1. Ejecuta `Sistema de Inventario Setup 1.0.0.exe`.
2. Elige la carpeta de instalación (el asistente permite personalizarla).
3. Al finalizar, se crearán accesos directos en el **Escritorio** y en el **Menú Inicio** con el nombre **Sistema de Inventario**.
4. Ábrelo normalmente: en el primer arranque creará automáticamente la base de datos SQLite, las 6 unidades de medida base, la *Bodega Principal* y la configuración inicial en `COP ($)`.

### Con la versión portable
1. Copia `Sistema de Inventario 1.0.0.exe` a la carpeta que prefieras y haz doble clic para abrirlo.

---

## 5. Dónde se Guardan los Datos (SQLite, Fotos, Backups y Logs)

Por seguridad de permisos en Windows (`C:\Program Files` es de solo lectura) y para que actualizar o reinstalar el programa nunca borre tu inventario, todos los datos locales se almacenan en `%APPDATA%` (`app.getPath('userData')`):

- **En modo desarrollo (`npm run dev`):**
  `%APPDATA%\sistema-inventario-electron\`
- **En la aplicación instalada / empaquetada:**
  `%APPDATA%\Sistema de Inventario\`

Dentro de esa carpeta encontrarás el registro multi-empresa (`empresas.json`) y una carpeta aislada por cada empresa dentro de `empresas\<id-empresa>\`:

```text
├── empresas.json                 # Registro de empresas del contador y su color pastel
├── logs\
│   └── app.log                   # Registro local de errores con rotación (5 MB, máx. 3 archivos)
└── empresas\
    └── <id-empresa>\             # Ej. empresa-principal, ferreteria-norte, etc.
        ├── data\
        │   └── inventario.db     # Base de datos SQLite aislada (WAL + foreign_keys = ON)
        ├── media\
        │   ├── productos\        # Fotografías de productos de esa empresa
        │   └── empresa\          # Logotipo de esa empresa
        └── backups\              # Respaldos .zip independientes de esa empresa
```

> **Modo Multi-Empresa (para contadores):** Desde el selector superior de la barra lateral puedes crear tantas empresas como necesites, asignar a cada una un **color pastel identificador** (de una paleta curada de 24 tonos suaves), cambiar entre empresas en 1 clic y archivar/reactivar clientes. Cada empresa tiene su propia base SQLite, consecutivos (`ENT-0001`...), fotos y respaldos 100% separados. Si ya tenías datos previos en `data\inventario.db`, el sistema los migra automáticamente como tu primera empresa sin perder información.

Para abrir la carpeta rápidamente desde PowerShell:
```powershell
# Desarrollo
explorer "$env:APPDATA\sistema-inventario-electron"

# Producción (instalada)
explorer "$env:APPDATA\Sistema de Inventario"
```

### Cómo abrir y consultar la base de datos (`inventario.db`)

> **Importante:** Por el principio contable de integridad de saldos, usa estas herramientas **solo para consulta/auditoría**. No ejecutes `UPDATE` ni `DELETE` manuales sobre `stock_bodega`, `movimientos` o `movimientos_detalle` para no descuadrar el Kardex. Gracias al modo `WAL`, puedes consultar mientras la app está abierta, aunque se recomienda cerrarla si vas a copiar el archivo manualmente.

#### 1. Con DBeaver *(recomendado para inspección visual)*
1. Abre **DBeaver** (si no lo tienes: `winget install dbeaver.dbeaver` o desde [dbeaver.io](https://dbeaver.io/)).
2. Haz clic en **Nueva conexión** (ícono del enchufe) → selecciona **SQLite** → **Siguiente**.
3. En **Path**, selecciona el archivo:
   - Desarrollo: `%APPDATA%\sistema-inventario-electron\data\inventario.db`
   - Instalada: `%APPDATA%\Sistema de Inventario\data\inventario.db`
4. Si es la primera vez, DBeaver te pedirá descargar el driver `sqlite-jdbc` automáticamente; haz clic en **Descargar** y luego **Finalizar**.

#### 2. Con DB Browser for SQLite *(alternativa ligera para Windows)*
1. Instala **DB Browser for SQLite** (`winget install DBBrowserForSQLite.DBBrowserForSQLite` o desde [sqlitebrowser.org](https://sqlitebrowser.org/)).
2. Haz clic en **Abrir base de datos** y selecciona `inventario.db`.

#### 3. Con PowerShell *(sin instalar software adicional, usando Node)*
Puedes consultar directamente con el módulo `node:sqlite` que ya viene en Node 22.14+/26+:

```powershell
# Ver las 12 tablas y conteo rápido (modo desarrollo)
node -e "const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync(process.env.APPDATA + '\\sistema-inventario-electron\\data\\inventario.db', { readOnly: true }); console.table(db.prepare(\"SELECT name FROM sqlite_master WHERE type='table' ORDER BY name\").all());"

# Ver productos y su costo promedio
node -e "const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync(process.env.APPDATA + '\\sistema-inventario-electron\\data\\inventario.db', { readOnly: true }); console.table(db.prepare('SELECT id, sku, nombre, costo_promedio, precio_venta, activo FROM productos').all());"
```

*(Para la versión instalada, cambia `sistema-inventario-electron` por `Sistema de Inventario`.)*

#### 4. Con `sqlite3` desde CMD o PowerShell *(CLI oficial de SQLite)*
Si quieres consola interactiva SQLite (`sqlite>`), instala la herramienta oficial una sola vez:

```powershell
winget install SQLite.SQLite
```

Luego ábrela en **CMD (Símbolo del sistema)**:
```cmd
sqlite3 "%APPDATA%\sistema-inventario-electron\data\inventario.db"
```

O en **PowerShell**:
```powershell
sqlite3 "$env:APPDATA\sistema-inventario-electron\data\inventario.db"
```

Comandos útiles dentro de `sqlite>`:
```sql
.tables
.headers on
.mode column
SELECT * FROM configuracion;
SELECT * FROM productos;
SELECT * FROM stock_bodega;
.quit
```

---

## 6. Copias de Seguridad y Restauración

Desde **Configuración → Copias de Seguridad**:
- **Respaldo manual en 1 clic:** genera un archivo `.zip` consistente usando `VACUUM INTO` de SQLite junto con la carpeta `media/` (fotos y logotipo).
- **Respaldo automático al cerrar:** activado por defecto (configurable en el Módulo 7).
- **Restauración segura:** antes de reemplazar los datos, la aplicación valida el `.zip` contra *zip-slip*, comprueba `PRAGMA integrity_check`, `PRAGMA user_version` y las 12 tablas esperadas, crea un respaldo preventivo de rollback, cierra la conexión, limpia archivos `-wal`/`-shm` residuales y reabre la base restaurada.

---

## 7. Cómo Desinstalar

### Desinstalación normal (conserva tus datos por seguridad)
1. Abre **Configuración de Windows → Aplicaciones → Aplicaciones instaladas** (o *Panel de control → Desinstalar un programa*).
2. Busca **Sistema de Inventario** y haz clic en **Desinstalar**.
3. Esto elimina el ejecutable, los archivos del programa y los accesos directos del Escritorio y Menú Inicio, pero **mantiene intactos** tus datos en `%APPDATA%\Sistema de Inventario` por si reinstalas después.

### Borrado total (programa + base de datos + backups)
Después de completar el paso anterior, elimina la carpeta de datos locales:

```powershell
Remove-Item -Recurse -Force "$env:APPDATA\Sistema de Inventario"
```

*(Si usaste el `.exe` portable, solo borra el archivo `.exe` y, opcionalmente, esa misma carpeta de `%APPDATA%`.)*

---

## 8. Actualizaciones Automáticas (GitHub Releases)

La aplicación usa **`electron-updater`** conectado al repositorio **`https://github.com/Risgan/ElectronInventory`**.

### Cómo publicar una nueva versión
1. Sube el número de versión en `package.json` (por ejemplo de `"1.0.0"` a `"1.0.1"`).
2. Elige cualquiera de estas dos formas:
   - **Forma automática (1 comando):** configura tu token personal de GitHub (`GH_TOKEN` con permiso `repo` / `contents:write`) y corre:
     ```powershell
     $env:GH_TOKEN="tu_token_de_github"
     npm run release:win
     ```
     Esto compila, crea el Release en GitHub y sube el `.exe`, `.blockmap` y `latest.yml`. Luego entra a GitHub Releases y haz clic en **Publish release** (si se creó como borrador).
   - **Forma manual:** corre `npm run package:win`, crea un nuevo Release en `https://github.com/Risgan/ElectronInventory/releases` con el tag `v1.0.1` y adjunta los 3 archivos generados en `dist\`:
     - `Inventario Electron Setup 1.0.1.exe`
     - `Inventario Electron Setup 1.0.1.exe.blockmap`
     - `latest.yml`

### Qué pasa en el PC del usuario
- Al abrir **Inventario Electron** instalado, busca actualizaciones en segundo plano (sin fallar ni molestar si no hay internet). También puede hacer clic en **"Buscar actualizaciones"** abajo en la barra lateral.
- Si hay versión nueva, aparece un banner superior para **Descargar actualización** (con barra de progreso) y luego **Reiniciar e instalar ahora** (haciendo respaldo automático previo de la empresa activa).
- Todas las empresas, bases SQLite, fotos y backups en `%APPDATA%` se conservan intactos.

---

## 9. Documentación del Proyecto y Trazabilidad de la Agencia

- **Especificación funcional:** [especificaci_n_sistema_de_inventario_desktop.md](../especificaci_n_sistema_de_inventario_desktop.md)
- **Modelo Entidad-Relación (12 tablas):** [MER_sistema_inventario.md](../MER_sistema_inventario.md)
- **Stack multi-fase:** [STACK_TECNOLOGICO.md](../STACK_TECNOLOGICO.md)
- **Gate 1 — Reglas de negocio y criterios de aceptación (`BA`):** [docs/01-reglas-negocio.md](./docs/01-reglas-negocio.md)
- **Gate 2 — Plan de entrega y ownership (`PM`):** [docs/02-plan-entrega.md](./docs/02-plan-entrega.md)
- **Gate 3 — Diseño UX/UI (`UX/UI`):** [docs/03-diseno-ux-ui.md](./docs/03-diseno-ux-ui.md)
- **Gate 4 — Contratos técnicos congelados (`TL`):** [docs/CONTRACTS.md](./docs/CONTRACTS.md)
- **Gate 5 — Informe de pruebas (`QA`):** [docs/04-informe-qa.md](./docs/04-informe-qa.md)
- **Gate 6 — Confiabilidad y release (`SRE`):** [docs/05-release-sre.md](./docs/05-release-sre.md)
- **Gate 7 — Acta de aceptación final (`PO`):** [docs/06-acta-aceptacion-po.md](./docs/06-acta-aceptacion-po.md)
