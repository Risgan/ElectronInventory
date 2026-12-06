# 01 — Reglas de Negocio, Criterios de Aceptación y Matriz de Validaciones

**Proyecto activo:** `01-electron` (Electron + React + TypeScript + Tailwind CSS + `better-sqlite3` vía IPC + `decimal.js` + `zod` + `exceljs` + PDF + `vitest`)  
**Rol autor:** BA (Business Analyst) — Gate 1 (Supervisores: `PO` y `TL`)  
**Fuentes de verdad:** `AGENTS.md`, `especificaci_n_sistema_de_inventario_desktop.md`, `MER_sistema_inventario.md`, `STACK_TECNOLOGICO.md`  
**Moneda por defecto:** `COP` (`$`), configurable en Módulo 7.  
**Principio rector:** Integridad contable absoluta — el stock nunca se edita manualmente en la ficha del producto; todo cambio de existencias deriva de documentos transaccionales ejecutados en transacciones ACID con aritmética decimal exacta (`decimal.js`). Prohibido el borrado físico (`DELETE`) de movimientos o maestros con historial.

---

## 1. Criterios de Aceptación por Módulo (Dado / Cuando / Entonces)

### Módulo 1: Tablero Principal (Dashboard)

- **CA-M1-01 — Cálculo de KPIs en tiempo real**
  - **Dado** que existen productos activos con existencias distribuidas en una o más bodegas activas,
  - **Cuando** el usuario abre el Tablero Principal,
  - **Entonces** el sistema muestra en la moneda configurada (`COP ($)` por defecto): total de referencias activas, total de unidades físicas en bodega, valor total del inventario a costo promedio y valor potencial a precio de venta, calculados exclusivamente sobre productos activos (`activo = 1`) y bodegas activas (`activa = 1`).
- **CA-M1-02 — Semáforo de alertas de stock**
  - **Dado** que existen productos activos con `stock_global <= 0` y productos con `0 < stock_global <= stock_min`,
  - **Cuando** se carga el Tablero Principal,
  - **Entonces** el sistema separa y lista inmediatamente los productos agotados (`stock_global <= 0`) y los productos en punto de reorden (`stock_global <= stock_min`), permitiendo navegar a su ficha o Kardex.
- **CA-M1-03 — Accesos directos operativos**
  - **Dado** que el usuario está en el Tablero Principal,
  - **Cuando** presiona los accesos directos "Registrar Entrada", "Registrar Salida" o "Consultar Kardex",
  - **Entonces** navega directamente al formulario o consulta correspondiente sin pasos intermedios.
- **CA-M1-04 — Top de rotación y productos sin movimiento**
  - **Dado** que existen movimientos activos (`estado = 'ACTIVO'`) registrados en el sistema,
  - **Cuando** se consulta la sección de rotación del Dashboard,
  - **Entonces** muestra los 5 productos con mayor cantidad de salida en el mes calendario vigente (excluyendo anulados y traslados internos) y el listado de productos activos sin movimientos registrados en los últimos 60 o 90 días.

---

### Módulo 2: Catálogos y Datos Maestros

- **CA-M2-01 — Creación y edición de productos sin edición manual de stock**
  - **Dado** que el usuario crea o edita un producto en el catálogo,
  - **Cuando** guarda el formulario con `sku` único, `nombre`, `id_categoria`, `id_unidad`, `stock_min`, `stock_max` y `precio_venta` válidos,
  - **Entonces** el sistema persiste el producto sin permitir editar el stock desde la ficha; si el producto ya tiene registros en `movimientos_detalle`, el campo `costo_promedio` queda en solo lectura.
- **CA-M2-02 — Unicidad de SKU y código de barras**
  - **Dado** que existe un producto con `sku = 'P-001'` y `codigo_barras = '7701234567890'`,
  - **Cuando** se intenta registrar o actualizar otro producto con el mismo `sku` o el mismo `codigo_barras` (no nulo),
  - **Entonces** el sistema rechaza la operación con un mensaje claro en español indicando el campo duplicado.
- **CA-M2-03 — Protección contra borrado físico de productos con historia**
  - **Dado** que un producto posee al menos una línea en `movimientos_detalle` o `tomas_fisicas_detalle`,
  - **Cuando** el usuario intenta eliminarlo,
  - **Entonces** el sistema impide el `DELETE` físico y únicamente permite desactivarlo (`activo = 0`), conservando intacto su historial y Kardex.
- **CA-M2-04 — Jerarquía de categorías (2 niveles) y unidades de medida**
  - **Dado** que el usuario administra categorías y unidades de medida,
  - **Cuando** crea una categoría raíz (`id_padre = NULL`) o una subcategoría (hija de una categoría raíz), o una unidad de medida con `nombre`, `abreviatura` y `permite_decimales`,
  - **Entonces** el sistema valida unicidad (`UNIQUE(nombre, id_padre)` en categorías; `nombre` y `abreviatura` únicos en unidades) e impide crear un tercer nivel de anidamiento (`id_padre` solo puede apuntar a una categoría raíz).
