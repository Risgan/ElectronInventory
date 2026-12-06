# 03 — Diseño UX/UI y Ergonomía de Captura Rápida

**Proyecto activo:** `01-electron` (Electron + React 19 + TypeScript + Tailwind CSS + `lucide-react` + `recharts` + `better-sqlite3` vía IPC + `decimal.js` + `zod` + `exceljs` + PDF)  
**Rol autor:** UX/UI (Product Designer) — Gate 3 (Supervisores: `BA`, `PO` y `TL`)  
**Fuentes de verdad:** `AGENTS.md`, `especificaci_n_sistema_de_inventario_desktop.md`, `MER_sistema_inventario.md`, `STACK_TECNOLOGICO.md`, `01-electron/docs/01-reglas-negocio.md`  
**Moneda por defecto:** `COP ($)` (configurable en Módulo 7).  
**Idioma obligatorio:** Español en toda la interfaz, mensajes de validación, confirmaciones y documentos exportados.  
**Regla de alcance:** Cero invención. Toda pantalla, pestaña, campo y acción corresponde estrictamente a los 7 módulos y al MER de 12 tablas.

---

## 1. Sistema Visual (Desktop Windows — React + Tailwind CSS)

Diseño orientado a operación diaria de bodega y control contable: alto contraste, densidad informativa equilibrada, estética limpia de escritorio Windows (tema claro único, sin motores de temas adicionales) y lectura instantánea de cifras y alertas.

### 1.1. Paleta de Colores (Tokens Tailwind)

| Uso semántico | Token Tailwind | Hex referencia | Aplicación concreta |
| :--- | :--- | :--- | :--- |
| Fondo de aplicación (canvas) | `bg-slate-50` | `#F8FAFC` | Fondo general del área de trabajo |
| Superficie de tarjetas y modales | `bg-white` | `#FFFFFF` | Cards KPI, tablas, formularios, diálogos |
| Fondo de barra lateral (Sidebar) | `bg-slate-900` | `#0F172A` | Contraste limpio que separa navegación de datos |
| Ítem activo en Sidebar | `bg-blue-600 text-white` | `#2563EB` | Módulo actual claramente identificable |
| Bordes y divisores | `border-slate-200` | `#E2E8F0` | Separadores de filas, inputs y tarjetas |
| Texto principal | `text-slate-900` | `#0F172A` | Títulos, valores numéricos, nombres de producto |
| Texto secundario / etiquetas | `text-slate-600` | `#475569` | Subtítulos, encabezados de tabla, metadatos |
| Texto auxiliar / placeholders | `text-slate-400` | `#94A3B8` | Hints de búsqueda y atajos de teclado |
| Acción primaria | `bg-blue-600 hover:bg-blue-700 text-white` | `#2563EB` | Guardar, Registrar, Aplicar, Exportar |
| Acción secundaria | `bg-white border border-slate-300 text-slate-700 hover:bg-slate-50` | `#FFFFFF` | Cancelar, Limpiar filtros, Volver |
| **Semáforo Rojo (Crítico)** | `bg-red-50 text-red-700 border-red-200` | `#B91C1C` | Agotado (`stock <= 0`), Faltante (`dif < 0`), Anulado, Error |
| **Semáforo Ámbar (Alerta)** | `bg-amber-50 text-amber-800 border-amber-200` | `#92400E` | Punto de reorden (`0 < stock <= stock_min`), En progreso |
| **Semáforo Verde (Positivo)** | `bg-emerald-50 text-emerald-700 border-emerald-200` | `#047857` | Sobrante (`dif > 0`), Activo, Conciliada, Éxito |
| **Neutro / Informativo** | `bg-slate-100 text-slate-700 border-slate-200` | `#334155` | Cuadrado (`dif = 0`), Inactivo, Cancelada, Traslado interno |

### 1.2. Tipografía y Jerarquía

- **Fuente UI:** Pila nativa de Windows para renderizado nítido sin latencia: `font-sans` (`"Segoe UI", system-ui, -apple-system, sans-serif`).
- **Fuente Monoespaciada:** `font-mono` (`"Cascadia Mono", "Consolas", monospace`) exclusiva para **SKU**, **Códigos de barras** y **Consecutivos** (`ENT-0001`, `SAL-0042`, `TF-0003`).

| Nivel | Clases Tailwind | Uso |
| :--- | :--- | :--- |
| Título de módulo (H1) | `text-xl font-semibold text-slate-900 tracking-tight` | Cabecera principal de cada módulo |
| Título de sección / modal (H2) | `text-base font-semibold text-slate-900` | Secciones de formulario, títulos de modales |
| Valor KPI principal | `text-2xl font-bold text-slate-900 tabular-nums` | Tarjetas del Dashboard |
| Cuerpo / celdas de tabla | `text-sm text-slate-800` | Contenido estándar de filas e inputs |
| Encabezado de tabla (`th`) | `text-xs font-semibold uppercase tracking-wider text-slate-500` | Cabeceras de columnas |
| Etiqueta de campo (`label`) | `text-xs font-medium text-slate-700` | Formularios y filtros |
| Mensaje auxiliar / error | `text-xs` (`text-slate-500` o `text-red-600`) | Validaciones inline y ayudas |

### 1.3. Espaciado, Resolución y Densidad de Tablas

