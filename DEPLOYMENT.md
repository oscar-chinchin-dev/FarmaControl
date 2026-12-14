# Correo y despliegue de FarmaControl

**Entrega actual:** frontend publicado en https://farmacontrol-urrutia.netlify.app/ y repositorio privado existente. Para los cambios del Handoff 10, configuración administrativa pendiente y límites de las pruebas, consultar [HANDOFF-10.md](HANDOFF-10.md) y [ADMINISTRACION.md](ADMINISTRACION.md). Las instrucciones siguientes conservan el contexto del Handoff 09; no repetir migraciones ya aplicadas ni activar producción sin autorización.

Estado al 14 de diciembre de 2026: migración incremental aplicada y `send-notification` desplegada con autorización; primer envío al desarrollador aceptado por Brevo. Ver [resultados](supabase/HANDOFF-09.md). Frontend todavía sin publicar. Las instrucciones de instalación siguientes son para futuras instalaciones: **no repetir la migración en el proyecto actual**.

## Supabase: paso sujeto a autorización

Revisar y aplicar **una sola vez**, previa autorización, `supabase/migrations/20261214000000_notification_delivery.sql` en el proyecto existente. No repetir las migraciones del Handoff 08. La migración conserva las filas existentes y RLS; agrega campos de entrega, estados y tres RPC. Las notificaciones anteriores quedan con `delivery_enabled=false`. No se cambian usuarios ni destinatarios existentes.

Desplegar `supabase/functions/send-notification/` solamente con autorización. `supabase/config.toml` configura `verify_jwt=false` porque la función valida cada sesión con Auth `getUser()` antes de acceder al negocio. No se admite acceso anónimo. El usuario solo puede enviar `notification_id`. Las RPC de envío están reservadas a `service_role`; el servidor obtiene el actor desde Auth y SQL exige perfil activo, DT o responsable del cierre, reporte vigente y folio cerrado. Las credenciales administrativas integradas de Edge nunca pasan al navegador. No se desactiva RLS ni se conceden escrituras directas.

Ejemplo con CLI ya instalada y sesión del operador (no instalar ni crear credenciales como parte de este documento):

```powershell
supabase functions deploy send-notification --project-ref mzfxwqaazkzjbuohztgr
```

Los secretos `BREVO_API_KEY`, `SENDER_EMAIL` y `SENDER_NAME` ya existen: conservarlos. Agregar configuración del servidor, sin colocarla en `index/`:

- `NOTIFICATION_MODE=test` (también es el valor predeterminado).
- `NOTIFICATION_TEST_EMAIL`: `chinchinoj99@gmail.com`, configurado y autorizado para el ensayo. No se admite el correo definitivo de DT en este modo.
- `APP_URL`: omitir hasta que exista URL pública; después establecer URL HTTPS.

La ausencia de destinatario de prueba bloquea el envío antes de reclamar una notificación. En prueba, `recipient` conserva la configuración de negocio y `delivery_recipient` registra el destino efectivo. No modificar `app_config` para probar. El primer envío debe usar una **notificación nueva**, posterior a la migración, de un cierre controlado. Ningún correo antiguo se procesa al instalar, cargar o navegar.

Comprobar aceptación e identificador de Brevo en `notifications`, confirmar manualmente la recepción y revisar que el destinatario efectivo sea el desarrollador. `enviada` significa aceptada por Brevo; no prueba entrega en bandeja. No se implementaron webhooks.

Los rechazos confirmados 4xx (salvo timeout o clave duplicada) quedan `fallida`. Reintento manual desde Reportes, máximo tres intentos y 60 segundos entre ellos; el servidor impone el límite. Un pendiente habilitado también permite iniciar manualmente el envío si antes falló la configuración o conexión. La reserva con bloqueo de fila impide llamadas concurrentes y una finalización exige el UUID del intento vigente. Se envía además una clave de idempotencia estable a Brevo.

Timeout, error de red, 5xx o respuesta ambigua quedan `incierta`, sin reintento automático o manual desde la UI. Si el proceso se interrumpe después de reservar o no puede guardar el resultado, puede quedar `enviando`: **no expira ni se libera automáticamente**. El operador debe contrastar el intento con Brevo antes de cualquier corrección remota autorizada. No se promete entrega exactamente una vez entre dos servicios. Un reporte reemplazado o folio reabierto bloquea envíos de su versión anterior; cada nuevo cierre crea otra notificación.

Para habilitar producción se requiere una fase posterior autorizada: confirmar `app_config.dt_email=direcciontecnica.farmaurrutia@gmail.com`, establecer `NOTIFICATION_MODE=production` y verificar `APP_URL`. No efectuar este cambio durante las pruebas.

## GitHub privado y Netlify

Esta carpeta todavía no tiene repositorio Git. Se revisó `.gitignore` para excluir `.env` y variantes, entornos virtuales, credenciales habituales y evidencias. Conservar migraciones, código de Edge y pruebas. Antes del primer commit, revisar `git status --short` y los archivos preparados; un ignore no retira secretos ya rastreados. No crear repositorio remoto ni hacer push sin autorización.

En una fase posterior autorizada: crear repositorio privado en GitHub, subir únicamente los archivos revisados, conectar a Netlify Free y usar:

- Directorio base: raíz del repositorio.
- Directorio de publicación: `index` (incluido en `netlify.toml`).
- Comando de compilación: vacío.
- Sin variables privadas en Netlify; el frontend utiliza exclusivamente URL y publishable key públicas de Supabase.

No publicar la raíz, `.env`, `supabase/`, `reference/` ni las evidencias como sitio. El HTML usa módulos y navegación por hash: no requiere framework, build ni redirects de SPA. Después de publicar, configurar la URL HTTPS en Auth → URL Configuration cuando corresponda y en `APP_URL` de la función. Verificar login, cierre de sesión, reportes y Excel en la URL final. No desplegar Netlify en esta entrega.

Referencias oficiales: [autenticación de Edge Functions](https://supabase.com/docs/guides/functions/auth-legacy-jwt), [claves y verify_jwt](https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys), [correo transaccional de Brevo](https://developers.brevo.com/reference/send-transac-email). La deduplicación del proveedor es adicional y temporal; el bloqueo persistente se mantiene en PostgreSQL.