- **CA-M2-05 — Gestión de terceros (Proveedores y Clientes)**
  - **Dado** que el usuario registra un tercero con `tipo` (`'PROVEEDOR'`, `'CLIENTE'` o `'AMBOS'`), `documento` único y `nombre`,
  - **Cuando** guarda el registro o intenta eliminar un tercero con movimientos asociados,
  - **Entonces** el sistema garantiza unicidad de `documento` y bloquea el borrado físico si existen movimientos vinculados, permitiendo únicamente desactivarlo (`activo = 0`).
- **CA-M2-06 — Gestión de bodegas y garantía de bodega activa**
  - **Dado** que el sistema requiere al menos una bodega física activa,
  - **Cuando** el usuario crea bodegas o intenta desactivar la única bodega activa restante (o eliminar una bodega con historial/stock distinto de cero),
  - **Entonces** el sistema permite crear múltiples bodegas con `nombre` único, impide quedar sin bodegas activas y prohíbe eliminar bodegas con movimientos o saldo.

---

### Módulo 3: Operaciones (Movimientos de Inventario)

- **CA-M3-01 — Registro de Entrada (Compras / Ingresos)**
  - **Dado** que existen al menos un proveedor activo (`tipo` en `'PROVEEDOR'`, `'AMBOS'`), una bodega destino activa y productos activos,
  - **Cuando** el usuario registra una `ENTRADA` con fecha, número de referencia (factura/remisión), uno o más ítems (búsqueda por nombre, SKU o código de barras) con `cantidad > 0` y `costo_unitario >= 0`,
  - **Entonces** en una sola transacción ACID el sistema genera el consecutivo (`prefijo_entrada` + correlativo), incrementa `stock_bodega.cantidad_actual`, recalcula `productos.costo_promedio` con la fórmula de Costo Promedio Ponderado y guarda el snapshot en `movimientos_detalle`.
- **CA-M3-02 — Registro de Salida con bloqueo de stock negativo**
  - **Dado** que `configuracion.permitir_stock_negativo = 0` y un producto tiene `cantidad_actual = 5` en la bodega origen,
  - **Cuando** el usuario intenta registrar una `SALIDA` (`subtipo` en `'VENTA'`, `'CONSUMO_INTERNO'`, `'MUESTRA'`) por `cantidad = 6`,
  - **Entonces** el sistema valida en tiempo real y en backend transaccional el stock disponible, bloquea el guardado e informa en español el stock disponible vs. solicitado.
- **CA-M3-03 — Registro de Salida válida**
  - **Dado** que existe stock suficiente en la bodega origen (o `permitir_stock_negativo = 1`),
  - **Cuando** el usuario guarda una `SALIDA`,
  - **Entonces** en una transacción ACID descuenta `stock_bodega.cantidad_actual`, registra `costo_unitario = productos.costo_promedio` vigente sin modificar el costo promedio del producto, y congela los saldos en `movimientos_detalle`.
- **CA-M3-04 — Registro de Ajustes de Inventario**
  - **Dado** que el usuario registra un ajuste (`AJUSTE_ENTRADA` o `AJUSTE_SALIDA`),
  - **Cuando** selecciona el `subtipo` (`'MERMA'`, `'DANO'`, `'ROBO'`, `'VENCIMIENTO'`, `'SOBRANTE'`) e intenta guardar sin diligenciar `observacion` (motivo),
  - **Entonces** el sistema exige `observacion` obligatoria; al diligenciarla, aplica las reglas de entrada o salida correspondientes según el tipo de ajuste.
- **CA-M3-05 — Traslado entre bodegas en documento único**
  - **Dado** que el usuario selecciona una bodega origen `A` y una bodega destino `B` distintas (`A != B`) con stock suficiente en `A` (si `permitir_stock_negativo = 0`),
  - **Cuando** guarda el documento `TRASLADO`,
  - **Entonces** en una transacción ACID crea 1 encabezado en `movimientos` y 2 líneas por producto en `movimientos_detalle` (`SALIDA` en `A` y `ENTRADA` en `B`), actualiza ambas bodegas en `stock_bodega` y mantiene invariantes el saldo global y el `costo_promedio`.
- **CA-M3-06 — Consulta y Anulación por contra-asiento (sin `DELETE`)**
  - **Dado** que existe un movimiento en estado `'ACTIVO'` (que no es de tipo `'ANULACION'`),
  - **Cuando** el usuario consulta el historial (filtrable por fecha, tipo y tercero) y ejecuta **Anular**,
  - **Entonces** el sistema nunca elimina el registro: marca el original como `estado = 'ANULADO'`, genera un nuevo movimiento `tipo = 'ANULACION'` con `id_movimiento_anulado` apuntando al original y líneas inversas, validando stock suficiente cuando se anula una entrada o traslado.

---

### Módulo 4: Kardex y Valorización

- **CA-M4-01 — Consulta cronológica con filtros**
  - **Dado** que un producto tiene movimientos registrados,
  - **Cuando** el usuario filtra el Kardex por producto (SKU/Nombre), rango de fechas y una bodega específica o vista "Consolidado",
  - **Entonces** el sistema despliega en orden cronológico ascendente (`fecha`, `id`) cada línea con: fecha y hora exacta, tipo y consecutivo del documento, detalle/tercero, columnas de Entradas (cantidad, costo unitario, valor total), Salidas (cantidad, costo unitario al costo promedio del momento, valor total) y Saldos (cantidad resultante, costo promedio unitario resultante y valor total del saldo).
