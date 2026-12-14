# FarmaControl — Supabase / Handoff 08

**Handoff 09 aplicado con autorización el 14 de diciembre de 2026:** migración y función instaladas, primer envío al desarrollador aceptado por Brevo, modo prueba activo. Ver [resultado y límites de las pruebas](HANDOFF-09.md) y [despliegue](../DEPLOYMENT.md). Las menciones de correo deshabilitado más abajo describen el estado anterior del Handoff 08. No repetir la migración del Handoff 09 en este proyecto.

El frontend de `index/` utiliza Supabase Auth y la base real. La migración inicial fue aplicada por el usuario antes del Handoff 08. La migración incremental `20261211010000_frontend_reads.sql` se aplicó el 11 de diciembre de 2026 con autorización explícita. El login simulado y la persistencia local del negocio fueron sustituidos; no se importan datos demo.

## Ejecución

Desde la raíz:

```powershell
.\.venv-test\Scripts\python.exe -m http.server 8000 --bind 127.0.0.1 --directory index
```

Abrir `http://127.0.0.1:8000`. Ingresar con una cuenta autorizada de Supabase Auth. No abrir el HTML mediante `file://`: el cliente es un módulo JavaScript. El servidor publica únicamente `index/`, sin exponer `.env`.

`index/js/supabase-client.js` utiliza la URL y publishable key públicas proporcionadas. `supabase-js` v2 y SheetJS se cargan por CDN; requieren conexión. No hay framework, compilación, backend propio ni claves administrativas. Auth mantiene su sesión en `farmacontrol-supabase-auth`; el negocio solo se conserva en PostgreSQL y temporalmente en memoria del navegador. El almacenamiento de la demo se ignora.

## Migración incremental aplicada

**Aplicada y verificada en Supabase:** `migrations/20261211010000_frontend_reads.sql`. No volver a ejecutarla en el proyecto actual.

La migración inicial no permite al Auxiliar consultar reportes cerrados y tampoco expone los emails de Auth en `profiles`. Para conservar el dashboard y la consulta de usuarios sin ampliar el acceso a históricos, se prepararon dos RPC de lectura:

| Función | Alcance y autorización |
| --- | --- |
| `dashboard_publication()` | Solo perfiles activos: metadatos del último reporte por período, totales por categoría y ocho vencimientos del snapshot publicado; último período para sugerir una apertura. No expone todos los reportes. |
| `user_directory()` | DT: perfiles de aplicación con su email de Auth. Auxiliar: nombres de participantes de su folio editable y resumen publicado; sin emails ajenos. |

Ambas validan `auth.uid()` mediante el perfil activo, fijan `search_path=''` y revocan `EXECUTE` a `PUBLIC`/`anon`. No cambian tablas ni políticas RLS. Se comprobaron localmente y mediante la API real con ambos perfiles. La revisión SQL confirmó RLS habilitada en las ocho tablas y los privilegios restringidos de ambas funciones.

El Auxiliar puede consultar el resumen publicado de su dashboard sin acceder a la tabla de reportes históricos. Los correos del directorio se entregan exclusivamente a DT. Los conteos y hashes de las ocho tablas coincidieron inmediatamente antes y después de la migración: no se modificaron ni eliminaron datos existentes.

La aplicación se realizó desde SQL Editor del proyecto `mzfxwqaazkzjbuohztgr`, usando la sesión existente del operador, sin solicitar claves administrativas. El script transaccional notificó a PostgREST para recargar el esquema. Para otra instalación nueva, aplicar cada migración una sola vez y con autorización.

## Modelo y permisos conservados

| Tabla | Contenido | Lectura Auxiliar | Lectura DT |
| --- | --- | --- | --- |
| `profiles` | UUID → `auth.users`, nombre, rol `aux`/`dt`, activo | Perfil propio activo | Todos los perfiles |
| `medications` | Catálogo por código `TEXT` | Sí | Sí |
| `folios` | Mes/año único, estados y responsables → perfiles | Editables | Todos |
| `medication_records` | Folio, autor, código/desc., lote, vencimiento `DATE`, cantidad, observaciones | Del folio editable | Todos |
| `published_reports` | Snapshot por folio con versión y categorías congeladas | No, salvo resumen limitado por RPC | Todos |
| `audit_events` | Actor, folio/registro, antes/después, motivo | No | Sí |
| `notifications` | Folio, versión de cierre, destinatario, estado `no_enviada` | No | Sí |
| `app_config` | Correo DT configurable | Sí | Sí |

RLS sigue habilitada en las ocho tablas. No se permite escritura directa a clientes. Las operaciones utilizan `start_folio`, `save_record`, `annul_record`, `save_folio_notes`, `close_folio`, `reopen_folio` y `set_dt_email`. Auxiliar inicia, registra, edita, anula y cierra; DT reabre y configura. **El permiso definitivo de cierre sigue pendiente de confirmación.** Los roles no se pueden cambiar desde el cliente.

El cierre publica reporte, actualiza catálogo, genera notificación y auditoría en una transacción. Los duplicados requieren confirmación. Los conflictos de descripción detienen el cierre completo sin sobrescribir el catálogo. Solo hay un folio editable.

Durante una reapertura, Reportes y Excel utilizan exclusivamente el snapshot publicado; el siguiente cierre lo reemplaza y aumenta su versión. Revisión mensual muestra los borradores. Historial conserva todos los folios. Estadísticas puede consultar el trabajo del período seleccionado; el dashboard distingue revisión en curso y publicación oficial. Todas las consultas paginan para superar el límite de filas de PostgREST.

Se usa la fecha real de `America/Santiago`. Vencer hoy equivale a vencido. Se conservan las seis categorías, los meses calendario y el horizonte de seis meses. El catálogo se actualiza solo al cerrar y conserva los ceros iniciales.

No se habilita envío real de correo: las notificaciones quedan pendientes. Los botones se bloquean durante las operaciones; no se muestra éxito sin confirmación. Ante un fallo de red con resultado incierto o un fallo de actualización después de guardar, se exige actualizar los datos antes de repetir.

## Auth y usuarios

Conservar desactivado el registro público en Authentication y no habilitar usuarios anónimos. El frontend no contiene registro de cuentas. Las cuentas reales se administran en Authentication → Users, sin almacenar contraseñas en SQL o archivos de aplicación. Para asociar una nueva cuenta autorizada, copiar su UUID y ejecutar manualmente en SQL Editor:

```sql
insert into public.profiles(id, name, role)
values ('UUID_REAL_DE_AUTH', 'Nombre real', 'aux'); -- o 'dt'
```

No se crean perfiles desde metadata del usuario. Una cuenta sin perfil activo no accede al negocio. Solo el operador administra roles; DT no puede editar perfiles desde la aplicación. La sesión se restaura al recargar y se limpia al cerrar sesión o perder autorización.

Para una instalación nueva, usar primero `20261211000000_initial.sql` con autorización y configurar el correo DT antes del primer cierre. **No volver a aplicarla al proyecto actual.** El operador puede configurar `app_config.dt_email` desde SQL Editor; DT puede hacerlo desde Configuración con auditoría.

Documentación oficial consultada: [Auth con contraseña](https://supabase.com/docs/reference/javascript/auth-signinwithpassword), [eventos de sesión](https://supabase.com/docs/reference/javascript/auth-onauthstatechange), [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security).

## Validación

Ver [README-testing.md](../README-testing.md) para comandos y [HANDOFF-08.md](HANDOFF-08.md) para resultados y pendientes. Las contraseñas se leen exclusivamente de `.env` o del entorno de pruebas. `.gitignore` excluye `.env` y sus variantes.
