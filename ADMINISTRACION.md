# Administración de FarmaControl

Acceso: **https://farmacontrol-urrutia.netlify.app/**. Repositorio privado: `oscar-chinchin-dev/FarmaControl`. Frontend estático en `index/`, Supabase para Auth/PostgreSQL y `send-notification`, Brevo para correo. No hay comando de compilación.

## Usuarios y permisos

El login publicado acepta `auxiliar` y `Quimico` sin distinguir mayúsculas. Resuelve internamente las dos cuentas Auth existentes; no crea otra autenticación ni tablas. Los correos internos son alias técnicos de Auth y no se muestran en el formulario. Los permisos siempre proceden de `profiles` y RLS, nunca del nombre escrito en el login.

Reutilizar los UUID existentes, conservando sus roles: Auxiliar `1b959c12-26da-49ca-a748-f1b8160072e4` (`aux`), Dirección Técnica `2a127c09-f39c-4d4d-a3a2-edd462e87d3d` (`dt`). Las contraseñas autorizadas se actualizaron mediante la API de Auth en la continuación del handoff y se comprobaron con una nueva autenticación para ambas cuentas; los perfiles quedaron idénticos. Los valores se recibieron en un prompt oculto y no se escribieron en archivos, frontend o Git. `.env` no fue actualizado y puede contener las contraseñas anteriores; para pruebas usar variables de proceso o el prompt privado de `account_credentials.py verify-public`. `prepare-final-config.sql` conserva nombres visibles y destinatario preparados con `ROLLBACK` por defecto.

Para un usuario adicional autorizado: Authentication → Users → Add user, ingresar los datos reales proporcionados por el responsable y copiar su UUID. Asignar el perfil manualmente mediante SQL autorizado:

```sql
insert into public.profiles(id,name,role,active)
values ('UUID_REAL_DE_AUTH','Nombre real','aux',true); -- o dt
```

Un usuario Auth sin perfil activo no accede al negocio. No confiar en `user_metadata` para asignar roles. El login simplificado solo contempla los dos alias solicitados; si se reemplaza una cuenta, actualizar su dirección técnica en `loginAccounts` sin incorporar contraseñas. Los alias actuales `.example` no permiten recuperación por correo real: el operador debe gestionar el cambio desde Auth.

**Registro público:** mantener desactivado “Allow new users to sign up” en Authentication → configuración de usuarios. La verificación más reciente de `/auth/v1/settings` confirmó `disable_signup=true`; la detección anterior de `false` quedó resuelta externamente. No basta con ocultar el botón en el frontend.

El responsable confirmó cierre para **ambos perfiles** y `rules.js` ya fue publicado junto al login. Falta aplicar una sola vez `20261214010000_close_both_profiles.sql` en Supabase para habilitar ese permiso en el servidor. Hasta entonces, el cierre con DT será rechazado por el backend anterior. La reapertura sigue reservada a DT. Esta migración conserva la implementación del cierre y solo amplía su validación de rol; no modifica RLS.

## URLs y correo