- **CA-M4-02 — Consistencia del snapshot congelado**
  - **Dado** que los saldos y costos se congelaron en `movimientos_detalle` al momento de cada transacción,
  - **Cuando** se consulta el Kardex histórico de cualquier rango de fechas,
  - **Entonces** cada fila refleja exactamente `saldo_posterior_bodega` (vista por bodega) o `saldo_posterior_global` (vista consolidada) y `costo_promedio_momento` sin recalcular retrospectivamente la historia.
- **CA-M4-03 — Representación de traslados en Kardex por bodega vs. consolidado**
  - **Dado** que existe un `TRASLADO` de 10 unidades de Bodega A a Bodega B,
  - **Cuando** se consulta el Kardex de Bodega A, se ve una salida de 10; al consultar Bodega B, se ve una entrada de 10; y al consultar el Kardex Consolidado, se muestra el traslado como movimiento interno sin alterar el saldo global ni el costo promedio.

---

### Módulo 5: Toma Física (Inventario Físico)

- **CA-M5-01 — Generación de planilla de conteo**
  - **Dado** que el usuario inicia una toma física seleccionando `id_bodega` (obligatorio) y opcionalmente `id_categoria`,
  - **Cuando** activa o desactiva `ocultar_stock_teorico` y crea/exporta/imprime la planilla,
  - **Entonces** el sistema crea la toma en estado `'EN_PROGRESO'` con consecutivo propio, congela `stock_teorico` y `costo_unitario_momento` por producto activo, y oculta la columna de stock teórico en la planilla/vista si `ocultar_stock_teorico = 1`.
- **CA-M5-02 — Captura de conteo y cálculo automático de diferencias**
  - **Dado** que una toma física está en estado `'EN_PROGRESO'`,
  - **Cuando** el usuario digita `stock_fisico` (>= 0) para cada producto,
  - **Entonces** el sistema calcula automáticamente `diferencia = stock_fisico - stock_teorico` y `valor_diferencia = diferencia * costo_unitario_momento`, destacando en verde los sobrantes (`diferencia > 0`) y en rojo los faltantes (`diferencia < 0`).
- **CA-M5-03 — Cierre y conciliación automática ("Aplicar Ajustes")**
  - **Dado** que existen ítems con `aprobado = 1` y `diferencia != 0` en una toma `'EN_PROGRESO'`,
  - **Cuando** el usuario ejecuta "Aplicar Ajustes",
  - **Entonces** en una transacción ACID el sistema genera hasta 2 documentos de ajuste con `subtipo = 'TOMA_FISICA'` (`AJUSTE_ENTRADA` para sobrantes y `AJUSTE_SALIDA` para faltantes), enlaza sus IDs en `id_movimiento_ajuste_entrada` y `id_movimiento_ajuste_salida`, registra `fecha_cierre` y cambia la toma a `'CONCILIADA'` (inmutable).

---

### Módulo 6: Reportes y Exportación

- **CA-M6-01 — Reporte de Inventario Valorizado Actual**
  - **Dado** que existen productos activos en el sistema,
  - **Cuando** el usuario genera el Inventario Valorizado Actual (opcionalmente filtrado por bodega o categoría),
  - **Entonces** obtiene para cada producto: stock actual, costo promedio, costo total (`stock * costo_promedio`), precio de venta y utilidad proyectada (`(precio_venta - costo_promedio) * stock`), más los totales consolidados.
- **CA-M6-02 — Reporte de Reabastecimiento**
  - **Dado** que existen productos activos cuyo stock actual está por debajo del `stock_min`,
  - **Cuando** el usuario genera el Reporte de Reabastecimiento,
  - **Entonces** lista exclusivamente esos productos con su stock actual, `stock_min`, `stock_max` y la cantidad sugerida a pedir (`max(0, stock_max - stock_actual)`).
- **CA-M6-03 — Histórico de Movimientos por Periodo**
  - **Dado** que existen movimientos registrados en un rango de fechas,
  - **Cuando** el usuario genera el Histórico de Movimientos agrupado por fechas, categorías o proveedores,
  - **Entonces** muestra el resumen comparativo de entradas vs. salidas (cantidades y valores) excluyendo documentos en estado `'ANULADO'`.
- **CA-M6-04 — Motor de Exportación (PDF, Excel `.xlsx` y CSV)**
  - **Dado** que el usuario visualiza cualquier reporte, Kardex o comprobante de movimiento,
  - **Cuando** elige exportar a PDF, Excel (`.xlsx`) o CSV,
  - **Entonces** el PDF incluye encabezado con perfil y logotipo de la empresa y espacio para firmas; y el Excel/CSV genera tablas limpias sin celdas combinadas aptas para análisis contable.

---

### Módulo 7: Configuración y Mantenimiento

