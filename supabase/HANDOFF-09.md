# Resultado del Handoff 09

**Migración aplicada, Edge Function desplegada y primer envío real aceptado por Brevo el 14 de diciembre de 2026**, con autorización explícita del usuario. Trabajo detenido al finalizar las pruebas. Frontend sin publicar en Netlify; producción de correo no habilitada.

Se agregó `send-notification` con validación de sesión, autorización en PostgreSQL, destinatario de configuración, snapshot publicado, correo de texto con los totales solicitados y registro del resultado. Integrado al cierre existente; un fallo del correo no revierte cierre ni publicación. Se muestran estados efectivos y destinatario de prueba tras el intento. Reintentos manuales limitados, exclusión de notificaciones antiguas y protección de concurrencia mediante reserva transaccional. Los resultados inciertos se bloquean hasta conciliación con Brevo.

La migración `20261214000000_notification_delivery.sql` se aplicó una sola vez mediante SQL Editor del proyecto `mzfxwqaazkzjbuohztgr` y la sesión existente del operador. Antes de ejecutar se comprobaron las ocho tablas con RLS habilitada, una política por tabla, lectura para `authenticated` limitada por RLS y ninguna escritura directa. También aprobaron las 156 comprobaciones SQL locales.

La ejecución incluyó una transacción con bloqueo de tablas y una comprobación antes del commit: conteos y hashes MD5 de todas las columnas originales idénticos; políticas RLS, indicadores RLS, ACL de tablas y definiciones/ACL de funciones preexistentes idénticos. Cualquier diferencia habría provocado rollback. Resultado observado: `MIGRACION09_OK`. Las seis notificaciones históricas quedaron con `delivery_enabled=false`, `attempts=0` y `status=no_enviada`.

Conteos originales: 2 perfiles, 6 medicamentos de catálogo, 4 folios, 10 registros, 3 reportes, 38 eventos de auditoría, 6 notificaciones y 1 configuración. Después del ensayo, todas las filas preexistentes conservaron sus huellas SHA-256 completas. No se eliminaron datos ni se modificaron la configuración DT, las cuentas o los roles.

Validación local: 156 comprobaciones SQL con PostgreSQL en memoria (incluye las 132 previas), 8 pruebas de Edge/integración con proveedor simulado y 4 pruebas locales del frontend aprobadas con `.venv-test`. Cubren identidad, permisos (incluido otro Auxiliar activo), payload restringido, prueba exclusiva al desarrollador, contenido, aceptación, errores, duplicados, reserva, espera, límite de intentos, reintento, finalización de intento incorrecto, conservación del cierre, reapertura y nueva notificación. Las ocho tablas conservan RLS habilitada. También se comprobó sintaxis y ausencia de patrones de credenciales privadas en los 10 archivos del frontend. No equivalen a pruebas reales de Brevo ni a carga con varias conexiones PostgreSQL.

Preparados `.gitignore`, `netlify.toml` y [procedimiento de despliegue](../DEPLOYMENT.md). La carpeta no era un repositorio Git. No se creó remoto, no hubo push ni publicación en Netlify. El frontend conserva HTML/CSS/JavaScript y no contiene credenciales administrativas.

## Despliegue y envío real

`send-notification` se desplegó mediante el editor de Supabase, agrupando en `index.ts` la misma lógica del handler local. El código mantenible permanece en `supabase/functions/send-notification/{index.ts,handler.mjs}`. La validación legacy del gateway quedó desactivada conforme a `config.toml`; cada petición valida su sesión mediante Auth `getUser()` y PostgreSQL comprueba perfil activo y autorización. No se desactivó RLS. Las RPC de reclamar/finalizar están reservadas al servidor; Auxiliar y DT no pueden ejecutarlas por Data API.

Se conservaron `BREVO_API_KEY`, `SENDER_EMAIL` y `SENDER_NAME`. Solo se agregaron `NOTIFICATION_MODE=test` y `NOTIFICATION_TEST_EMAIL=chinchinoj99@gmail.com`. No se configuró enlace público porque el frontend todavía no está desplegado.