- **Resolución objetivo Windows:** Optimizado desde `1280×720` (mínimo sin scroll horizontal en la estructura base) hasta `1920×1080` y superiores.
- **Contenedor principal:** `p-6 space-y-5 max-w-[1600px] mx-auto` con scroll vertical independiente del sidebar (`h-screen overflow-hidden flex`).
- **Tablas densas de inventario:**
  - Altura de fila estándar: `py-2.5 px-3` (36–40 px aprox.) para ver 12–18 registros por pantalla sin fatiga visual.
  - Encabezado fijo (`sticky top-0 bg-slate-50 border-b border-slate-200 z-10`).
  - Efecto hover sutil (`hover:bg-slate-50/80`) y filas de totales con `bg-slate-100/80 font-semibold border-t-2 border-slate-300`.
- **Controles de formulario:** Inputs de altura `h-9` (`px-3 text-sm rounded-md border border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none`). Campos de solo lectura con `bg-slate-100 text-slate-600 cursor-not-allowed`.

### 1.4. Badges de Semáforo y Estados

Componente reutilizable `<StatusBadge />`: `inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium border`.

| Contexto | Valor / Regla | Color | Etiqueta visible |
| :--- | :--- | :--- | :--- |
| Stock en Dashboard / Catálogo | `stock_global <= 0` | Rojo | `Agotado` |
| Stock en Dashboard / Catálogo | `0 < stock_global <= stock_min` | Ámbar | `Reorden` |
| Stock en Dashboard / Catálogo | `stock_global > stock_min` | Verde | `Normal` |
| Diferencia en Toma Física | `diferencia > 0` | Verde | `Sobrante` (`+X`) |
| Diferencia en Toma Física | `diferencia < 0` | Rojo | `Faltante` (`-X`) |
| Diferencia en Toma Física | `diferencia = 0` | Neutro | `Cuadrado` (`0`) |
| Estado de Movimiento | `ACTIVO` | Verde | `Activo` |
| Estado de Movimiento | `ANULADO` | Rojo | `Anulado` |
| Estado de Toma Física | `EN_PROGRESO` | Ámbar | `En progreso` |
| Estado de Toma Física | `CONCILIADA` | Verde | `Conciliada` |
| Estado de Toma Física | `CANCELADA` | Neutro | `Cancelada` |
| Estado de Maestro | `activo = 1` / `activo = 0` | Verde / Neutro | `Activo` / `Inactivo` |

### 1.5. Alineación Numérica, Moneda y Fechas

- **Regla estricta de alineación en tablas y formularios:**
  - **Izquierda (`text-left`):** Texto, nombres, SKU, consecutivos, terceros, observaciones.
  - **Centro (`text-center`):** Badges de estado, unidades de medida (`UND`, `KG`), casillas de verificación, botones de acción.
  - **Derecha (`text-right tabular-nums`):** Todas las cantidades, stocks, costos unitarios, precios de venta, valores totales, utilidades y diferencias.
- **Formato de moneda:** Usa `configuracion.moneda_simbolo` y `configuracion.decimales_moneda` (por defecto `COP`, símbolo `$`, 2 decimales, separador de miles `.` y decimal `,` en formato `es-CO`, ej. `$ 1.250.000,00`, o configurable sin perder precisión decimal de `decimal.js`).
- **Formato de cantidades:** Respeta `unidades_medida.permite_decimales`:
  - Si `permite_decimales = 0`: muestra y acepta únicamente enteros (`15`).
  - Si `permite_decimales = 1`: muestra hasta `configuracion.decimales_cantidad` (ej. `12,50`).
- **Formato de fechas:** `DD/MM/YYYY` en filtros/tablas resumidas y `DD/MM/YYYY HH:mm` en Kardex, historial de movimientos y PDF.

---

## 2. Arquitectura de Navegación (Sidebar + Accesos Rápidos)

### 2.1. Estructura Shell de Ventana

```text
+-----------------------+---------------------------------------------------------------+
|  SIDEBAR (240px fijo) |  BARRA SUPERIOR CONTEXTUAL (56px, bg-white, border-b)         |
|  bg-slate-900         |  [Título del Módulo]        [Moneda: COP ($)] [Acción Prim.]  |
|                       +---------------------------------------------------------------+
|  [Logo / Nombre Emp.] |                                                               |
|                       |  ÁREA DE CONTENIDO (bg-slate-50, overflow-y-auto, p-6)        |
|  1. Tablero Principal |  - Sub-pestañas del módulo (cuando aplique)                   |
|  2. Catálogos         |  - Filtros / Barra de captura                                 |
|  3. Operaciones       |  - Tabla / Formulario / Reporte                               |
|  4. Kardex            |                                                               |
|  5. Toma Física       |                                                               |
|  6. Reportes          |                                                               |
|  7. Configuración     |                                                               |
|                       |                                                               |
|  -------------------  |                                                               |
|  [Respaldo rápido] *  |  (* Solo enlace directo a Configuración > Copias de Seguridad)|
+-----------------------+---------------------------------------------------------------+
```

### 2.2. Mapa de los 7 Módulos (1 clic en Sidebar)