- **CA-M7-01 — Perfil de la empresa y moneda**
  - **Dado** que el usuario abre Configuración (registro único `configuracion.id = 1`),
  - **Cuando** actualiza nombre, NIT/RUT, dirección, teléfono, logotipo, `moneda_codigo` (default `'COP'`) y `moneda_simbolo` (default `'$'`),
  - **Entonces** los cambios se reflejan de inmediato en el formato monetario de la aplicación y en los encabezados de los PDF exportados.
- **CA-M7-02 — Parametrización de reglas operativas**
  - **Dado** que el usuario modifica parámetros en Configuración,
  - **Cuando** cambia `permitir_stock_negativo` (default `0`), prefijos (`ENT-`, `SAL-`, `AJU-`, `TRA-`, `TF-`), `decimales_cantidad` o `decimales_moneda`,
  - **Entonces** las nuevas reglas rigen para todas las operaciones futuras sin alterar los consecutivos ni los snapshots históricos ya registrados.
- **CA-M7-03 — Copias de seguridad (Backup manual, automático y restauración)**
  - **Dado** que la aplicación opera sobre SQLite local,
  - **Cuando** el usuario ejecuta "Respaldo manual", cierra la aplicación con `backup_automatico_al_cerrar = 1`, o ejecuta "Restaurar respaldo" seleccionando un archivo `.zip` válido,
  - **Entonces** el backup genera un `.zip` íntegro con la base SQLite y los archivos de imágenes/logo en `ruta_backups`; y la restauración valida el paquete, exige confirmación explícita del usuario antes de reemplazar la base activa y recarga el estado consistente.

---

## 2. Reglas Matemáticas y Contables Exactas

Toda operación aritmética de cantidades, costos, precios y saldos debe ejecutarse con **aritmética decimal exacta** (`decimal.js`, redondeo `ROUND_HALF_UP`). Se prohíbe el uso de operaciones aritméticas nativas de punto flotante (`number` IEEE 754) para cálculos contables.

### 2.1. Costo Promedio Ponderado (CPP)

El CPP es **global por producto** (almacenado en `productos.costo_promedio`) y se recalcula **únicamente** en `ENTRADA`, `AJUSTE_ENTRADA` con costo explícito, y `ANULACION` de entradas o salidas.

Sea:
- $S_G$: stock global actual del producto antes del movimiento ($\sum \text{stock\_bodega.cantidad\_actual}$).
- $C_{act}$: `productos.costo_promedio` vigente antes del movimiento.
- $Q_{ent} > 0$: cantidad que ingresa.
- $C_{ent} \ge 0$: costo unitario de la entrada.

1. **Caso normal ($S_G > 0$):**
   $$C_{nuevo} = \frac{(S_G \times C_{act}) + (Q_{ent} \times C_{ent})}{S_G + Q_{ent}}$$
2. **Caso stock inicial cero ($S_G = 0$):**
   $$C_{nuevo} = C_{ent}$$
3. **Caso stock previo negativo ($S_G < 0$, solo posible si `permitir_stock_negativo = 1`):**
   - Si $S_G + Q_{ent} > 0$: el saldo negativo se cubre y las unidades positivas remanentes heredan el costo de la entrada $\Rightarrow C_{nuevo} = C_{ent}$.
   - Si $S_G + Q_{ent} \le 0$: no existe saldo positivo para ponderar $\Rightarrow C_{nuevo} = C_{ent}$ (si $C_{ent} > 0$; de lo contrario conserva $C_{act}$).
4. **Salidas y Ajustes de Salida (`SALIDA`, `AJUSTE_SALIDA`):**
   - No modifican `productos.costo_promedio`: $C_{nuevo} = C_{act}$.
   - Costo de la línea: `costo_unitario` $= C_{act}$; `valor_total` $= Q_{sal} \times C_{act}$.
5. **Ajustes de Entrada (`AJUSTE_ENTRADA`):**
   - Si no se especifica costo distinto (ej. `TOMA_FISICA` o `SOBRANTE`), utiliza $C_{ent} = C_{act}$ (lo cual mantiene $C_{nuevo} = C_{act}$ cuando $S_G \ge 0$). Si el usuario ingresa un costo unitario distinto, se aplica la fórmula de CPP.

### 2.2. Kardex por Bodega vs. Kardex Consolidado en Traslados

Para un `TRASLADO` de cantidad $Q > 0$ desde Bodega $A$ hacia Bodega $B$ ($A \neq B$), con saldos previos $S_A$, $S_B$, $S_G$ y costo vigente $C_{act}$:

- Se inserta **1 encabezado** en `movimientos` (`tipo = 'TRASLADO'`, `id_bodega_origen = A`, `id_bodega_destino = B`).
- Se insertan **2 líneas** en `movimientos_detalle` dentro de la misma transacción ACID:

| Línea | `id_bodega` | `direccion` | `costo_unitario` | `saldo_anterior_bodega` | `saldo_posterior_bodega` | `saldo_anterior_global` | `saldo_posterior_global` | `costo_promedio_momento` |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Origen | $A$ | `'SALIDA'` | $C_{act}$ | $S_A$ | $S_A - Q$ | $S_G$ | $S_G$ | $C_{act}$ |
| Destino | $B$ | `'ENTRADA'` | $C_{act}$ | $S_B$ | $S_B + Q$ | $S_G$ | $S_G$ | $C_{act}$ |

