# Modelo Entidad-Relación (MER): Sistema de Inventario

Este documento define el modelo relacional definitivo (11 tablas) para el Sistema de Inventario Desktop y Web sobre **SQLite**, garantizando el principio contable de **integridad de saldos**: el stock nunca se edita manualmente, sino que siempre es el resultado atómico de los movimientos registrados.

---

## 1. Diagrama Entidad-Relación

```mermaid
erDiagram
    categorias ||--o{ categorias : "subcategoria de"
    categorias ||--o{ productos : "clasifica"
    unidades_medida ||--o{ productos : "mide"
    productos ||--o{ stock_bodega : "tiene saldo en"
    bodegas ||--o{ stock_bodega : "almacena"
    terceros ||--o{ movimientos : "participa en"
    bodegas ||--o{ movimientos : "origen"
    bodegas ||--o{ movimientos : "destino"
    movimientos ||--o| movimientos : "anula a"
    movimientos ||--|{ movimientos_detalle : "contiene"
    productos ||--o{ movimientos_detalle : "se mueve en"
    bodegas ||--o{ movimientos_detalle : "afecta kardex de"
    bodegas ||--o{ tomas_fisicas : "se audita en"
    categorias ||--o{ tomas_fisicas : "filtra"
    movimientos ||--o| tomas_fisicas : "concilia con"
    tomas_fisicas ||--|{ tomas_fisicas_detalle : "registra"
    productos ||--o{ tomas_fisicas_detalle : "contado en"

    categorias {
        int id PK
        string nombre UK
        int id_padre FK
        bool activa
        datetime creado_en
    }

    unidades_medida {
        int id PK
        string nombre UK
        string abreviatura UK
        bool permite_decimales
        bool activa
    }

    productos {
        int id PK
        string sku UK
        string codigo_barras UK
        string nombre
        string descripcion
        string marca
        string imagen_path
        int id_categoria FK
        int id_unidad FK
        decimal stock_min
        decimal stock_max
        decimal costo_promedio
        decimal precio_venta
        bool activo
        datetime creado_en
        datetime actualizado_en
    }

    bodegas {
        int id PK
        string nombre UK
        string ubicacion
        string descripcion
        bool es_principal
        bool activa
        datetime creado_en
    }

    stock_bodega {
        int id PK
        int id_producto FK
        int id_bodega FK
        decimal cantidad_actual
        datetime actualizado_en
    }

    terceros {
        int id PK
        string tipo
        string documento UK
        string nombre
        string telefono
        string email
        string direccion
        bool activo
        datetime creado_en
    }

    movimientos {
        int id PK
        string consecutivo UK
        string tipo
        string subtipo
        datetime fecha
        string numero_referencia
        int id_tercero FK
        int id_bodega_origen FK
        int id_bodega_destino FK
        string observacion
        string estado
        int id_movimiento_anulado FK
        datetime creado_en
    }

    movimientos_detalle {
        int id PK
        int id_movimiento FK
        int id_producto FK
        int id_bodega FK
        string direccion
        decimal cantidad
        decimal costo_unitario
        decimal precio_unitario
        decimal valor_total
        decimal saldo_anterior_bodega
        decimal saldo_posterior_bodega
        decimal saldo_anterior_global
        decimal saldo_posterior_global
        decimal costo_promedio_momento
    }

    tomas_fisicas {
        int id PK
        string consecutivo UK
        int id_bodega FK
        int id_categoria FK
        datetime fecha_inicio
        datetime fecha_cierre
        string estado
        bool ocultar_stock_teorico
        string observacion
        int id_movimiento_ajuste_entrada FK
        int id_movimiento_ajuste_salida FK
    }

    tomas_fisicas_detalle {
        int id PK
        int id_toma_fisica FK
        int id_producto FK
        decimal stock_teorico
        decimal stock_fisico
        decimal diferencia
        decimal costo_unitario_momento
        decimal valor_diferencia
        bool aprobado
    }

    configuracion {
        int id PK
        string empresa_nombre
        string empresa_nit
        string empresa_direccion
        string empresa_telefono
        string empresa_logo_path
        string moneda_codigo
        string moneda_simbolo
        int decimales_cantidad
        int decimales_moneda
        bool permitir_stock_negativo
        string prefijo_entrada
        string prefijo_salida
        string prefijo_ajuste
        string prefijo_traslado
        string prefijo_toma_fisica
        bool backup_automatico_al_cerrar
        string ruta_backups
    }

    consecutivos {
        string tipo PK
        int ultimo_numero
    }
```