Había un folio abierto preexistente de marzo de 2027 (`62cf6d30-d3b2-4a49-bf99-fc9ea56c28b6`). Para conservarlo intacto, se creó por SQL un **folio ficticio ya cerrado**, marcado `E2E09`, correspondiente a noviembre de 2026. El ensayo no representa un cierre de negocio ni ejecutó `close_folio` remotamente. Su período anterior conserva el reporte vigente del dashboard. Los datos ficticios permanecen para auditoría: un folio, dos registros, un snapshot, un evento y una notificación; el catálogo no cambió.

| Dato | Resultado |
| --- | --- |
| Folio ficticio | `00000009-0000-4000-8000-000000000001` |
| Notificación nueva | `00000009-0000-4000-8000-000000000002` |
| Destinatario efectivo | `chinchinoj99@gmail.com` exclusivamente |
| Resumen | 2 registros, 1 medicamento distinto, 5 unidades |
| PostgreSQL | `enviada`, 1 intento, `sent_at` registrado |
| Identificador Brevo | `<202612141253.40085855731@smtp-relay.mailin.fr>` |
| Dos solicitudes concurrentes | HTTP 200 y 409; un solo intento reservado |
| Solicitud posterior al éxito | HTTP 409; sigue habiendo 1 intento |
| Recepción en bandeja | Pendiente de confirmación manual del desarrollador |

`enviada` significa aceptación de Brevo, no recepción en bandeja. No se consultó el correo privado ni se enviaron más correos. Las seis notificaciones históricas no se invocaron ni reenviaron. No se enviaron correos a Dirección Técnica.

## Pruebas remotas y límites

- Regresión final: **15 aprobadas y 1 omitida**, con Auth/Supabase reales y frontend local. Incluye las 4 pruebas locales indicadas arriba. El ciclo remoto de escritura se omitió en modo lectura para conservar el folio abierto preexistente. La misma suite aprobó antes del ensayo.
- **3 pruebas adicionales de lectura aprobadas**: estado con ambos perfiles, destinatario efectivo y estado visible en Reportes, históricos deshabilitados y ausencia de botón de reintento para el envío aceptado.
- Ensayo real `notification_remote.py`: sesión ausente e inválida → HTTP 401; destinatario arbitrario → HTTP 400; RPC internas rechazadas a Auxiliar y DT → HTTP 403; carrera → 200/409; duplicado posterior → 409. Folio/snapshot idénticos después de las peticiones rechazadas y del envío aceptado.
- Verificación final: todas las filas anteriores idénticas por SHA-256 y seis notificaciones históricas intactas. Conteos finales: 2 perfiles, 6 medicamentos, 5 folios, 12 registros, 4 reportes, 39 eventos, 7 notificaciones y 1 configuración.

No se provocaron errores reales en Brevo modificando secretos o destinatarios. Los rechazos HTTP 400/429, timeout, HTTP 500, reintento controlado y conservación del cierre se validaron con las 8 pruebas locales y PostgreSQL en memoria. El ciclo completo de cierre/reapertura por UI no se probó remotamente debido al folio abierto existente. La concurrencia del envío sí se probó contra Edge y PostgreSQL reales. El folio ficticio permaneció cerrado/publicado durante todo el ensayo.

Los resultados inciertos o interrupciones después de reservar quedan bloqueados sin liberación automática; cualquier conciliación posterior debe contrastarse con Brevo para evitar duplicados.

## Evidencia y estado final

Evidencia en `test-results/`, excluida de Git:

- `09-migration-verification.json`: comprobación transaccional de conservación.
- `09-before-fixture.json` y `09-preservation-after.json`: huellas previas y conservación posterior.
- `09-notification-remote.json`: respuesta y estado del único envío aceptado.
- `results-09-regression.xml` y `results-09-regression-after.xml`: regresión anterior y posterior.
- `results-09-notification-reads.xml`: tres comprobaciones nuevas de API/UI.

No se creó repositorio remoto, no hubo push ni publicación en Netlify. No se activó producción ni se agregaron funcionalidades de negocio. Único pendiente del envío: confirmación manual de recepción. Un ensayo posterior de cierre remoto requiere coordinarse para preservar el folio abierto existente.