- **Vista Kardex por Bodega ($A$ o $B$):** filtra `movimientos_detalle.id_bodega = X` y muestra `saldo_posterior_bodega`. Bodega $A$ registra salida $-Q$ y Bodega $B$ registra entrada $+Q$.
- **Vista Kardex Consolidado:** presenta el traslado como **una sola fila informativa** (movimiento interno `Bodega A → Bodega B`, sin sumar ni restar al saldo global), mostrando `saldo_posterior_global` $= S_G$ y `costo_promedio_momento` $= C_{act}$.

### 2.3. Bloqueo y Permiso de Stock Negativo

- **Por defecto (`configuracion.permitir_stock_negativo = 0`):**
  - En toda `SALIDA`, `AJUSTE_SALIDA` y `TRASLADO` (en bodega origen $A$), debe cumplirse:
    $$S_{bodega} - Q \ge 0$$
  - Si un documento contiene múltiples líneas del mismo producto en la misma bodega, la validación evalúa la **suma acumulada** de cantidades de ese producto en la bodega.
  - Si falla, se aborta toda la transacción ACID (rollback completo).
- **Cuando se habilita (`configuracion.permitir_stock_negativo = 1`):**
  - Se permite que `stock_bodega.cantidad_actual` resulte $< 0$ en `SALIDA`, `AJUSTE_SALIDA` y `TRASLADO`.
  - **Excepción innegociable:** La anulación de una entrada (`ENTRADA` / `AJUSTE_ENTRADA`) y la anulación de un traslado **siempre** validan stock suficiente en la bodega destino antes de revertir.

### 2.4. Anulaciones (Contra-asiento Obligatorio)

Reglas comunes:
- Nunca se ejecuta `DELETE`. Solo se pueden anular movimientos con `estado = 'ACTIVO'` y `tipo != 'ANULACION'`.
- Un movimiento no puede ser anulado más de una vez (`id_movimiento_anulado` único).
- Dentro de una transacción ACID: se actualiza `movimientos.estado = 'ANULADO'` en el documento original y se inserta un nuevo documento con `tipo = 'ANULACION'`, `estado = 'ACTIVO'` e `id_movimiento_anulado = original.id`.

Reglas por tipo de documento original:

1. **Anulación de `ENTRADA` o `AJUSTE_ENTRADA` (reversión al costo original):**
   - **Validación obligatoria de stock:** En la bodega destino $B$, debe cumplirse $S_B \ge Q_{orig}$ para cada línea del documento original. Si falla para cualquier ítem, se bloquea toda la anulación.
   - **Línea de contra-asiento:** `direccion = 'SALIDA'`, `id_bodega = B`, `cantidad = Q_orig`, `costo_unitario = C_orig` (costo unitario registrado en la entrada original), `valor_total = Q_orig * C_orig`.
   - **Recálculo de CPP:**
     - Sea $S_{G,nuevo} = S_G - Q_{orig}$.
     - Si $S_{G,nuevo} > 0$:
       $$V_{nuevo} = (S_G \times C_{act}) - (Q_{orig} \times C_{orig})$$
       $$C_{nuevo} = \max\!\left(0,\; \frac{V_{nuevo}}{S_{G,nuevo}}\right)$$
     - Si $S_{G,nuevo} = 0$: $C_{nuevo} = 0$.
   - Actualiza `stock_bodega` ($S_B - Q_{orig}$) y `productos.costo_promedio` ($C_{nuevo}$).

2. **Anulación de `SALIDA` o `AJUSTE_SALIDA`:**
   - No requiere validación de stock disponible (reingresa mercancía a la bodega origen $A$).
   - **Línea de contra-asiento:** `direccion = 'ENTRADA'`, `id_bodega = A`, `cantidad = Q_orig`, `costo_unitario = C_orig` (costo registrado en la salida original), `valor_total = Q_orig * C_orig`.
   - **Recálculo de CPP:** Aplica la fórmula estándar de entrada (sección 2.1) con $(Q_{orig}, C_{orig})$ para restaurar el valor del inventario.

3. **Anulación de `TRASLADO` (de $A$ a $B$):**
   - **Validación obligatoria de stock:** En la bodega destino original $B$, debe cumplirse $S_B \ge Q_{orig}$ para cada producto.
   - **Líneas de contra-asiento:** Genera 2 líneas por producto: `SALIDA` en $B$ y `ENTRADA` en $A$, con `costo_unitario = C_orig`, devolviendo las existencias a $A$ sin alterar el saldo global ni el `costo_promedio`.

### 2.5. Toma Física y Conciliación

1. **Congelación al crear la toma (`estado = 'EN_PROGRESO'`):**
   - Para cada producto activo en el alcance (`id_bodega` y opcionalmente `id_categoria`):
     - `stock_teorico` = `stock_bodega.cantidad_actual` en ese instante (0 si no existe registro en `stock_bodega`).
     - `costo_unitario_momento` = `productos.costo_promedio` en ese instante.
