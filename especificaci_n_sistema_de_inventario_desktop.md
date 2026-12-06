# Especificación Funcional y Modular: Sistema de Inventario Desktop

Este documento define la arquitectura funcional completa para desarrollar una aplicación de escritorio de control de inventarios (sin módulo de autenticación/login). El diseño sigue el principio contable de **integridad de saldos**: el stock nunca se edita manualmente en la ficha del producto; siempre es el resultado matemático de los documentos registrados.

---

## 1. Módulo de Tablero Principal (Dashboard)
* **¿Qué hace?** Es la pantalla de inicio y monitoreo. Ofrece una fotografía en tiempo real del estado físico y financiero del inventario sin necesidad de generar reportes complejos.
* **Funciones que debe tener:**
  * **Indicadores clave (KPIs):** Total de referencias activas, total de unidades físicas en bodega, valor total del inventario a precio de costo y valor potencial a precio de venta.
  * **Semáforo de alertas:** Listado inmediato de productos agotados (stock = 0) y productos en punto de reorden (stock actual $\le$ stock mínimo).
  * **Accesos directos:** Botones rápidos para registrar una entrada, registrar una salida o consultar un Kardex.
  * **Top de rotación:** Gráfico o tabla rápida con los 5 productos con mayor salida en el mes y los productos sin movimiento en los últimos 60/90 días.

---

## 2. Módulo de Catálogos y Datos Maestros
* **¿Qué hace?** Centraliza y estandariza la información base del negocio para evitar duplicados, errores de digitación o inconsistencias en los movimientos.
* **Funciones que debe tener:**
  * **Gestión de Productos (CRUD):** Crear, editar, buscar y desactivar (nunca borrar si ya tienen movimientos) artículos con:
    * Código interno (SKU) único y código de barras.
    * Nombre, descripción detallada, marca y fotografía (opcional).
    * Categoría y subcategoría.
    * Unidad de medida (Unidad, Caja, Paquete, Kg, Litro, Metro).
    * Stock mínimo (alerta) y stock máximo.
    * Costo promedio actual y precio de venta al público.
  * **Gestión de Categorías y Unidades:** Crear y administrar las listas desplegables de clasificación y medidas.
  * **Gestión de Terceros (Proveedores y Clientes):** Directorio con identificación fiscal (NIT/Cédula), nombre/razón social, teléfono, correo y dirección para asociar cada entrada o salida a un responsable.
  * **Gestión de Bodegas / Ubicaciones:** Permitir crear una o varias ubicaciones físicas (ej. *Bodega Principal*, *Estantería A*, *Local*) para saber exactamente dónde está cada unidad.

---

## 3. Módulo de Operaciones (Movimientos de Inventario)
* **¿Qué hace?** Es el núcleo transaccional del sistema. Registra todo documento que altere la cantidad o el valor de las existencias.
* **Funciones que debe tener:**
  * **Registro de Entradas (Compras / Ingresos):**
    * Seleccionar proveedor, bodega de destino, fecha y número de factura/remisión.
    * Agregar múltiples productos mediante búsqueda por nombre o lectura de código de barras.
    * Ingresar cantidad y costo unitario de compra.
    * **Regla de negocio:** Al guardar, suma la cantidad al stock y recalcula automáticamente el **Costo Promedio Ponderado** del producto.
  * **Registro de Salidas (Ventas / Despachos):**
    * Seleccionar cliente/destinatario, bodega de origen, fecha y tipo de salida (Venta, Consumo interno, Muestra).
    * **Regla de negocio:** Validar en tiempo real que la cantidad solicitada no supere el stock disponible en esa bodega (bloqueo de stock negativo). Descuenta del inventario al guardar.
  * **Ajustes de Inventario:**
    * Formulario exclusivo para corregir diferencias por *Merma, Daño, Robo, Vencimiento o Sobrante*.
    * Exige seleccionar tipo (Entrada o Salida) y escribir un motivo obligatorio.
  * **Traslados entre Bodegas:**
    * Mover mercancía de una ubicación a otra mediante un solo documento que resta en la bodega origen y suma en la bodega destino simultáneamente.
  * **Consulta y Anulación de Documentos:**
    * Historial de todos los comprobantes emitidos con filtros por fecha, tipo y tercero.
    * **Regla de negocio:** Prohibido eliminar registros. Si hubo un error, se usa la función **Anular**, la cual marca el documento como anulado y genera automáticamente el movimiento inverso para restaurar el stock.

---

## 4. Módulo de Kardex y Valorización
* **¿Qué hace?** Reconstruye la historia exacta de cada producto. Permite auditar cómo se llegó al saldo actual y cuánto vale cada unidad en cada momento del tiempo.
* **Funciones que debe tener:**
  * **Filtro de consulta:** Búsqueda por producto (SKU/Nombre), rango de fechas y bodega específica (o consolidado).
  * **Tabla cronológica detallada:** Debe mostrar línea por línea:
    1. Fecha y hora exacta del movimiento.
    2. Tipo de documento y número de comprobante (ej. `ENT-0045`, `SAL-0112`).
    3. Detalle/Tercero (Proveedor o Cliente).
    4. **Entradas:** Cantidad, costo unitario y valor total.
    5. **Salidas:** Cantidad, costo unitario (al costo promedio del momento) y valor total.
    6. **Saldos:** Cantidad resultante, costo promedio unitario resultante y valor total del saldo.
  * **Motor de Costo Promedio Ponderado:** Fórmula interna ejecutada en cada entrada:
    $$\text{Nuevo Costo Promedio} = \frac{(\text{Stock Actual} \times \text{Costo Actual}) + (\text{Cantidad Entrada} \times \text{Costo Entrada})}{\text{Stock Actual} + \text{Cantidad Entrada}}$$

