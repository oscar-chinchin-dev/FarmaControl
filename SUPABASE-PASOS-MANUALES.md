# Ajustes manuales pendientes en Supabase

Proyecto **FarmaControl** (`mzfxwqaazkzjbuohztgr`). El acceso administrativo visual del agente sigue fallando al iniciar el controlador. Estos pasos no eliminan datos ni activan correo de producción. No crear usuarios nuevos ni cambiar UUID, roles o políticas RLS.

Las contraseñas de las dos cuentas existentes **ya se actualizaron y validaron mediante Auth** con autorización; no repetir un reset ni enviar correos de recuperación a los alias `.example`. El registro público ya devuelve `disable_signup=true`.

## 1. Confirmar el registro público

Dashboard → Authentication → Sign In / Providers (o configuración de usuarios) → mantener **Allow new users to sign up: OFF**. Guardar solo si estaba activado. No habilitar usuarios anónimos. Esta configuración ya fue verificada por API sin crear cuentas.

## 2. URL de autenticación

Abrir [URL Configuration](https://supabase.com/dashboard/project/mzfxwqaazkzjbuohztgr/auth/url-configuration):

- Site URL: `https://farmacontrol-urrutia.netlify.app/`.
- Redirect URLs: agregar esa misma URL exacta; retirar destinos de pruebas que ya no se utilicen. No agregar comodines para otros dominios.
- Guardar cambios. El login por contraseña actual no requiere una pantalla de recuperación nueva.

## 3. Configuración del correo, manteniendo prueba

Abrir [Edge Functions → Secrets](https://supabase.com/dashboard/project/mzfxwqaazkzjbuohztgr/functions/secrets). Agregar o actualizar únicamente:

```text
APP_URL=https://farmacontrol-urrutia.netlify.app/
NOTIFICATION_MODE=test
NOTIFICATION_TEST_EMAIL=chinchinoj99@gmail.com
```

Conservar los secretos existentes `BREVO_API_KEY`, `SENDER_EMAIL` y `SENDER_NAME`. No copiarlos al repositorio ni compartir sus valores. No cambiar a `production` ni enviar a Dirección Técnica. El destinatario definitivo sigue preparado para una fase posterior.

## 4. Desplegar send-notification actualizado

Abrir [send-notification → Code](https://supabase.com/dashboard/project/mzfxwqaazkzjbuohztgr/functions/send-notification/code). En el editor dejar estos dos archivos con el contenido exacto del repositorio:

1. `index.ts`: copiar `supabase/functions/send-notification/index.ts`.
2. `handler.mjs`: agregar el archivo si no existe y copiar `supabase/functions/send-notification/handler.mjs`. Debe estar importado por `index.ts`.

Pulsar **Deploy updates / Deploy function**. En Settings conservar **Verify JWT with legacy secret: OFF**, conforme a `supabase/config.toml`: el código verifica cada sesión con `getUser()` y aplica autorización en PostgreSQL. No desactivar RLS ni conceder escrituras directas.

Alternativa, si el operador ya tiene CLI y sesión autorizada:

```powershell
supabase functions deploy send-notification --project-ref mzfxwqaazkzjbuohztgr
```

Verificación sin enviar correos: OPTIONS desde `https://farmacontrol-urrutia.netlify.app` debe devolver 204 y ese origen exacto; desde otro origen debe devolver 403 sin `Access-Control-Allow-Origin`. POST sin sesión debe devolver 401. No probar el despliegue invocando una notificación histórica.

## 5. Aplicar el cierre autorizado para ambos perfiles

SQL Editor → New query → pegar **solo** `supabase/migrations/20261214010000_close_both_profiles.sql` y ejecutar una vez. No repetir las migraciones anteriores ni ejecutar `cleanup-test-data.sql`.

Esta migración cambia únicamente la autorización de `close_folio` para admitir `aux` y `dt`; conserva publicación, auditoría, bloqueo, notificación, ACL y RLS. La reapertura sigue siendo exclusiva de DT. El cambio ya fue aprobado por el responsable y pasó 160 comprobaciones SQL locales junto a las migraciones anteriores.

## 6. Nombres visibles de los perfiles

En SQL Editor ejecutar este bloque, que no modifica roles, contraseñas ni configuración del destinatario:

```sql
begin;
update public.profiles set name='Auxiliar'
where id='1b959c12-26da-49ca-a748-f1b8160072e4' and role='aux';
update public.profiles set name='Químico Farmacéutico'
where id='2a127c09-f39c-4d4d-a3a2-edd462e87d3d' and role='dt';
select id,name,role,active from public.profiles
where id in ('1b959c12-26da-49ca-a748-f1b8160072e4',
             '2a127c09-f39c-4d4d-a3a2-edd462e87d3d');
commit;
```

El resultado debe conservar dos perfiles activos con sus roles originales. No ejecutar el bloque de destinatario definitivo de `prepare-final-config.sql` durante esta continuación.

## Límites vigentes

No ejecutar limpieza, no eliminar cuentas o perfiles, no activar producción y no enviar a Dirección Técnica. Un push de GitHub publica el frontend en Netlify; los pasos administrativos de esta guía se realizan por separado en Supabase. Después, verificar inicio y cierre de sesión de ambos alias en la URL pública.
