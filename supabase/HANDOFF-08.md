# Resultado del Handoff 08

**Estado: completado el 11 de diciembre de 2026.** Migración incremental aplicada con autorización explícita y suite de integración real aprobada sin omisiones. No se inició el Handoff 09.

## Implementado

Auth real, perfiles y permisos, restauración de sesión, logout, consultas paginadas, dashboard, folios, registro/edición/anulación, observaciones, cierre/reapertura, catálogo y autocompletado, historial, reportes publicados, auditoría, estadísticas, configuración, usuarios, notificaciones pendientes y Excel. La interfaz conserva sus componentes, navegación y estilos; agrega carga, bloqueo de envíos y errores asíncronos.

No se utiliza localStorage para negocio ni se carga el seed. Las fechas son reales de Chile. Reportes y Excel conservan el snapshot durante una reapertura. Los cambios del borrador solo se publican al cerrar nuevamente. No se envía correo.

## Archivos

- `index/index.html`, `index/styles.css`, `index/js/{app,data,rules,store,ui,views,views2,supabase-client}.js`: integración y UI.
- `supabase/migrations/20261211010000_frontend_reads.sql`: dos RPC de lectura, aplicadas remotamente con autorización; sin cambios de tablas/RLS ni datos existentes.
- `supabase/tests/validate.mjs`: validación SQL ampliada.
- `tests_supabase/`: pruebas locales/remotas, carga segura de credenciales e inspección de resultados.
- `reference/prototype/`: copia del frontend y pruebas originales; `tests/` permanece intacto.
- `.gitignore`, `pytest.ini`, `README-testing.md`, `supabase/README.md`: protección de `.env`, selección de suite e instrucciones.

## Evidencia

- Prueba antes omitida: **1/1 aprobada** contra las funciones instaladas. `test-results/results-08-incremental.xml`.
- Suite real completa después de aplicar la migración: **16/16 aprobadas, cero fallos y cero omisiones**, en 38,11 segundos. `test-results/results-08-complete.xml`. Incluye frontend local, Auth real, permisos por API, responsive y el ciclo de escritura.
- Migración ejecutada en SQL Editor del proyecto `mzfxwqaazkzjbuohztgr`; resultado observado: `Success. No rows returned`. Se utilizó la sesión existente del operador, sin claves administrativas.
- Revisión SQL posterior: **8/8 tablas con RLS habilitada**. Ambas funciones conservan `SECURITY DEFINER`, `search_path` vacío, ejecución denegada a `anon` y concedida explícitamente a `authenticated`. Las validaciones de perfil activo limitan el alcance dentro de cada función.
- Conservación de datos: los conteos y hashes SHA-256 de las ocho tablas coincidieron inmediatamente antes y después de aplicar la migración. Evidencia: `test-results/08-migration-before.json` y `test-results/08-migration-verification.json`. La migración no modificó ni eliminó filas.
- Permisos reales: acceso anónimo rechazado; Auxiliar solo recibe el último resumen publicado y hasta ocho vencimientos, sin acceso directo a reportes históricos. `user_directory()` devuelve correos exclusivamente a DT; todos los correos del resultado de Auxiliar son `NULL`. Las restricciones existentes de cierre, reapertura y modificación de perfiles siguen aprobando sus pruebas.
- El ciclo remoto pasó con registro, duplicado confirmado, anulación, edición, dos cierres por folio, catálogo/autocompletado, reapertura, conservación del reporte, Excel filtrado/completo, persistencia entre contextos independientes, rechazo controlado de una escritura y bloqueo de envíos simultáneos.
- SQL local repetido antes de aplicar: **132 comprobaciones aprobadas**, incluyendo ambas migraciones. No son escrituras remotas.
- Estado remoto final: `test-results/handoff-08-state.json`. Se conservaron los folios previos `E2E08 15461960744800` (2026-12) y `E2E08 15846841743200` (2027-01). La nueva ejecución creó únicamente el folio ficticio `E2E08 22307970568400` (2027-02). Los tres quedaron cerrados, cada uno con publicación versión 2, dos registros publicados, dos notificaciones y 11 eventos de auditoría. Se conservaron los dos perfiles y la configuración existente; no se eliminaron datos.
- Prototipo conservado: **79/79 aprobadas** previamente. `test-results/results-08-prototype.xml`. No se modificó su código ni se repitió esa suite durante la aplicación de la migración.

Los fallos iniciales de la suite adaptada fueron selectores ambiguos y una espera de identidad visible que el diseño oculta en móvil; se corrigieron las pruebas. No se alteraron contraseñas, usuarios ni roles.

## Cierre y límites

1. Sin bloqueos técnicos pendientes del Handoff 08. El dashboard del Auxiliar y el directorio de DT ya utilizan las consultas instaladas y verificadas por Data API.
2. Sigue pendiente de confirmación de negocio el permiso definitivo de cierre mensual. Se mantiene Auxiliar, como se solicitó; esto no bloquea el cierre de este handoff.
3. La entrega real de correo y el despliegue Netlify pertenecen a fases posteriores. No se inició el Handoff 09 ni se realizaron commits, pushes o cambios de Auth. Durante este cierre no se añadieron funcionalidades, dependencias ni cambios de frontend.

Las pruebas cubren operaciones secuenciales y bloqueo de envíos de UI; no se hicieron pruebas de carga ni carreras con varias conexiones PostgreSQL. Las consultas paginan sin truncar por el límite de PostgREST; los snapshots JSON se mantienen completos por folio según el modelo existente.
