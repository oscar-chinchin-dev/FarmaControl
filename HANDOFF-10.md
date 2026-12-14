# Handoff 10 — Configuración definitiva y entrega

14 de diciembre de 2026. URL: **https://farmacontrol-urrutia.netlify.app/**. Repositorio privado existente: `oscar-chinchin-dev/FarmaControl`.

**Preparación y pruebas de uso completadas; continuación de publicación autorizada.** Las contraseñas de ambas cuentas existentes ya se actualizaron y verificaron mediante Auth, sin cambiar sus perfiles. No se ejecutó limpieza ni se activó correo de producción. Quedan ajustes administrativos de Supabase detallados en `SUPABASE-PASOS-MANUALES.md`; el estado de publicación y verificación pública se registra al final de este informe.

## Cambios preparados

- Login con campo «Usuario», mismo diseño, sin credenciales precargadas ni visibles. `auxiliar` y `Quimico` se normalizan sin distinguir mayúsculas y resuelven internamente las cuentas Auth existentes. No hay tablas nuevas, backend alternativo ni contraseñas en el código. Se evita introducir datos mientras el login termina de cargar para que el render inicial no borre lo escrito.
- Nombres visibles preparados: Auxiliar y Químico Farmacéutico. Se reutilizan los UUID y roles existentes; `prepare-final-config.sql` termina con rollback y no toca contraseñas.
- El responsable confirmó en esta conversación **cierre para ambos perfiles**. Preparada `20261214010000_close_both_profiles.sql`; conserva toda la transacción de cierre y solo cambia la validación de rol. RLS y reapertura exclusiva de DT permanecen intactas. **Pendiente de aplicar remotamente**.
- Handler de correo con enlace definitivo por defecto y CORS limitado exclusivamente al origen Netlify autorizado, sin loopback ni comodines. Mantiene autenticación y autorización para solicitudes sin Origin. **Pendiente de redespliegue en Supabase**.
- Destinatario definitivo preparado: `direcciontecnica.farmaurrutia@gmail.com`. El modo de prueba no se desactivó. URL Auth, `APP_URL` y nombres visibles de perfiles requieren completar los pasos manuales; el cambio de contraseñas ya se realizó con la autorización posterior.

## Hallazgos administrativos

La primera consulta pública `/auth/v1/settings` devolvió `disable_signup=false`. **La verificación de la continuación autorizada confirmó `disable_signup=true`: registro público actualmente deshabilitado.** No se creó ninguna cuenta para comprobarlo. El hallazgo anterior quedó resuelto externamente.

La función actual devolvió HTTP 204 con `Access-Control-Allow-Origin: *` a un preflight de origen ajeno. La restricción está implementada y probada localmente; todavía no está desplegada en Supabase. Antes de la continuación, Netlify servía el commit anterior con login por correo; el nuevo login ya fue publicado y verificado, como se detalla al final.

No se pudieron ejecutar ajustes administrativos: tanto `cua_repl` como la habilidad alternativa de control del computador fallaron al arrancar con «El sistema no puede encontrar la ruta especificada (os error 3)». No hay CLI autenticada, token administrativo ni conector Supabase disponible; `.env` solo contiene las contraseñas privadas de pruebas existentes. No se pidieron secretos ni se intentó extraer sesiones del navegador. Las API de aplicación y las pruebas públicas sí estuvieron disponibles.

## Respaldo e inventario de limpieza

Exportación privada previa: `.backups/handoff10-20261214T181721Z/`, SHA-256 `d02baeabd11b2a32b11871b2e1977288447cc3791c374916f0af0943dcc43f5d`. Exportación posterior al ensayo: `.backups/handoff10-20261214T183230Z/`, SHA-256 `bb4b68c27a38650208fbb9be91d002f7c763658cf8b7d7925e35f5c2f5bd0ebc`. Se verificó la lectura de ambas y su exclusión de Git. Contienen las ocho tablas de aplicación, directorio autorizado y migraciones fuente.

**Son exportaciones de aplicación, no dumps completos ni instantáneas transaccionales:** no incluyen hashes de contraseñas, sesiones, identidades ni esquemas internos Auth. Un respaldo PostgreSQL consistente y su ensayo de restauración siguen pendientes de acceso administrativo y son un requisito previo a la eliminación definitiva.

Inventario final para revisión y autorización de limpieza:

| Objeto | Cantidad / tratamiento |
| --- | --- |
| Folios ficticios | 5: noviembre de 2026 a marzo de 2027 |
| Registros de medicamentos | 15, incluidos anulados |
| Códigos de catálogo | 9, con código manual `4444` confirmado ficticio |
| Reportes publicados | 5 |
| Notificaciones | 9; las seis históricas deshabilitadas conservan cero intentos |
| Auditorías | 53: 46 asociadas a folios y 7 guardados/restauraciones de configuración de pruebas |
| Perfiles existentes | 2; reutilizar UUID y roles, no eliminar |
| Configuración | 1; conservar |
| Otras cuentas Auth sin perfil | Pendiente de inventario administrativo; SQL de solo lectura preparado |

Los folios y códigos están enumerados por identificador en `supabase/maintenance/cleanup-test-data.sql`. El responsable confirmó expresamente que el folio abierto de marzo y su registro manual eran ficticios y autorizó utilizarlos en el ensayo; esa autorización **no permite eliminarlos**. El procedimiento exige bandera de aprobación, valida marcas y referencias, bloquea casos inciertos/enviando, respeta el orden de FK y termina por defecto con `ROLLBACK`. Las auditorías de configuración se enumeran por UUID, sin borrado global. No elimina cuentas Auth ni cambia RLS.

El ensayo destructivo se realizó **solo en una copia PostgreSQL local**: comprobó bloqueo sin autorización, conservación con rollback, borrado exclusivo del inventario y supervivencia exacta de un folio ajeno agregado como control local. Ninguna eliminación se ejecutó en Supabase.

## Pruebas finales

| Comprobación | Resultado |
| --- | --- |
| SQL, incluyendo permiso nuevo de cierre a DT | 160 comprobaciones locales aprobadas; políticas idénticas |
| Alias de login, handler, errores y CORS | 10 pruebas Node aprobadas |
| Login nuevo y regresión con frontend local + Auth real | 20 aprobadas; ciclo antiguo de escritura omitido en modo lectura |
| Regresión final desde Netlify con las credenciales solicitadas | 20 aprobadas, incluidos ambos alias y variantes de mayúsculas; 2 ciclos de escritura omitidos en modo lectura |
| Ciclo H10 autorizado de escritura desde Netlify | 1 aprobado, incluyendo dos cierres y reapertura |
| Limpieza controlada | Ensayo local aprobado; sin ejecución remota |

El ciclo público usó el folio ficticio confirmado `62cf6d30-d3b2-4a49-bf99-fc9ea56c28b6`, marcado `E2E10 73056448893200`. Validó registro, confirmación de duplicado, modificación, anulación, clasificación de vencimientos, cierre/reapertura, conservación exacta del snapshot durante correcciones, Excel filtrado/completo y persistencia en otra sesión y tras recargar. Terminó cerrado, con reporte versión 2. El registro manual previo quedó idéntico.

Brevo aceptó dos correos nuevos exclusivamente a **chinchinoj99@gmail.com**, uno por cada cierre. Cada notificación conserva un intento y su identificador de proveedor. El duplicado posterior al primer envío devolvió HTTP 409 sin incrementar intentos. No se reenviaron notificaciones históricas ni se enviaron correos a Dirección Técnica. Se reforzó temporalmente el destinatario de aplicación al correo de prueba y se restauró su valor original al terminar; la restauración fue verificada. El enlace definitivo del correo nuevo no pudo probarse remotamente porque el handler actualizado está pendiente de despliegue. La recepción de estos dos mensajes queda pendiente de confirmación manual; la recepción del Handoff 09 fue confirmada por el usuario.

Los permisos, RLS, login/logout de ambos perfiles y vistas de 320/390/768/1366 px se comprobaron mediante la suite pública. Son emulaciones de viewport, no ensayos en teléfonos físicos. El cierre por DT se validó con SQL local; el servidor actual conserva el permiso anterior hasta aplicar la migración.

Los primeros fallos públicos se aislaron a llenar el login antes de que finalizara su carga; se corrigió la sincronización de las pruebas y se bloquearon los campos durante esa fase en el código nuevo. El ensayo de escritura se detuvo inicialmente por su protección de destinatario y por un comprobador que no aceptaba HTTP 204 en RPC sin contenido; se corrigió el comprobador y luego aprobó el ciclo completo. No se repitió un cierre confirmado ni un correo aceptado.