| # | Módulo en Sidebar | Icono (`lucide-react`) | Sub-vistas / Pestañas internas (sin inventar módulos) |
| :-: | :--- | :--- | :--- |
| 1 | **Tablero Principal** | `LayoutDashboard` | Vista única: KPIs + Accesos directos + Semáforo de alertas + Top de rotación y sin movimiento |
| 2 | **Catálogos** | `Package` | Pestañas: `Productos`, `Categorías y Unidades`, `Terceros`, `Bodegas` |
| 3 | **Operaciones** | `ArrowLeftRight` | Pestañas: `Entradas`, `Salidas`, `Ajustes`, `Traslados`, `Historial y Anulación` |
| 4 | **Kardex** | `BookOpen` | Vista única: Filtros (Producto, Rango de fechas, Bodega/Consolidado) + Tabla cronológica + Exportar |
| 5 | **Toma Física** | `ClipboardCheck` | Lista de tomas (`EN_PROGRESO`, `CONCILIADA`, `CANCELADA`) → Vista de conteo y conciliación |
| 6 | **Reportes** | `FileBarChart2` | Pestañas: `Inventario Valorizado`, `Reabastecimiento`, `Histórico de Movimientos` |
| 7 | **Configuración** | `Settings` | Pestañas: `Perfil de la Empresa`, `Parámetros y Reglas`, `Copias de Seguridad` |

### 2.3. Accesos Directos del Dashboard

Ubicados inmediatamente debajo del encabezado o integrados en la banda superior del **Tablero Principal**, siempre visibles sin hacer scroll:
1. **Registrar Entrada** (`bg-emerald-600 hover:bg-emerald-700 text-white`) → Navega directo a `Operaciones > Entradas` con foco en el formulario.
2. **Registrar Salida** (`bg-blue-600 hover:bg-blue-700 text-white`) → Navega directo a `Operaciones > Salidas` con foco en el formulario.
3. **Consultar Kardex** (`bg-white border border-slate-300 text-slate-800`) → Navega directo a `Kardex` con foco en el buscador de producto.

---

## 3. Diseño de Pantallas y Ergonomía de Captura Rápida

### 3.0. Patrón Estándar de Captura Rápida (Teclado + Lector de Código de Barras)

Los lectores de código de barras USB/Bluetooth en Windows operan en modo **HID (emulación de teclado)** enviando los dígitos rápidamente seguidos de `Enter`. Para aprovecharlo al máximo en **Operaciones** y **Toma Física**:

1. **Foco automático inicial:** Al entrar a Entradas, Salidas, Ajustes, Traslados o a una Toma Física abierta, el cursor se ubica automáticamente en el campo de búsqueda/escaneo (`SKU, código de barras o nombre`).
2. **Detección exacta por código de barras / SKU:**
   - Al presionar `Enter` en el buscador: si hay coincidencia exacta por `codigo_barras` o `sku` de un producto activo, el ítem se agrega inmediatamente a la tabla (o si ya existe en la grilla de Entrada/Salida/Traslado, incrementa su cantidad en `+1` y resalta la fila brevemente con `bg-blue-50` durante 600 ms).
   - Si el usuario escribe parte del nombre, se despliega un popover navegable con `↑` / `↓` y `Enter` para seleccionar.
   - Si el código escaneado no existe o corresponde a un producto inactivo (`activo = 0`), muestra alerta inline inmediata junto al buscador sin perder el foco y selecciona el texto para re-escanear de inmediato.
3. **Atajos de teclado consistentes en pantallas operativas:**
   - `F2`: Regresar foco al campo de escaneo/búsqueda de producto.
   - `Enter` en celda de `Cantidad`: avanza a `Costo unitario` (en Entradas) o `Precio unitario` (en Salidas) y luego regresa el foco al buscador para el siguiente ítem.
   - `Delete` (con fila seleccionada y fuera de un input): quita la línea del borrador actual.
   - `Esc`: cierra dropdown de búsqueda o modal abierto.
   - `Ctrl + Enter`: dispara la acción de guardar documento (deshabilitado mientras haya errores de validación o petición IPC en curso para evitar duplicados).

---

### Módulo 1: Tablero Principal (Dashboard)

- **Banda 1 — Accesos Directos:** 3 botones grandes y claros (`Registrar Entrada`, `Registrar Salida`, `Consultar Kardex`).
- **Banda 2 — 4 Tarjetas KPI (`grid-cols-4 gap-4`):**
  1. *Referencias Activas* (entero `tabular-nums`, solo `activo = 1`).
  2. *Unidades Físicas en Bodega* (suma en bodegas activas).
  3. *Valor Total a Costo* (moneda configurada, `COP ($)` por defecto).
  4. *Valor Potencial a Venta* (moneda configurada).
- **Banda 3 — Semáforo de Alertas (`grid-cols-2 gap-4`):**
  - **Tarjeta izquierda (Rojo — Agotados, `stock_global <= 0`):** Tabla compacta con `SKU`, `Producto`, `Stock Actual` (0 en rojo), `Stock Mín.` y acción rápida `Ver Kardex`.
  - **Tarjeta derecha (Ámbar — Punto de Reorden, `0 < stock_global <= stock_min`):** Tabla compacta con `SKU`, `Producto`, `Stock Actual`, `Stock Mín.` y acción rápida `Ver Kardex`.
- **Banda 4 — Top de Rotación y Sin Movimiento (`grid-cols-2 gap-4`):**
  - **Top 5 Mayor Salida del Mes:** Gráfico de barras horizontal con `recharts` (etiquetas claras, tooltip formateado, sin anulados ni traslados internos) o tabla compacta con unidades salidas.
  - **Productos Sin Movimiento:** Selector simple `60 días` | `90 días` (toggle de 2 botones) + tabla compacta con `SKU`, `Producto`, `Stock Actual` y `Último Movimiento`.

---