2. **Cálculo por ítem al capturar `stock_fisico` ($\ge 0$):**
   $$\text{diferencia} = \text{stock\_fisico} - \text{stock\_teorico}$$
   $$\text{valor\_diferencia} = \text{diferencia} \times \text{costo\_unitario\_momento}$$
   - `diferencia > 0`: Sobrante (verde).
   - `diferencia < 0`: Faltante (rojo).
   - `diferencia = 0`: Cuadrado (neutro).
3. **Conciliación ("Aplicar Ajustes", transacción ACID):**
   - Solo permitida si `estado = 'EN_PROGRESO'`.
   - Evalúa los ítems con `aprobado = 1` y `stock_fisico IS NOT NULL`:
     - **Sobrantes (`diferencia > 0`):** genera 1 movimiento `tipo = 'AJUSTE_ENTRADA'`, `subtipo = 'TOMA_FISICA'`, `id_bodega_destino = toma.id_bodega`, `cantidad = diferencia`, `costo_unitario = costo_unitario_momento`. Guarda su ID en `tomas_fisicas.id_movimiento_ajuste_entrada`.
     - **Faltantes (`diferencia < 0`):** genera 1 movimiento `tipo = 'AJUSTE_SALIDA'`, `subtipo = 'TOMA_FISICA'`, `id_bodega_origen = toma.id_bodega`, `cantidad = |diferencia|`, `costo_unitario = productos.costo_promedio` vigente (validando stock disponible si `permitir_stock_negativo = 0`). Guarda su ID en `tomas_fisicas.id_movimiento_ajuste_salida`.
     - Si todos los ítems aprobados tienen `diferencia = 0`, concilia sin generar movimientos (ambos FK en `NULL`).
   - Cambia `tomas_fisicas.estado = 'CONCILIADA'` y registra `fecha_cierre`.
4. **Cancelación:** Cambia `estado` de `'EN_PROGRESO'` a `'CANCELADA'` sin generar movimientos.

### 2.6. Reglas de Desactivación vs. Borrado Físico

| Entidad | ¿Permite `DELETE` físico? | Regla exacta |
| :--- | :--- | :--- |
| `productos` | Solo si NO tiene filas en `movimientos_detalle` ni `tomas_fisicas_detalle` (y stock = 0). | Si tiene historial: prohibido `DELETE`, solo `activo = 0`. Productos inactivos no pueden seleccionarse en nuevos movimientos, pero conservan su Kardex. |
| `terceros` | Solo si NO tiene filas en `movimientos`. | Si tiene movimientos asociados: prohibido `DELETE`, solo `activo = 0`. |
| `bodegas` | Solo si NO tiene filas en `movimientos`, `movimientos_detalle`, `tomas_fisicas` ni `stock_bodega.cantidad_actual != 0`. | Si tiene historial o stock: solo `activa = 0`. Nunca puede desactivarse la única bodega activa del sistema. |
| `categorias` | Solo si NO tiene productos ni subcategorías asociadas ni `tomas_fisicas`. | Si está en uso: solo `activa = 0`. |
| `unidades_medida` | Solo si NO tiene productos asociados. | Si está en uso: solo `activa = 0`. |
| `movimientos` / `movimientos_detalle` | **Nunca.** | Inmutables; corrección exclusiva mediante `ANULACION`. |
| `tomas_fisicas` / `tomas_fisicas_detalle` | **Nunca** si está `'CONCILIADA'`. | Solo transición `'EN_PROGRESO'` → `'CANCELADA'` o `'CONCILIADA'`. |

---

## 3. Matriz de Validaciones de Campos y Estados (Alineada 100% con `MER_sistema_inventario.md`)

### 3.1. Catálogos y Maestros

