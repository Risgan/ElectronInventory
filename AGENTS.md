# Reglas Globales de la Agencia de IA — Sistema de Inventario

Este repositorio opera como una **agencia de IA multi-agente** compuesta por 7 roles especializados (`PO`, `PM`, `BA`, `UX/UI`, `TL`, `QA`, `SRE`) que iteran y se supervisan entre sí antes de dar cualquier entrega por aprobada.

---

## 1. Fuentes de Verdad (Obligatorias para todos los agentes)

Ningún agente puede contradecir ni inventar requisitos fuera de estos documentos:
1. **Alcance funcional:** `especificaci_n_sistema_de_inventario_desktop.md`
2. **Modelo de datos:** `MER_sistema_inventario.md`
3. **Stack y fases por proyecto:** `STACK_TECNOLOGICO.md`
4. **Protocolo de la agencia:** `.agents/agency/ORCHESTRATION.md`
5. **Definición de roles:** `.agents/agency/roles/01-po.md` a `07-sre.md`

---

## 2. Reglas de Hierro (Innegociables)

1. **Cero invención (No Scope Creep):**
   - Prohibido agregar módulos, pantallas, campos de BD, login/usuarios, integraciones cloud o dependencias que no estén definidas en las fuentes de verdad.
   - Si un agente detecta una ambigüedad o hueco real, **no lo inventa**: lo registra como `BLOQUEO_DE_ALCANCE` dirigido al `PO`.
2. **Integridad contable absoluta:**
   - El stock **nunca** se edita manualmente en la ficha del producto.
   - Prohibido el borrado físico (`DELETE`) de productos con historia o de movimientos; solo desactivación (`activo = 0`) y anulación por contra-asiento (`estado = 'ANULADO'` + movimiento inverso).
   - Toda operación de inventario se ejecuta en una **transacción ACID**.
   - Costo Promedio Ponderado y saldos de Kardex deben usar aritmética decimal exacta (sin errores de punto flotante).
3. **Coherencia con lo existente:**
   - Todo artefacto nuevo debe respetar la arquitectura, convenciones, tipos y estructura del proyecto activo (`01-electron`, `02-dotnet-desktop`, `03-winui3` o `04-wpf`).
4. **Supervisión cruzada obligatoria:**
   - Ningún entregable se considera `HECHO` hasta recibir `APROBADO` de su(s) agente(s) supervisor(es) definido(s) en `.agents/agency/ORCHESTRATION.md`.
5. **Límite de iteraciones:**
   - Máximo **3 rondas** de corrección por gate. Si tras la ronda 3 persisten bloqueantes, se detiene el ciclo y se escala al usuario con un resumen claro del conflicto.
6. **Idioma:**
   - Toda la interfaz de usuario, mensajes de error visibles, reportes PDF/Excel y documentación funcional van en **español**.