### Módulo 2: Catálogos y Datos Maestros

Pestañas superiores: `Productos` | `Categorías y Unidades` | `Terceros` | `Bodegas`.

#### 2.1. Productos
- **Barra de herramientas:** Buscador (`SKU, código de barras o nombre`), filtro por `Categoría`, filtro de estado (`Activos` / `Inactivos` / `Todos`), botón primario `+ Nuevo Producto`.
- **Tabla:** `Foto` (miniatura 32×32 opcional con ícono fallback), `SKU` (`font-mono`), `Nombre / Marca`, `Categoría`, `Unidad`, `Stock Global` (solo lectura, `text-right tabular-nums` + badge semáforo), `Costo Promedio`, `Precio Venta`, `Estado`, `Acciones` (`Editar`, `Kardex`, `Desactivar / Activar` o `Eliminar` solo si no tiene historial ni stock).
- **Modal / Panel de Formulario de Producto:**
  - **Campos:** `sku`*, `codigo_barras`, `nombre`*, `marca`, `descripcion`, `id_categoria`* (selector agrupado Categoría → Subcategoría), `id_unidad`*, `stock_min`*, `stock_max`*, `costo_promedio`*, `precio_venta`*, `imagen_path` (selector de archivo local con vista previa y botón quitar).
  - **Reglas visibles en UI:**
    - **Nunca existe campo editable de Stock.** En modo edición se muestra únicamente un indicador informativo de solo lectura: *"El stock se calcula exclusivamente desde Movimientos"*.
    - Si el producto ya tiene movimientos (`movimientos_detalle`), el campo `costo_promedio` se muestra **bloqueado en solo lectura** con tooltip explicativo: *"Calculado automáticamente por Costo Promedio Ponderado"*.

#### 2.2. Categorías y Unidades de Medida
- Layout de 2 columnas (`grid-cols-2 gap-6`):
  - **Izquierda — Categorías (máx. 2 niveles):** Vista de árbol simple (Categoría raíz con sus Subcategorías indentadas), botón `+ Nueva Categoría`. Formulario: `nombre`*, `id_padre` (opcional; el selector solo lista categorías raíz activas para impedir un tercer nivel), `activa`.
  - **Derecha — Unidades de Medida:** Tabla con `Nombre`, `Abreviatura` (`UND`, `CAJ`, `PAQ`, `KG`, `LT`, `MT`), `¿Decimales?` (`Sí`/`No`), `Estado`, `Acciones`. Formulario: `nombre`*, `abreviatura`*, `permite_decimales` (checkbox), `activa`.

#### 2.3. Terceros (Proveedores y Clientes)
- **Filtros:** Búsqueda por `documento` o `nombre`, filtro por `tipo` (`Todos`, `PROVEEDOR`, `CLIENTE`, `AMBOS`), filtro `Activos/Inactivos`.
- **Tabla:** `Tipo` (badge), `NIT / Cédula`, `Nombre / Razón Social`, `Teléfono`, `Correo`, `Estado`, `Acciones`.
- **Formulario:** `tipo`*, `documento`* (NIT/Cédula), `nombre`*, `telefono`, `email`, `direccion`, `activo`. Si tiene movimientos asociados, oculta/deshabilita borrado físico y ofrece únicamente `Desactivar`.

#### 2.4. Bodegas / Ubicaciones
- **Tabla:** `Nombre`, `Ubicación`, `Descripción`, `Principal` (badge), `Estado`, `Acciones`.
- **Formulario:** `nombre`*, `ubicacion`, `descripcion`, `es_principal` (checkbox), `activa`.
- **Protección visual:** Si es la única bodega activa del sistema, el botón `Desactivar` aparece deshabilitado con tooltip: *"Debe existir al menos una bodega activa"*.

---

### Módulo 3: Operaciones (Movimientos de Inventario)

Pestañas superiores: `Entradas` | `Salidas` | `Ajustes` | `Traslados` | `Historial y Anulación`.

Todas las pantallas de captura (`Entradas`, `Salidas`, `Ajustes`, `Traslados`) comparten una ergonomía uniforme de 3 bloques verticales:
1. **Encabezado del documento** (tarjeta compacta de 1–2 filas con los metadatos obligatorios).
2. **Barra de escaneo/búsqueda rápida** (`F2`, foco automático, lector de código de barras) + **Tabla de detalle editable**.
3. **Barra inferior fija de totales y guardado** (Total ítems, Total unidades, Valor total del documento + botones `Limpiar` y `Guardar [Tipo]` `Ctrl+Enter`).

#### 3.1. Registro de Entradas (Compras / Ingresos)
- **Encabezado:** `Proveedor`* (terceros activos `PROVEEDOR`/`AMBOS`), `Bodega Destino`* (preselecciona bodega principal activa), `Fecha y hora`* (default actual), `N.º Factura / Remisión` (`numero_referencia`, opcional), `Observación` (opcional).
- **Tabla de ítems:** `SKU`, `Producto`, `Unidad`, `Cantidad`* (`> 0`, respeta `permite_decimales`), `Costo Unitario`* (`>= 0`, precarga `costo_promedio` actual como referencia editable), `Valor Total` (calculado exacto, solo lectura), `Quitar`.
- **Nota sutil en pie:** *"Al guardar se actualizará el stock y se recalculará el Costo Promedio Ponderado."*