> Nota: Son **11 tablas operativas + 1 tabla auxiliar `consecutivos`** (12 en total) para garantizar numeración correlativa sin saltos ni colisiones.

---

## 2. Diccionario de Tablas y Reglas de Integridad

### A. Maestros y Catálogos (Módulo 2)

1. **`categorias`**
   - Soporta jerarquía de 2 niveles (**Categoría → Subcategoría**) mediante `id_padre` (NULL = categoría raíz).
   - Restricción: `UNIQUE(nombre, id_padre)`.
2. **`unidades_medida`**
   - Ejemplos precargados: Unidad (`UND`), Caja (`CAJ`), Paquete (`PAQ`), Kilogramo (`KG`), Litro (`LT`), Metro (`MT`).
   - `permite_decimales` indica si esa unidad admite fracciones (ej. `KG` sí, `UND` no).
3. **`productos`**
   - `sku` obligatorio y único; `codigo_barras` opcional y único (si no es NULL).
   - `costo_promedio` se mantiene actualizado por el motor contable (nunca editable desde el CRUD una vez el producto tiene movimientos).
   - **Regla de borrado:** Si tiene registros en `movimientos_detalle`, no se puede eliminar (`DELETE`), solo desactivar (`activo = 0`).
4. **`bodegas`**
   - Permite manejar una o varias ubicaciones físicas. Debe existir al menos una bodega activa (`es_principal = 1` por defecto).
5. **`stock_bodega`**
   - Clave única compuesta: `UNIQUE(id_producto, id_bodega)`.
   - Almacena el saldo vigente por producto y ubicación. Si `permitir_stock_negativo = 0`, se valida `cantidad_actual >= 0` antes de confirmar cualquier salida o traslado.
6. **`terceros`**
   - `tipo`: `'PROVEEDOR'`, `'CLIENTE'` o `'AMBOS'`.
   - `documento` (NIT/Cédula) único.

### B. Núcleo Transaccional y Kardex (Módulos 3 y 4)

7. **`movimientos`** (Encabezado de documento)
   - `consecutivo`: generado automáticamente desde `consecutivos` + prefijo configurado (ej. `ENT-0001`, `SAL-0042`, `AJU-0005`, `TRA-0003`).
   - `tipo`: `'ENTRADA'`, `'SALIDA'`, `'AJUSTE_ENTRADA'`, `'AJUSTE_SALIDA'`, `'TRASLADO'`, `'ANULACION'`.
   - `subtipo`:
     - En salidas: `'VENTA'`, `'CONSUMO_INTERNO'`, `'MUESTRA'`.
     - En ajustes: `'MERMA'`, `'DANO'`, `'ROBO'`, `'VENCIMIENTO'`, `'SOBRANTE'`, `'TOMA_FISICA'`.
   - `estado`: `'ACTIVO'` o `'ANULADO'`.
   - `id_movimiento_anulado`: apunta al movimiento original cuando este documento es un contra-asiento de anulación.