| Tabla | Campo | Tipo | Oblig. | Unicidad / FK | Regla de Validación |
| :--- | :--- | :--- | :---: | :--- | :--- |
| **`categorias`** | `nombre` | string | Sí | `UNIQUE(nombre, id_padre)` | No vacío (trim). Validar unicidad también cuando `id_padre IS NULL`. |
| | `id_padre` | int | No | FK `categorias(id)` | `NULL` = categoría raíz. Si no es `NULL`, el padre debe tener `id_padre IS NULL` (máx. 2 niveles) y `id_padre != id`. |
| | `activa` | bool | Sí | — | Default `1`. |
| **`unidades_medida`** | `nombre` | string | Sí | `UNIQUE` | No vacío. Precargados: Unidad, Caja, Paquete, Kilogramo, Litro, Metro. |
| | `abreviatura` | string | Sí | `UNIQUE` | No vacío (ej. `UND`, `CAJ`, `PAQ`, `KG`, `LT`, `MT`). |
| | `permite_decimales` | bool | Sí | — | `0` = solo enteros en cantidades; `1` = admite hasta `configuracion.decimales_cantidad`. |
| | `activa` | bool | Sí | — | Default `1`. |
| **`productos`** | `sku` | string | Sí | `UNIQUE` | No vacío (trim), único en todo el catálogo. |
| | `codigo_barras` | string | No | `UNIQUE` (si no es NULL) | Opcional; si se ingresa (no vacío), debe ser único. |
| | `nombre` | string | Sí | — | No vacío (trim). |
| | `descripcion`, `marca`, `imagen_path` | string | No | — | Opcionales. `imagen_path` apunta a ruta local gestionada por la app. |
| | `id_categoria` | int | Sí | FK `categorias(id)` | Debe existir y estar activa al crear/reasignar. |
| | `id_unidad` | int | Sí | FK `unidades_medida(id)` | Debe existir y estar activa al crear/reasignar. |
| | `stock_min` | decimal | Sí | — | `>= 0`. Default `0`. |
| | `stock_max` | decimal | Sí | — | `>= 0`. Si `stock_max > 0`, debe cumplir `stock_max >= stock_min`. |
| | `costo_promedio` | decimal | Sí | — | `>= 0`. Default `0`. Solo editable por el motor contable una vez existan movimientos. |
| | `precio_venta` | decimal | Sí | — | `>= 0`. Default `0`. |
| | `activo` | bool | Sí | — | Default `1`. |
| **`bodegas`** | `nombre` | string | Sí | `UNIQUE` | No vacío (trim). |
| | `ubicacion`, `descripcion` | string | No | — | Opcionales. |
| | `es_principal` | bool | Sí | — | Default `1` en la primera bodega. Solo una bodega principal activa recomendada. |
| | `activa` | bool | Sí | — | Default `1`. Debe existir al menos 1 bodega con `activa = 1`. |
| **`stock_bodega`** | `id_producto`, `id_bodega` | int | Sí | `UNIQUE(id_producto, id_bodega)` | FKs a `productos` y `bodegas`. Solo modificable por transacciones de `movimientos`. |
| | `cantidad_actual` | decimal | Sí | — | `>= 0` si `permitir_stock_negativo = 0`; sin cota inferior si `permitir_stock_negativo = 1`. |
| **`terceros`** | `tipo` | string | Sí | — | Valores permitidos: `'PROVEEDOR'`, `'CLIENTE'`, `'AMBOS'`. |
| | `documento` | string | Sí | `UNIQUE` | NIT/Cédula no vacío, único. |
| | `nombre` | string | Sí | — | Nombre o razón social no vacío. |
| | `telefono`, `direccion` | string | No | — | Opcionales. |
| | `email` | string | No | — | Opcional; formato de correo válido si se ingresa. |
| | `activo` | bool | Sí | — | Default `1`. |

### 3.2. Núcleo Transaccional, Toma Física y Configuración

