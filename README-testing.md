# Pruebas de FarmaControl

## Entrega Handoff 10

Las contraseñas de ambas cuentas se actualizaron con autorización durante la publicación. `.env` no se modificó y puede contener los valores anteriores. Para comprobar el sitio público sin guardar contraseñas, usar el prompt oculto:

```powershell
.\.venv-test\Scripts\python.exe supabase/maintenance/account_credentials.py verify-public
```

La contraseña introducida vive solo en ese proceso. Ejecuta exclusivamente regresión de lectura; no cierra folios ni envía correo. No poner la contraseña como argumento de línea de comandos.

Ver `HANDOFF-10.md` para resultados y límites. No cambiar contraseñas ni ejecutar limpieza como parte de una regresión. `FARMA_FRONTEND_URL=https://farmacontrol-urrutia.netlify.app/` selecciona el sitio público; sin ella se sirve el código local.

```powershell
node --test supabase/tests/login.test.mjs supabase/tests/notifications.test.mjs
node supabase/tests/validate.mjs "$env:TEMP\farmacontrol-sql-validation"
$env:FARMA_REMOTE_TESTS='read'
.\.venv-test\Scripts\python.exe -m pytest tests_supabase -q -p no:cacheprovider
```

`test_handoff10_workflow.py` ya se ejecutó con autorización específica sobre el folio ficticio confirmado y terminó cerrado con dos notificaciones aceptadas. Su bandera adicional `FARMA_HANDOFF10_WRITE=authorized` evita ejecución accidental; no repetir ni reabrir ese folio solo para conseguir otra ejecución. La suite antigua de escritura crea otros datos y tampoco debe activarse por rutina.

`backup_inventory.py` exporta datos de aplicación sin secretos a `.backups/`; no sustituye un dump completo. `cleanup.test.mjs` ensaya el SQL de limpieza en PGlite con una exportación privada, sin conexión remota. Usar el respaldo posterior indicado en `HANDOFF-10.md` porque su inventario contiene las cinco revisiones de prueba.

## Notificaciones — Handoff 09

Sin conexión a Brevo ni escrituras remotas:

```powershell
node --test supabase/tests/notifications.test.mjs
node supabase/tests/validate.mjs "$env:TEMP\farmacontrol-sql-validation"
```

El segundo comando reutiliza PGlite ya disponible del Handoff 08 y ejecuta las tres migraciones en memoria. La prueba de Edge usa un proveedor simulado. La migración y función ya fueron instaladas con autorización; no repetirlas. Ver `supabase/HANDOFF-09.md` para el ensayo realizado. Mantener `NOTIFICATION_MODE=test`: la suite remota de escritura cierra folios y puede generar correos al destinatario de prueba. No ejecutarla con modo producción.

`tests_supabase/test_notifications.py` verifica únicamente por lectura el ensayo Handoff 09. `notification_remote.py verify` compara las huellas previas sin enviar correo. Su comando `send` ya se ejecutó: exige cero intentos y rechaza repetir el envío de esa notificación. No reiniciar ni modificar su estado para repetir pruebas.

Se utiliza `.venv-test` existente. No reinstalar Python ni cambiar PATH. Servidor de aplicación en loopback y contextos Chromium independientes. Las pruebas nuevas no guardan trazas Auth ni registran tokens/contraseñas.

## Frontend local, sin credenciales

```powershell
.\.venv-test\Scripts\python.exe -m pytest tests_supabase/test_local.py -q -p no:cacheprovider
```

Comprueba arranque sin datos demo, almacenamiento antiguo ignorado, límites del semáforo y fecha chilena, errores de conexión y SDK no disponible.

## Pruebas remotas

Las variables `FARMA_AUX_PASSWORD` y `FARMA_DT_PASSWORD` se cargan desde `.env` de la raíz, sin imprimirlas. Las variables ya presentes en el entorno tienen prioridad. El archivo está excluido en `.gitignore` y no lo sirve el servidor HTTP. No añadir contraseñas a comandos, informes o repositorios.

```powershell
$env:FARMA_REMOTE_TESTS='read'
.\.venv-test\Scripts\python.exe -m pytest tests_supabase -q -p no:cacheprovider --junitxml=test-results/results-08-final.xml
```

Para repetir las escrituras se necesita autorización vigente. **El usuario autorizó las pruebas del Handoff 08 en esta sesión.** La migración incremental fue autorizada por separado y aplicada; no debe repetirse en el proyecto actual.

```powershell
$env:FARMA_REMOTE_TESTS='write'
.\.venv-test\Scripts\python.exe -m pytest tests_supabase -q -p no:cacheprovider --junitxml=test-results/results-08.xml
```

El ciclo de escritura crea un folio libre, con notas y medicamentos `E2E08`, y lo deja cerrado tras dos cierres. No borra datos. Si hay un folio editable previo o no está configurado el correo DT, se detiene esa prueba sin modificarlo. Conserva cuentas, perfiles y configuración; el guardado de configuración prueba el mismo valor existente. Si una ejecución se interrumpe, revisar el folio identificado antes de repetir: no hay limpieza automática.

Lectura: ambos perfiles, recarga, logout, credenciales incorrectas, RLS/RPC por API, navegación y responsive. Escritura: apertura, registro, duplicado confirmado, edición, anulación, cierre, catálogo, reapertura, snapshot estable, Excel filtrado/completo, segundo cierre, auditoría y notificaciones. Se usan contextos de navegador independientes para Auxiliar y DT.

Para una inspección de solo lectura de los datos ficticios y disponibilidad de las RPC incrementales:

```powershell
.\.venv-test\Scripts\python.exe tests_supabase/inspect_state.py
```

Sin `FARMA_REMOTE_TESTS=read/write`, las pruebas remotas se omiten y las locales siguen disponibles. `pytest.ini` apunta a la suite nueva. Un skip no significa que una prueba remota haya pasado.

## SQL local sin Docker

```powershell
npm.cmd install --prefix "$env:TEMP\farmacontrol-sql-validation" --no-save --ignore-scripts --no-audit --no-fund @electric-sql/pglite
node supabase/tests/validate.mjs "$env:TEMP\farmacontrol-sql-validation"
```

Ejecuta ambas migraciones y sus RPC en PostgreSQL en memoria con sustitutos locales de Auth. No conecta con Supabase. Comprueba permisos, RLS, duplicados, restricciones, cierre/reapertura, snapshots, catálogo, rollback, notificaciones y las lecturas incrementales. No sustituye pruebas de concurrencia con varias conexiones.

## Referencia del prototipo

Los tests originales de `tests/` se conservaron sin cambios. La copia autocontenida `reference/prototype/` conserva los nueve archivos de aplicación y los 79 tests anteriores, incluida su fecha demo y login simulado. No forma parte de `index/` ni se carga en la aplicación real.

```powershell
.\.venv-test\Scripts\python.exe -m pytest reference/prototype/tests -q -p no:cacheprovider --junitxml=test-results/results-08-prototype.xml
```

Los XML y exportaciones de prueba se guardan en `test-results/`. El prototipo guarda también capturas en su carpeta de referencia. No desplegar la raíz del repositorio; la aplicación pública está en `index/`.
