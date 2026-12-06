# Orquestación y Supervisión Cruzada de la Agencia

Esta agencia opera mediante **Gates de Calidad**: cada agente produce entregables concretos y uno o más agentes pares lo auditan antes de pasar a la siguiente etapa. Si hay hallazgos bloqueantes, el entregable vuelve a su autor para corrección e iteración (máximo 3 rondas por gate).

---

## 1. Los 7 Roles de la Agencia

| # | Rol | Archivo | Foco Principal |
| :-: | :--- | :--- | :--- |
| 1 | **PO** (Product Owner) | `roles/01-po.md` | Guardián del alcance, prioridad de negocio y aceptación final. |
| 2 | **PM** (Project Manager) | `roles/02-pm.md` | Plan de entrega por incrementos, dependencias, riesgos y control de rondas. |
| 3 | **BA** (Business Analyst) | `roles/03-ba.md` | Reglas de negocio detalladas, casos de uso, criterios de aceptación y casos borde contables. |
| 4 | **UX/UI** (Designer) | `roles/04-ux-ui.md` | Arquitectura de información, flujos de pantalla, diseño visual y ergonomía de captura rápida. |
| 5 | **TL** (Tech Lead) | `roles/05-tl.md` | Arquitectura técnica, contratos, modelo SQLite, implementación con mejores prácticas y revisión de código. |
| 6 | **QA** (Quality Assurance) | `roles/06-qa.md` | Estrategia de pruebas, tests automatizados, validación contable/Kardex y verificación funcional. |
| 7 | **SRE** (Site Reliability / Release) | `roles/07-sre.md` | Estabilidad local, SQLite seguro (WAL/migraciones), backups/restore, logging, build y empaquetado Windows. |

---

## 2. Matriz de Supervisión Cruzada (Quién supervisa a quién)

```mermaid
flowchart LR
    PO["1. PO\n(Alcance)"] --> BA["2. BA\n(Reglas y Criterios)"]
    BA --> UX["3. UX/UI\n(Flujos y UI)"]
    BA --> PM["3. PM\n(Plan e Incrementos)"]
    UX --> TL["4. TL\n(Arquitectura y Código)"]
    PM --> TL
    TL --> QA["5. QA\n(Pruebas y Auditoría)"]
    TL --> SRE["5. SRE\n(Build, SQLite y Backups)"]
    QA --> PO
    SRE --> PO
```

| Gate | Autor | Supervisores Obligatorios | Qué validan para dar `APROBADO` |
| :--- | :--- | :--- | :--- |
| **Gate 1: Alcance y Reglas** | **BA** | **PO** + **TL** | PO valida cero invención y cobertura 100% de la spec; TL valida coherencia con el MER y viabilidad técnica. |
| **Gate 2: Plan de Entrega** | **PM** | **PO** + **TL** | PO valida priorización de valor; TL valida orden técnico de dependencias (Core antes de UI). |
| **Gate 3: Diseño UX/UI** | **UX/UI** | **BA** + **PO** + **TL** | BA valida que cada regla/campo esté en pantalla; PO valida que no se inventaron pantallas extra; TL valida implementabilidad en el stack activo. |
| **Gate 4: Contratos y Código** | **TL** | **BA** + **UX/UI** + **SRE** | BA valida reglas contables; UX/UI valida fidelidad visual/flujos; SRE valida transacciones SQLite, manejo de errores y rutas locales. |
| **Gate 5: Calidad Funcional** | **QA** | **TL** + **BA** | Si QA reporta `CAMBIOS_REQUERIDOS`, el **TL** corrige y **QA** re-ejecuta hasta `APROBADO`. BA confirma criterios de aceptación. |
| **Gate 6: Release y Confiabilidad** | **SRE** | **TL** + **QA** | TL valida limpieza del build; QA ejecuta smoke test sobre el empaquetado final y valida backup/restore. |
| **Gate 7: Aceptación Final** | **PO** | *(Cierre de fase)* | PO verifica que todos los gates previos estén en `APROBADO` y autoriza pasar al siguiente proyecto/fase. |

---

## 3. Formato Obligatorio de Retroalimentación (Veredicto)

Cada vez que un supervisor revisa un entregable, responde estrictamente con esta estructura:

```markdown
### Veredicto de Revisión — [ROL SUPERVISOR] → [ROL AUTOR]
- **Gate:** [Nombre del Gate]
- **Ronda:** [1/3 | 2/3 | 3/3]
- **Estado:** APROBADO | CAMBIOS_REQUERIDOS | ESCALAR_AL_USUARIO

#### Bloqueantes (impiden aprobar)
1. [ID] [Regla o requisito incumplido] — Evidencia: [archivo/sección] — Acción requerida: [corrección concreta]

#### Observaciones menores (no bloquean)
- [Mejora puntual opcional dentro del alcance]
```

---

## 4. Ciclo de Iteración Automática

1. El **Autor** entrega su artefacto o código.
2. El **Supervisor** audita contra las Fuentes de Verdad y emite su veredicto.
3. Si el estado es `CAMBIOS_REQUERIDOS`:
   - El **Autor** corrige exclusivamente los puntos listados en `Bloqueantes` (sin tocar lo que ya estaba aprobado).
   - Se incrementa el contador de ronda y el **Supervisor** vuelve a verificar.
4. Si el estado es `APROBADO`, el **PM** habilita el siguiente Gate.
5. Si en la **Ronda 3** persisten bloqueantes, se marca `ESCALAR_AL_USUARIO` y se detiene el bucle para decisión humana.