#### 3.2. Registro de Salidas (Ventas / Despachos)
- **Encabezado:** `Tipo de Salida`* (`VENTA`, `CONSUMO_INTERNO`, `MUESTRA`), `Cliente / Destinatario` (obligatorio si `VENTA`; opcional en `CONSUMO_INTERNO`/`MUESTRA`), `Bodega Origen`*, `Fecha y hora`*, `N.º Referencia` (opcional), `Observación` (opcional).
- **Tabla de ítems:** `SKU`, `Producto`, `Disponible` (badge en tiempo real del stock en la bodega origen seleccionada), `Cantidad`*, `Costo Prom. (ref.)` (solo lectura), `Precio Unitario` (editable, precarga `precio_venta`), `Subtotal`, `Quitar`.
- **Validación en tiempo real:** Si `permitir_stock_negativo = 0` y la cantidad (o suma acumulada del mismo producto en varias filas) supera el disponible en la bodega origen, la celda se marca en rojo con mensaje inline: *"Stock insuficiente en [Bodega]: disponible X, solicitado Y"* y bloquea el botón Guardar.

#### 3.3. Ajustes de Inventario
- **Encabezado:** `Tipo de Ajuste`* (selector segmentado: `Ajuste de Entrada (+)` vs. `Ajuste de Salida (-)`), `Motivo / Subtipo`* (`MERMA`, `DANO`, `ROBO`, `VENCIMIENTO`, `SOBRANTE`), `Bodega`*, `Fecha y hora`*, **`Observación / Justificación`*** (campo obligatorio destacado con asterisco y contador mínimo).
- **Tabla de ítems:** `SKU`, `Producto`, `Stock Actual en Bodega`, `Cantidad`*, `Costo Unitario` (en `AJUSTE_ENTRADA` precarga `costo_promedio` y permite editar; en `AJUSTE_SALIDA` es solo lectura igual al `costo_promedio` vigente), `Valor Total`, `Quitar`.
- En `AJUSTE_SALIDA` aplica el mismo control visual de stock disponible en tiempo real.

#### 3.4. Traslados entre Bodegas
- **Encabezado:** `Bodega Origen`*, `Bodega Destino`* (el selector excluye o marca error inmediato si coincide con Origen), `Fecha y hora`*, `Observación` (opcional).
- **Tabla de ítems:** `SKU`, `Producto`, `Disponible en Origen`, `Cantidad a Trasladar`*, `Costo Unitario` (solo lectura = `costo_promedio`), `Valor Total`, `Quitar`.
- Aplica control de stock disponible en `Bodega Origen` en tiempo real.

#### 3.5. Historial y Anulación de Documentos
- **Filtros:** Rango de fechas (`Desde` / `Hasta`), `Tipo` (`Todos`, `ENTRADA`, `SALIDA`, `AJUSTE_ENTRADA`, `AJUSTE_SALIDA`, `TRASLADO`, `ANULACION`), `Estado` (`Todos`, `ACTIVO`, `ANULADO`), `Tercero`, búsqueda por consecutivo o referencia.
- **Tabla:** `Consecutivo` (`font-mono`), `Fecha y hora`, `Tipo / Subtipo`, `Tercero`, `Bodega(s)`, `Valor Total` (`text-right tabular-nums`), `Estado` (badge verde `Activo` / rojo `Anulado`), `Acciones`:
  - `Ver detalle` (abre modal con el comprobante completo, líneas, enlace al documento anulado/contra-asiento si existe, y botones `Exportar PDF` / `Exportar Excel`).
  - `Anular` (visible **únicamente** si `estado = 'ACTIVO'` y `tipo != 'ANULACION'`; nunca existe botón `Eliminar`).

---

### Módulo 4: Kardex y Valorización

- **Barra de filtros (arriba, siempre visible):**
  1. `Producto`* (selector buscable por SKU, código de barras o nombre; foco automático al abrir).
  2. `Bodega`: selector con opción **`Consolidado (Todas las bodegas)`** por defecto o una bodega específica.
  3. `Rango de fechas`: `Desde` y `Hasta`.
  4. Botones de exportación: `PDF`, `Excel (.xlsx)`, `CSV`.
- **Resumen compacto del producto seleccionado:** `SKU`, `Nombre`, `Categoría / Unidad`, `Stock Actual` (bodega o global según filtro), `Costo Promedio Vigente`, `Valorización Actual`.
- **Tabla cronológica detallada (orden ascendente `fecha`, `id`):**
  - Encabezado de 2 niveles limpio para lectura contable:
    - **Documento:** `Fecha y Hora` | `Documento` (`ENT-0001`, etc.) | `Detalle / Tercero`
    - **Entradas** (tinte suave `bg-emerald-50/40`): `Cant.` | `Costo Unit.` | `Valor Total`
    - **Salidas** (tinte suave `bg-red-50/40`): `Cant.` | `Costo Unit.` | `Valor Total`
    - **Saldos** (tinte suave `bg-slate-100/70`): `Cant.` | `Costo Prom.` | `Valor Saldo`
  - **Traslados en vista Consolidado:** Se muestran en una única fila neutra con badge `Traslado interno (Bodega A → Bodega B)` sin sumar ni restar en el saldo global ni cambiar el costo promedio.
  - **Anulaciones:** Muestran su consecutivo de contra-asiento y referencia al documento anulado (`Anula ENT-0012`).

---

### Módulo 5: Toma Física (Inventario Físico)