8. **`movimientos_detalle`** (Líneas del documento + Snapshot de Kardex)
   - Incluye `id_bodega` y `direccion` (`'ENTRADA'` o `'SALIDA'`) en cada línea.
   - **¿Por qué esto resuelve los Traslados limpiamente?**
     Un traslado entre Bodega A y Bodega B guarda **1 solo encabezado** en `movimientos` (`tipo = 'TRASLADO'`), y **2 líneas por producto** en `movimientos_detalle`:
     1. Línea con `id_bodega = A`, `direccion = 'SALIDA'` (afecta el Kardex de Bodega A).
     2. Línea con `id_bodega = B`, `direccion = 'ENTRADA'` (afecta el Kardex de Bodega B).
     - En el **Kardex por bodega**, cada bodega ve su entrada o salida exacta.
     - En el **Kardex consolidado**, los traslados se muestran como movimiento interno sin alterar el saldo global ni el costo promedio.
   - Guarda tanto `saldo_anterior_bodega`/`saldo_posterior_bodega` como `saldo_anterior_global`/`saldo_posterior_global` y `costo_promedio_momento` congelados en el instante de la transacción. Así consultar el Kardex es una consulta instantánea sin recalcular toda la historia.

### C. Toma Física (Módulo 5)

9. **`tomas_fisicas`**
   - `estado`: `'EN_PROGRESO'`, `'CONCILIADA'`, `'CANCELADA'`.
   - Al conciliar ("Aplicar Ajustes"), genera automáticamente hasta 2 movimientos (`AJUSTE_ENTRADA` para sobrantes y `AJUSTE_SALIDA` para faltantes) y guarda sus IDs en `id_movimiento_ajuste_entrada` y `id_movimiento_ajuste_salida` para trazabilidad completa.

10. **`tomas_fisicas_detalle`**
    - `UNIQUE(id_toma_fisica, id_producto)`.
    - Almacena `stock_teorico` (congelado al iniciar/cerrar el conteo), `stock_fisico` (digitado por el usuario), `diferencia = stock_fisico - stock_teorico` y `valor_diferencia = diferencia * costo_unitario_momento`.

### D. Configuración y Numeración (Módulo 7)

11. **`configuracion`**
    - Tabla de registro único (`id = 1`) con perfil de empresa, moneda, decimales, prefijos y opciones de respaldo.

12. **`consecutivos`**
    - Tabla pequeña (`tipo` PK, `ultimo_numero`) actualizada dentro de la misma transacción ACID del movimiento para evitar duplicados de consecutivos.

---

## 3. Reglas Contables Clave del Modelo

1. **Transacción ACID obligatoria:** Crear un movimiento siempre ejecuta en una sola transacción:
   - Validar stock disponible (si aplica).
   - Generar consecutivo.
   - Recalcular Costo Promedio Ponderado (solo en `ENTRADA` y `AJUSTE_ENTRADA` con costo):
     $$\text{Nuevo Costo Promedio} = \frac{(\text{Stock Global Actual} \times \text{Costo Actual}) + (\text{Cantidad Entrada} \times \text{Costo Entrada})}{\text{Stock Global Actual} + \text{Cantidad Entrada}}$$
   - Insertar encabezado en `movimientos` y líneas con saldos congelados en `movimientos_detalle`.
   - Actualizar `stock_bodega.cantidad_actual` y `productos.costo_promedio`.
2. **Anulaciones sin `DELETE`:**
   - Marca el documento original con `estado = 'ANULADO'`.
   - Genera un nuevo movimiento de tipo `'ANULACION'` enlazado por `id_movimiento_anulado` con las líneas invertidas (`ENTRADA` ↔ `SALIDA`).
   - Si el documento original era una entrada, valida que exista stock suficiente en la bodega destino antes de permitir la anulación.
3. **Índices recomendados en SQLite:**
   - `idx_movimientos_fecha` en `movimientos(fecha)`
   - `idx_movimientos_tipo_estado` en `movimientos(tipo, estado)`
   - `idx_detalle_producto_bodega` en `movimientos_detalle(id_producto, id_bodega, id)` (acelera el Kardex)
   - `idx_productos_busqueda` en `productos(nombre, sku, codigo_barras)`