| Tabla | Campo | Tipo | Oblig. | Unicidad / FK | Regla de Validación |
| :--- | :--- | :--- | :---: | :--- | :--- |
| **`movimientos`** | `consecutivo` | string | Sí | `UNIQUE` | Generado atómicamente desde `consecutivos` + prefijo de `configuracion`. |
| | `tipo` | string | Sí | — | Valores: `'ENTRADA'`, `'SALIDA'`, `'AJUSTE_ENTRADA'`, `'AJUSTE_SALIDA'`, `'TRASLADO'`, `'ANULACION'`. |
| | `subtipo` | string | Cond. | — | Obligatorio en `SALIDA`: `'VENTA'`, `'CONSUMO_INTERNO'`, `'MUESTRA'`. Obligatorio en `AJUSTE_ENTRADA`/`AJUSTE_SALIDA`: `'MERMA'`, `'DANO'`, `'ROBO'`, `'VENCIMIENTO'`, `'SOBRANTE'`, `'TOMA_FISICA'`. `NULL` en `ENTRADA`, `TRASLADO`, `ANULACION`. |
| | `fecha` | datetime | Sí | — | Fecha y hora ISO-8601 válida. |
| | `numero_referencia` | string | No | — | Factura/remisión externa (opcional). |
| | `id_tercero` | int | Cond. | FK `terceros(id)` | En `ENTRADA`: obligatorio (`PROVEEDOR` o `AMBOS`). En `SALIDA`: obligatorio en `VENTA` (`CLIENTE` o `AMBOS`), opcional en `CONSUMO_INTERNO`/`MUESTRA`. `NULL` en ajustes y traslados. |
| | `id_bodega_origen` | int | Cond. | FK `bodegas(id)` | Obligatorio en `SALIDA`, `AJUSTE_SALIDA`, `TRASLADO`. `NULL` en `ENTRADA`, `AJUSTE_ENTRADA`. |
| | `id_bodega_destino` | int | Cond. | FK `bodegas(id)` | Obligatorio en `ENTRADA`, `AJUSTE_ENTRADA`, `TRASLADO`. En `TRASLADO`: `id_bodega_destino != id_bodega_origen`. |
| | `observacion` | string | Cond. | — | **Obligatorio** (no vacío) en `AJUSTE_ENTRADA`, `AJUSTE_SALIDA` y `ANULACION`. Opcional en el resto. |
| | `estado` | string | Sí | — | Valores: `'ACTIVO'`, `'ANULADO'`. Transición válida única: `'ACTIVO'` → `'ANULADO'`. |
| | `id_movimiento_anulado` | int | Cond. | FK `movimientos(id)` (`UNIQUE` si no NULL) | Obligatorio solo cuando `tipo = 'ANULACION'`. Debe apuntar a un movimiento `tipo != 'ANULACION'`. |
| **`movimientos_detalle`** | `id_movimiento`, `id_producto`, `id_bodega` | int | Sí | FKs | Deben existir. Al menos 1 línea por movimiento (2 líneas por ítem en `TRASLADO`). |
| | `direccion` | string | Sí | — | Valores: `'ENTRADA'`, `'SALIDA'`. |
| | `cantidad` | decimal | Sí | — | Estrictamente `> 0`. Si `unidades_medida.permite_decimales = 0`, debe ser entero; si `= 1`, máx. `decimales_cantidad`. |
| | `costo_unitario` | decimal | Sí | — | `>= 0`. En `ENTRADA` ingresado por usuario; en `SALIDA`/`TRASLADO`/`AJUSTE_SALIDA` = `costo_promedio` vigente. |
| | `precio_unitario` | decimal | No | — | `>= 0` si se informa (aplicable a salidas/ventas). |
| | `valor_total` | decimal | Sí | — | `cantidad * costo_unitario` (exacto con `decimal.js`). |
| | `saldo_anterior_bodega`, `saldo_posterior_bodega`, `saldo_anterior_global`, `saldo_posterior_global`, `costo_promedio_momento` | decimal | Sí | — | Calculados y congelados por el motor contable dentro de la transacción ACID; nunca ingresados por el cliente. |
| **`tomas_fisicas`** | `consecutivo` | string | Sí | `UNIQUE` | Generado con `prefijo_toma_fisica` + `consecutivos`. |
| | `id_bodega` | int | Sí | FK `bodegas(id)` | Bodega activa a auditar. |
| | `id_categoria` | int | No | FK `categorias(id)` | Opcional; si es `NULL` incluye todas las categorías. |
| | `fecha_inicio` | datetime | Sí | — | Fecha de creación. |
| | `fecha_cierre` | datetime | Cond. | — | `NULL` en `'EN_PROGRESO'`; obligatorio al pasar a `'CONCILIADA'` o `'CANCELADA'`. |
| | `estado` | string | Sí | — | Valores: `'EN_PROGRESO'`, `'CONCILIADA'`, `'CANCELADA'`. Transiciones válidas: `'EN_PROGRESO'` → `'CONCILIADA'` o `'CANCELADA'`. |
| | `ocultar_stock_teorico` | bool | Sí | — | Default `0`. |
| | `id_movimiento_ajuste_entrada`, `id_movimiento_ajuste_salida` | int | No | FK `movimientos(id)` | Poblados únicamente al conciliar cuando existen sobrantes/faltantes aprobados. |
| **`tomas_fisicas_detalle`** | `id_toma_fisica`, `id_producto` | int | Sí | `UNIQUE(id_toma_fisica, id_producto)` | FKs válidas. |
| | `stock_teorico` | decimal | Sí | — | Congelado al crear la toma. |
| | `stock_fisico` | decimal | No | — | `NULL` mientras no se captura; al capturar debe ser `>= 0` y respetar `permite_decimales`. |
| | `diferencia` | decimal | No | — | `stock_fisico - stock_teorico`. |
| | `costo_unitario_momento` | decimal | Sí | — | `productos.costo_promedio` congelado al momento de la toma (`>= 0`). |
| | `valor_diferencia` | decimal | No | — | `diferencia * costo_unitario_momento`. |
| | `aprobado` | bool | Sí | — | Default `0` (o `1` al confirmar revisión); solo ítems con `aprobado = 1` y `diferencia != 0` generan ajuste. |
| **`configuracion`** | `id` | int | Sí | PK (`id = 1`) | Registro único obligatorio (`CHECK (id = 1)`). |
| | `empresa_nombre` | string | Sí | — | No vacío. |
| | `empresa_nit`, `empresa_direccion`, `empresa_telefono`, `empresa_logo_path`, `ruta_backups` | string | No | — | Opcionales (`ruta_backups` usa carpeta local por defecto si está vacía). |
| | `moneda_codigo`, `moneda_simbolo` | string | Sí | — | No vacíos. Defaults: `'COP'` y `'$'`. |
| | `decimales_cantidad`, `decimales_moneda` | int | Sí | — | Enteros entre `0` y `4`. Defaults: `2` y `2`. |
| | `permitir_stock_negativo` | bool | Sí | — | Default `0` (bloqueado). |
| | `prefijo_entrada`, `prefijo_salida`, `prefijo_ajuste`, `prefijo_traslado`, `prefijo_toma_fisica` | string | Sí | — | No vacíos. Defaults: `'ENT-'`, `'SAL-'`, `'AJU-'`, `'TRA-'`, `'TF-'`. |
| | `backup_automatico_al_cerrar` | bool | Sí | — | Default `1`. |
| **`consecutivos`** | `tipo` | string | Sí | PK | Claves operativas: `'ENTRADA'`, `'SALIDA'`, `'AJUSTE'`, `'TRASLADO'`, `'ANULACION'`, `'TOMA_FISICA'`. |
| | `ultimo_numero` | int | Sí | — | Entero `>= 0`, incrementado `+1` exclusivamente dentro de la transacción ACID del documento. |