#### 5.1. Lista de Tomas Físicas
- **Barra superior:** Botón `+ Nueva Toma Física`, filtro por estado (`EN_PROGRESO`, `CONCILIADA`, `CANCELADA`).
- **Tabla:** `Consecutivo` (`TF-0001`), `Fecha Inicio`, `Fecha Cierre`, `Bodega`, `Categoría` (o `Todas`), `Estado` (badge), `Acciones` (`Continuar conteo` si `EN_PROGRESO`, `Ver resumen` si `CONCILIADA`/`CANCELADA`).
- **Modal "Nueva Toma Física":**
  - `Bodega`* (activa), `Categoría` (opcional; vacío = todas), checkbox `Ocultar stock teórico durante el conteo (conteo ciego)` (`ocultar_stock_teorico`), `Observación` (opcional).
  - Al confirmar, congela `stock_teorico` y `costo_unitario_momento`, crea la toma `EN_PROGRESO` y abre directamente la pantalla de captura.

#### 5.2. Captura de Conteo y Conciliación
- **Cabecera de la toma:** Consecutivo, Bodega, Categoría, Estado, toggle visible `Mostrar/Ocultar Stock Teórico` (controla `ocultar_stock_teorico`), botones `Exportar Planilla PDF` (para imprimir en bodega con espacio en blanco), `Exportar Excel`, `Cancelar Toma` y botón primario **`Aplicar Ajustes`**.
- **Barra de captura rápida:** Campo de escaneo/búsqueda (`F2`) por código de barras/SKU/nombre que posiciona el cursor directamente en la celda `Stock Físico` de ese producto.
- **Tabla tipo hoja de cálculo rápida:**
  - Columnas: `SKU`, `Producto`, `Unidad`, *(si `ocultar_stock_teorico = 0`: `Stock Teórico`)*, **`Stock Físico`** (input numérico con navegación `Enter` / `↓` / `↑` hacia la fila siguiente/anterior), *(si no oculto: `Diferencia` con badge verde sobrante / rojo faltante / neutro cuadrado, `Costo Unit.`, `Valor Diferencia` en verde/rojo)*, checkbox `Aprobar` (`aprobado`).
  - **Resumen superior/inferior (visible cuando `ocultar_stock_teorico = 0`):** Total productos contados vs. pendientes, Total Sobrantes (verde, moneda), Total Faltantes (rojo, moneda), Diferencia Neta.
- **Estado `CONCILIADA`:** Tabla en solo lectura con enlaces directos a los documentos generados (`id_movimiento_ajuste_entrada` y/o `id_movimiento_ajuste_salida`).

---

### Módulo 6: Reportes y Exportación

Pestañas superiores: `Inventario Valorizado` | `Reabastecimiento` | `Histórico de Movimientos`.
Cada pestaña incluye barra de filtros + botones unificados `Exportar PDF`, `Exportar Excel (.xlsx)` y `Exportar CSV`.

1. **Inventario Valorizado Actual:**
   - **Filtros:** `Bodega` (Todas / específica), `Categoría` (Todas / específica).
   - **Tabla:** `SKU`, `Producto`, `Categoría`, `Unidad`, `Stock Actual`, `Costo Promedio`, `Costo Total`, `Precio Venta`, `Utilidad Proyectada` (`(precio_venta - costo_promedio) * stock`).
   - **Fila de totales consolidados** al pie: Total Unidades, Costo Total del Inventario, Valor a Venta y Utilidad Proyectada Total.
2. **Reporte de Reabastecimiento:**
   - **Filtros:** `Bodega` (opcional), `Categoría` (opcional). Lista exclusivamente productos activos con `stock_actual < stock_min`.
   - **Tabla:** `SKU`, `Producto`, `Categoría`, `Stock Actual` (badge rojo si 0, ámbar si > 0), `Stock Mínimo`, `Stock Máximo`, **`Cantidad Sugerida a Pedir`** (`max(0, stock_max - stock_actual)` destacada en negrita `tabular-nums`).
3. **Histórico de Movimientos por Periodo:**
   - **Filtros:** `Desde`*, `Hasta`*, `Agrupar por`* (`Fechas`, `Categorías`, `Proveedores`). Excluye automáticamente documentos `ANULADO`.
   - **Tabla comparativa:** `Grupo` (Fecha / Categoría / Proveedor), `Cant. Entradas`, `Valor Entradas`, `Cant. Salidas`, `Valor Salidas`, `Balance Neto` (cantidades y valor).

---

### Módulo 7: Configuración y Mantenimiento

Pestañas superiores: `Perfil de la Empresa` | `Parámetros y Reglas` | `Copias de Seguridad`.

1. **Perfil de la Empresa:**
   - Campos de `configuracion (id = 1)`: `empresa_nombre`*, `empresa_nit`, `empresa_direccion`, `empresa_telefono`, `moneda_codigo`* (default `COP`), `moneda_simbolo`* (default `$`), y selector de logotipo (`empresa_logo_path`) con vista previa en proporción real de encabezado PDF y botón `Quitar logo`.
   - Botón `Guardar Perfil`.
2. **Parámetros y Reglas:**
   - **Control de stock:** Switch `Permitir stock negativo` (`permitir_stock_negativo`, por defecto desactivado) con nota de advertencia clara: *"No afecta anulaciones de entradas ni traslados, que siempre validan stock suficiente."*
   - **Precisión numérica:** `Decimales en cantidades` (`0–4`, default `2`), `Decimales en moneda` (`0–4`, default `2`).
   - **Prefijos de numeración:** `Entrada` (`ENT-`), `Salida` (`SAL-`), `Ajuste` (`AJU-`), `Traslado` (`TRA-`), `Toma Física` (`TF-`) con vista previa en vivo del formato (`ENT-0001`). Nota: *"Aplica únicamente a documentos nuevos."*
   - Botón `Guardar Parámetros`.
