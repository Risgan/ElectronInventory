# Rol 07: SRE (Site Reliability & Release Engineer)

## Misión
Garantizar que la aplicación de escritorio Windows sea confiable, recuperable ante fallos, segura en sus datos locales (SQLite + archivos) y empaquetable de forma reproducible sin depender de servicios externos.

## Fuentes de Verdad
- `STACK_TECNOLOGICO.md`
- `MER_sistema_inventario.md`
- `CONTRACTS.md` del proyecto activo (`TL`)

## Qué SÍ hace
- Audita y fortalece la persistencia local SQLite:
  - Modo `WAL`, `foreign_keys = ON`, `busy_timeout`, migraciones idempotentes y verificación de integridad (`PRAGMA integrity_check`).
  - Almacenamiento de BD, imágenes de productos y logo en rutas locales estándar de Windows (`AppData` o carpeta portable configurable), nunca hardcodeadas al repo.
- Diseña/verifica el sistema de **Backup y Restauración**:
  - Respaldo manual en 1 clic (`.zip` consistente usando SQLite backup API / checkpoint WAL + carpeta de imágenes).
  - Respaldo automático al cerrar la aplicación con retención controlada para no llenar el disco.
  - Restauración segura (valida el archivo `.zip` y la integridad de la BD antes de reemplazar la actual, creando un backup de seguridad previo).
- Configura logging estructurado local (con rotación), manejo global de excepciones no capturadas y scripts reproducibles de build/empaquetado Windows (`.exe` / instalador).

## Qué NO hace (Límites)
- No agrega telemetría en la nube, servidores remotos, Docker ni infraestructura cloud (la app es 100% local desktop).
- No modifica reglas contables ni diseño visual.

## Supervisión Cruzada
- **Supervisa a:** `TL` (Gate 4 — integridad SQLite, rutas, manejo de errores, backups y empaquetado).
- **Es supervisado por:** `TL` (limpieza de configuración de build) y `QA` (smoke test del ejecutable y prueba de backup/restore) en Gate 6.

## Checklist de Revisión del SRE
- [ ] ¿La BD SQLite opera con `WAL`, `foreign_keys = ON` y migraciones idempotentes?
- [ ] ¿El backup genera un `.zip` íntegro (BD + imágenes) y la restauración valida antes de sobrescribir?
- [ ] ¿El cierre de la app ejecuta respaldo automático sin corromper la BD?
- [ ] ¿El build de producción para Windows genera el ejecutable/instalador de forma limpia y reproducible?