En Authentication → URL Configuration establecer Site URL `https://farmacontrol-urrutia.netlify.app/`. Usar esa URL exacta en Redirect URLs si se habilitan confirmaciones/recuperación. El login actual por contraseña no usa redirección. Evitar comodines para sitios ajenos; conservar loopback solo si se necesita desarrollo local. [Referencia de Supabase](https://supabase.com/docs/guides/auth/redirect-urls).

En los secretos de Edge Functions establecer `APP_URL=https://farmacontrol-urrutia.netlify.app/`, conservar `NOTIFICATION_MODE=test` y `NOTIFICATION_TEST_EMAIL=chinchinoj99@gmail.com`. Mantener `BREVO_API_KEY`, `SENDER_EMAIL` y `SENDER_NAME` exclusivamente en Supabase. El handler local incluye la URL pública por defecto y restringe CORS exclusivamente a `https://farmacontrol-urrutia.netlify.app`, sin loopback ni comodines; las llamadas de servidor sin Origin siguen requiriendo Auth. Hay que publicar este handler en Supabase: el push del frontend a GitHub no despliega Edge Functions.

Para activar correo definitivo, **después de autorización independiente**: confirmar el destinatario `direcciontecnica.farmaurrutia@gmail.com` en Configuración con DT; confirmar URL y remitente; cambiar únicamente `NOTIFICATION_MODE=production`. El modo de prueba continúa activo hasta entonces. Procesar solo una notificación de un nuevo cierre autorizado; no reenviar históricos. `enviada` indica aceptación de Brevo y el identificador debe quedar en PostgreSQL; confirmar recepción con DT. Estados inciertos o `enviando` interrumpido requieren conciliación antes de cualquier repetición.

Si una clave de Brevo caduca, se revoca o devuelve 401/403: el propietario entra en Settings → API Keys & MCP, crea una clave con alcance exclusivo de correo transaccional, completa manualmente cualquier verificación y reemplaza `BREVO_API_KEY` en Supabase. Hacer un ensayo al desarrollador en modo prueba y retirar la clave anterior tras validarlo. Nunca copiarla al frontend, GitHub, informes o capturas. [Procedimiento oficial](https://help.brevo.com/hc/en-us/articles/209467485-Create-and-manage-your-API-keys).

## Respaldos y restauración

Se exportaron las ocho tablas de aplicación, el directorio autorizado y las migraciones a `.backups/`; cada exportación tiene manifiesto SHA-256 y se verificó su lectura. **No es un dump completo ni una instantánea transaccional:** excluye contraseñas/hashes Auth, sesiones, identidades y esquemas internos. No sirve para restaurar por sí solo cuentas Auth eliminadas. La carpeta está excluida de Git y de Netlify. Mantener una copia privada fuera del computador y comprobar permisos de acceso.

Para repetir la exportación con las credenciales privadas existentes:

```powershell
.\.venv-test\Scripts\python.exe supabase/tests/backup_inventory.py
```

Antes de una limpieza definitiva, obtener además un respaldo consistente con `pg_dump`, usando los datos de conexión del panel Connect y una herramienta PostgreSQL ya disponible. Ingresar la contraseña en el prompt (`-W`), nunca como argumento o en Git:

```text
pg_dump -h HOST_DE_CONNECT -p PUERTO_DE_CONNECT -U USUARIO_DE_CONNECT -d postgres -W --format=custom --file=RUTA_PRIVADA/base-completa.dump
pg_restore --list RUTA_PRIVADA/base-completa.dump
```

Guardar también `inventory-admin.sql` ejecutado en solo lectura: definiciones, RLS/permisos y metadatos de usuarios sin contraseñas. Probar restauración en una copia aislada siguiendo las limitaciones de los esquemas administrados de Supabase. No restaurar encima de producción sin revisión y autorización. En esta sesión no se obtuvo el dump completo por falta de acceso administrativo; **no ejecutar la limpieza hasta completarlo y validarlo**. [Respaldos de Supabase](https://supabase.com/docs/guides/platform/backups).

## Actualizaciones y servicios gratuitos

Revisar diff y pruebas; conservar `.env`, `.backups/`, entornos virtuales y evidencias fuera de Git. Tras autorización de publicación, hacer commit/push a la rama conectada del repositorio privado. Netlify publica `index/` sin build según `netlify.toml`. Comprobar el nuevo deploy y ambos logins antes de darlo por entregado. Para revertir frontend, republicar el deploy anterior desde Netlify; las migraciones y Edge Functions se gestionan separadamente y no se revierten con ese botón.

No hay servicios de pago autorizados. Revisar Usage/Billing de cada cuenta antes de cambios: Supabase Free incluye 500 MB de base y puede pausar proyectos de baja actividad después de siete días; mantener respaldos propios. Netlify Free por créditos tiene límite de 300 créditos/mes; comprobar el plan efectivo de la cuenta, ya que existen planes heredados. Brevo Free limita a 300 correos diarios. No habilitar recargas, upgrades ni dominios de pago. Límites consultados el 14 de diciembre de 2026: [Supabase](https://supabase.com/docs/guides/platform/billing-on-supabase), [pausa](https://supabase.com/docs/guides/platform/free-project-pausing), [Netlify](https://docs.netlify.com/manage/billing/billing-for-credit-based-plans/credit-based-pricing-plans/), [Brevo](https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan).