---

## 5. Módulo de Toma Física (Inventario Físico)
* **¿Qué hace?** Facilita las auditorías periódicas para comparar lo que dice el software contra lo que hay físicamente en los estantes.
* **Funciones que debe tener:**
  * **Generación de planilla de conteo:** Filtrar por bodega o categoría y exportar/imprimir una lista con los productos y un espacio en blanco para anotar el conteo (con opción de ocultar el stock del sistema para evitar sesgos).
  * **Captura de conteo:** Pantalla tipo tabla rápida donde el usuario digita las cantidades reales contadas.
  * **Cálculo automático de diferencias:** El sistema cruza `Stock Físico - Stock Teórico` y muestra en verde los sobrantes y en rojo los faltantes, valorizados en dinero.
  * **Cierre y conciliación:** Un botón *"Aplicar Ajustes"* que toma todas las diferencias aprobadas y genera automáticamente los documentos de ajuste para igualar el sistema a la realidad.

---

## 6. Módulo de Reportes y Exportación
* **¿Qué hace?** Transforma los datos operativos en documentos formales para toma de decisiones, contabilidad o archivo físico.
* **Funciones que debe tener:**
  * **Inventario Valorizado Actual:** Listado completo de productos con su stock actual, costo promedio, costo total, precio de venta y utilidad proyectada.
  * **Reporte de Reabastecimiento:** Lista filtrada únicamente con los artículos cuyo stock actual está por debajo del mínimo, sugiriendo la cantidad a pedir para llegar al stock máximo.
  * **Histórico de Movimientos por Periodo:** Resumen de entradas vs. salidas agrupado por fechas, categorías o proveedores.
  * **Motor de Exportación:** Todo reporte, Kardex o comprobante de movimiento debe poder exportarse a:
    * **PDF:** Con formato limpio de documento, encabezado de la empresa y espacio para firmas.
    * **Excel (.xlsx) / CSV:** Tablas limpias sin celdas combinadas para análisis contable.

---

## 7. Módulo de Configuración y Mantenimiento
* **¿Qué hace?** Permite adaptar el comportamiento del programa al negocio y proteger la integridad de los datos locales.
* **Funciones que debe tener:**
  * **Perfil de la Empresa:** Configurar nombre del negocio, NIT/RUT, dirección, teléfono, moneda y logotipo (para los encabezados de los PDF).
  * **Parametrización de Reglas:** Activar o desactivar opciones como permitir stock negativo (por defecto desactivado), prefijos de numeración (ej. `ENT-`, `SAL-`, `AJU-`) y decimales en cantidades.
  * **Copias de Seguridad (Backup y Restauración):** Botón de respaldo manual en un clic (genera un archivo comprimido de la base de datos), respaldo automático al cerrar el programa y función para restaurar desde un archivo previo.

---

## Arquitectura de Base de Datos Recomendada (Esquema Relacional)

Para que todos estos módulos funcionen sin conflictos, la base de datos debe estructurarse en estas 6 tablas principales:

| Tabla | Campos Principales | Función en el Sistema |
| :--- | :--- | :--- |
| **`productos`** | `id`, `sku`, `codigo_barras`, `nombre`, `id_categoria`, `unidad`, `stock_min`, `stock_max`, `costo_promedio`, `precio_venta`, `activo` | Almacena la ficha maestra y el costo promedio vigente. |
| **`bodegas`** | `id`, `nombre`, `ubicacion`, `activa` | Permite separar existencias por ubicación física. |
| **`stock_bodega`** | `id_producto`, `id_bodega`, `cantidad_actual` | Guarda el saldo exacto de cada producto en cada bodega. |
| **`terceros`** | `id`, `tipo` (Proveedor/Cliente), `documento`, `nombre`, `telefono`, `email` | Centraliza proveedores y clientes. |
| **`movimientos`** | `id`, `consecutivo`, `tipo` (Entrada/Salida/Ajuste/Traslado), `fecha`, `id_tercero`, `id_bodega_origen`, `id_bodega_destino`, `observacion`, `estado` (Activo/Anulado) | Encabezado de cada documento transaccional. |
| **`movimientos_detalle`** | `id`, `id_movimiento`, `id_producto`, `cantidad`, `costo_unitario`, `precio_unitario`, `saldo_anterior`, `saldo_posterior`, `costo_promedio_momento` | Guarda el detalle ítem por ítem y congela los valores exactos para alimentar el **Kardex** sin recalcular toda la historia cada vez. |