La comparación final verificó **77 filas preexistentes idénticas**, excluyendo únicamente el folio cuya modificación se autorizó. La configuración original y el registro manual se conservaron; las seis notificaciones históricas permanecen intactas. Solo se añadieron datos y auditorías del ensayo autorizado.

Evidencias privadas en `test-results/`: `results-10-local-read.xml`, `results-10-public-final.xml`, `results-10-public-write.xml`, `10-public-workflow.json`, `10-config-restore.json` y `10-conservation.json`. No contienen contraseñas ni tokens y están excluidas de Git.

## Acciones pendientes

**Autorizadas, pendientes por acceso administrativo:** revisar Site URL/Redirect URLs; configurar APP_URL; desplegar el handler con CORS restringido; aplicar el cierre a ambos perfiles y los nombres visibles definitivos. El usuario autorizó posteriormente commit/push y cambio de credenciales: ambos ya se ejecutaron. El registro público se comprobó deshabilitado y las contraseñas se actualizaron mediante la API de Auth.

**Siguen requiriendo autorización explícita:** ejecutar el inventario definitivo de limpieza después del respaldo completo; activar `NOTIFICATION_MODE=production` y efectuar el primer envío a Dirección Técnica. No se guardaron las contraseñas solicitadas en código, SQL, documentación, `.env` o frontend.

También falta inventariar cuentas Auth no asociadas a perfiles y confirmar recepción de los dos correos de este ensayo. Hasta resolver los ajustes administrativos y la limpieza aprobada, **no declarar la base libre de pruebas ni iniciar la primera revisión real**.

Guías: [administración y mantenimiento](ADMINISTRACION.md), [limpieza controlada](supabase/maintenance/LIMPIEZA.md).

## Continuación autorizada — credenciales y publicación

El acceso administrativo visual volvió a fallar con el mismo error de arranque. Se aprovechó la API estándar de Supabase Auth para cambiar la contraseña de cada usuario autenticado, sin credenciales administrativas. Se validaron ambos UUID y roles antes de modificar la primera cuenta, se verificó una autenticación nueva para cada cuenta y se compararon los perfiles completos antes/después: idénticos. Los valores se introdujeron mediante prompt oculto, solo en memoria. Evidencia privada: `test-results/10-credentials-update.json`.

La lista exacta de operaciones administrativas que debe realizar el operador está en [SUPABASE-PASOS-MANUALES.md](SUPABASE-PASOS-MANUALES.md). No incluye resets de contraseña, creación de usuarios ni limpieza. Los diez tests Node del login/handler aprobaron nuevamente con la política CORS estricta.

El commit de implementación **`7f9fd2463b328feea5453422cff28f8e84513c29`** se envió a `origin/main` del repositorio privado. Se comprobó la publicación automática de Netlify comparando por HTTPS los tres archivos modificados del frontend (`app.js`, `store.js`, `rules.js`) con ese commit: coincidencia exacta y hashes SHA-256 registrados en `test-results/10-netlify-deploy.json`.

Después del despliegue se ejecutó la suite completa de lectura desde la URL pública usando las contraseñas solicitadas únicamente en memoria: **20 aprobadas y 2 omitidas**, correspondientes a los ciclos de escritura deliberadamente desactivados. Incluye inicio/cierre de sesión y restauración de sesión de ambos perfiles, login por alias sin distinguir mayúsculas, permisos/RLS, módulos y tamaños de pantalla. Evidencia: `test-results/results-10-published-login.xml`. Un escaneo de los 26 archivos cambiados confirmó que la contraseña solicitada no está en los cambios publicados (`10-committed-secret-scan.json`). `.env` y los respaldos/evidencias no fueron incluidos en Git.

La última comprobación mantuvo `disable_signup=true`. La configuración CORS remota todavía es `*`; no se puede declarar desplegada la función actualizada ni verificadas las URL administrativas de Auth. Los pasos manuales precisos cubren esos ajustes, APP_URL, la migración de cierre y los nombres visibles. No se invocaron nuevos envíos de negocio, no se eliminó ningún dato y no se activó producción en esta continuación.

El commit posterior de cierre del informe incluye `[skip netlify]` porque solo cambia documentación y el ejecutor privado de pruebas, sin modificar los archivos del frontend ya verificados. [Comportamiento documentado por Netlify](https://docs.netlify.com/deploy/manage-deploys/manage-deploys-overview/).