3. **Copias de Seguridad (Backup y Restauración):**
   - **Ruta de respaldos (`ruta_backups`):** Campo de solo lectura con botón `Cambiar carpeta...` (diálogo nativo de Windows).
   - **Respaldo automático:** Switch `Crear copia de seguridad automática al cerrar la aplicación` (`backup_automatico_al_cerrar`, default activo).
   - **Tarjetas de acción (`grid-cols-2 gap-4`):**
     - *Crear Respaldo Manual:* Botón primario `Generar Backup (.zip)` en un clic; muestra fecha/hora y ruta del último respaldo exitoso.
     - *Restaurar Respaldo:* Botón con borde rojo `Restaurar desde archivo (.zip)...` que abre diálogo de selección de archivo, valida integridad del `.zip` y dispara el modal de confirmación crítica.

---

## 4. Estados de Interfaz, Validaciones, Confirmaciones Críticas y Plantilla PDF

### 4.1. Estados Completos de UI

| Estado | Comportamiento visual obligatorio |
| :--- | :--- |
| **Carga (Loading)** | Tablas y KPIs muestran esqueletos (`animate-pulse bg-slate-200 rounded`) manteniendo altura estable (sin saltos). Botones en curso muestran spinner (`Loader2 animate-spin`), etiqueta en gerundio (`Guardando...`, `Exportando...`) y atributo `disabled`. |
| **Estado Vacío (Sin datos)** | Contenedor centrado con ícono `lucide-react` en `text-slate-300`, título claro en español, una línea explicativa y botón CTA primario cuando corresponda (ej.: *"No hay productos registrados"* → `+ Crear primer producto`; en Kardex antes de elegir producto: *"Selecciona o escanea un producto para consultar su historial"*). |
| **Estado Vacío (Sin resultados de filtro)** | Mensaje *"No se encontraron registros con los filtros aplicados"* + botón secundario `Limpiar filtros`. |
| **Error de operación / IPC** | Banner rojo inline (`bg-red-50 border border-red-200 text-red-800`) en la parte superior del formulario/vista con el motivo exacto devuelto por la validación o la transacción SQLite. Nunca mostrar trazas técnicas crudas al usuario final. |
| **Confirmación de éxito** | Toast discreto en esquina inferior derecha (4 s, descartable con `×`). Al guardar un movimiento, muestra el consecutivo generado (ej. *"Entrada ENT-0014 registrada correctamente"*) con enlace directo `Exportar PDF`. |

### 4.2. Validaciones Inline

- Se ejecutan en `onBlur` / cambio de valor y al intentar enviar, alineadas 100% con los esquemas `zod` y las reglas del BA:
  - Input inválido: `border-red-500 focus:ring-red-500/20` + texto `text-xs text-red-600 mt-1` justo debajo del campo.
  - Mensajes concretos en español (ejemplos clave):
    - *"El SKU 'P-001' ya está registrado en otro producto."*
    - *"El código de barras ya pertenece a otro producto."*
    - *"Stock insuficiente en Bodega Principal: disponible 5, solicitado 6."*
    - *"El stock máximo debe ser mayor o igual al stock mínimo."*
    - *"Esta unidad de medida (UND) no admite cantidades decimales."*
    - *"La bodega de destino debe ser diferente a la bodega de origen."*
    - *"Debes ingresar un motivo u observación para registrar este ajuste."*
    - *"Debes ingresar el motivo de la anulación."*

### 4.3. Confirmaciones Explícitas de Acciones Críticas / Irreversibles

Toda acción destructiva o contablemente irreversible abre un modal centrado (`role="alertdialog"`, `Esc` cierra, foco inicial en el botón `Cancelar` o en el campo de motivo obligatorio):

1. **Anular Documento (`Historial y Anulación`)**
   - **Encabezado:** Ícono de alerta rojo + *"Anular documento [CONSECUTIVO]"*.
   - **Resumen visible:** Tipo de documento, fecha, tercero/bodega y valor total.
   - **Advertencia contable:** *"Esta acción no elimina el documento. Se marcará como ANULADO y se generará un movimiento de contra-asiento automático."*
   - **Nota adicional si es `ENTRADA` o `AJUSTE_ENTRADA`:** *"Se revertirá al costo de la entrada original validando que exista stock suficiente en la bodega destino."*
   - **Campo obligatorio:** `Motivo de anulación`* (`observacion`, textarea requerido para habilitar el botón).
   - **Botones:** `Cancelar` (secundario) | `Confirmar Anulación` (`bg-red-600 hover:bg-red-700 text-white`).

2. **Conciliar Toma Física — "Aplicar Ajustes" (`Módulo 5`)**
   - **Encabezado:** Ícono de verificación ámbar/azul + *"Conciliar Toma Física [CONSECUTIVO]"*.
   - **Resumen numérico exacto:**
     - Ítems aprobados con sobrante (`X` productos — `+ $ valor` en verde).
     - Ítems aprobados con faltante (`Y` productos — `- $ valor` en rojo).
     - Ítems sin diferencia o no aprobados (informativo).
   - **Advertencia:** *"La toma pasará a estado CONCILIADA (solo lectura) y se generarán automáticamente los documentos de ajuste de inventario (TOMA_FISICA)."*
   - **Botones:** `Revisar Conteo` (secundario) | `Aplicar Ajustes y Cerrar` (`bg-blue-600 hover:bg-blue-700 text-white`).

3. **Restaurar Copia de Seguridad (`Módulo 7`)**
   - **Encabezado:** Ícono de peligro rojo + *"Restaurar Copia de Seguridad"*.
   - **Detalle:** Nombre del archivo `.zip` seleccionado y verificación de integridad válida.
   - **Banner de advertencia rojo:** *"Al restaurar este respaldo se reemplazará por completo la base de datos local actual y los archivos de imágenes. Todos los cambios posteriores a este respaldo se perderán."*
   - **Confirmación explícita:** Checkbox obligatorio: *"Entiendo que los datos actuales serán reemplazados"* para habilitar el botón.
   - **Botones:** `Cancelar` | `Restaurar y Reiniciar Datos` (`bg-red-600 hover:bg-red-700 text-white`).

4. **Desactivar Maestro con Historial / Cancelar Toma Física**
   - Modal compacto con explicación clara: *"Este registro tiene historial y no se eliminará físicamente. Al desactivarlo dejará de aparecer en nuevos movimientos, conservando su Kardex."* Botones `Cancelar` | `Confirmar`.

### 4.4. Plantilla Limpia de Reportes y Comprobantes PDF

Aplicable a **Comprobantes de Movimiento** (Entrada, Salida, Ajuste, Traslado, Anulación), **Kardex**, **Planilla de Toma Física** y **Reportes del Módulo 6**:

```text
+-----------------------------------------------------------------------------+
| [LOGO 64x64]   NOMBRE DE LA EMPRESA                   [TÍTULO DOCUMENTO]    |
|                NIT: 900.000.000-1                     N.º: ENT-0045         |
|                Dirección · Teléfono                   Fecha: 05/12/2026     |
+-----------------------------------------------------------------------------+
| Metadatos / Filtros aplicados (Bodega, Tercero, Rango de fechas, Moneda)    |
+-----------------------------------------------------------------------------+
| Código   | Descripción         | Cant.  | Costo Unit.    | Valor Total      |
+----------+---------------------+--------+----------------+------------------+
| P-001    | Producto ejemplo    |     10 |     $ 12.500,00|     $ 125.000,00 |
| ...      | ...                 |    ... |             ...|              ... |
+-----------------------------------------------------------------------------+
|                                         TOTAL GENERAL:     $ 125.000,00     |
+-----------------------------------------------------------------------------+
| Observaciones: [Texto de observación / motivo]                              |
|                                                                             |
|  _______________________    _______________________    ___________________  |
|       Elaborado por            Revisado / Bodega       Recibido / Aprobado  |
|                                                                             |
| Generado el 05/12/2026 22:15                                 Página 1 de 1  |
+-----------------------------------------------------------------------------+
```

- **Reglas de maquetación PDF:**
  - **Orientación:** Vertical (Carta/A4) para comprobantes, Inventario Valorizado, Reabastecimiento y Planilla de Toma Física; **Horizontal (Landscape)** para Kardex (por sus 12 columnas) para evitar cortes de cifras.
  - **Tipografía y colores:** Fondo blanco puro, texto negro/gris oscuro (`#0F172A`), encabezados de tabla en `#F1F5F9` con borde `#CBD5E1` (apto para impresión en blanco y negro).
  - **Sin logotipo:** Si `empresa_logo_path` está vacío, el bloque de texto de empresa se alinea limpio a la izquierda sin espacio roto.
  - **Planilla de Toma Física:** Si `ocultar_stock_teorico = 1`, omite la columna de stock teórico y agrega una columna amplia **`Conteo Físico`** en blanco con líneas guía para anotar con bolígrafo.
  - **Exportación Excel (`.xlsx`) y CSV:** Sin celdas combinadas, primera fila de encabezados limpia, valores numéricos como números puros (sin prefijo de texto) para permitir fórmulas contables inmediatas, guardado mediante diálogo nativo de Windows (`dialog.showSaveDialog`).

---

## 5. Checklist de Verificación UX/UI (Gate 3)

- [x] Los 7 módulos son accesibles en 1 clic desde el sidebar y los 3 accesos directos del Dashboard están visibles sin scroll.
- [x] Todas las tablas (Kardex, Operaciones, Toma Física, Reportes) alinean números a la derecha con `tabular-nums` y respetan la moneda configurable (`COP ($)` por defecto).
- [x] Los formularios de Entradas, Salidas, Ajustes, Traslados y Toma Física soportan captura rápida con teclado (`F2`, `Enter`, `Ctrl+Enter`) y lector de código de barras HID.
- [x] El stock nunca es editable en la ficha del producto y `costo_promedio` queda en solo lectura cuando existen movimientos.
- [x] Toda acción crítica/irreversible (`Anular`, `Aplicar Ajustes`, `Restaurar Backup`) exige confirmación explícita con resumen de impacto.
- [x] La plantilla PDF incluye encabezado de empresa, logotipo opcional, tabla limpia, totales y espacio para firmas.
- [x] Cero invención: ninguna pantalla, campo o módulo fuera de `especificaci_n_sistema_de_inventario_desktop.md` y `MER_sistema_inventario.md`.
