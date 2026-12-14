-- PREPARACIÓN SOLAMENTE. No cambia contraseñas, cuentas, roles ni modo de correo.
-- Reutiliza los UUID de perfiles existentes. Revisar con el operador antes de aplicar.
begin;
update public.profiles set name = 'Auxiliar'
 where id='1b959c12-26da-49ca-a748-f1b8160072e4' and role='aux';
update public.profiles set name = 'Químico Farmacéutico'
 where id='2a127c09-f39c-4d4d-a3a2-edd462e87d3d' and role='dt';
-- Destinatario definitivo preparado; el modo test del servidor lo sustituye por
-- NOTIFICATION_TEST_EMAIL hasta autorización independiente para producción.
update public.app_config set dt_email='direcciontecnica.farmaurrutia@gmail.com' where id;
rollback;
-- Tras aprobación del cambio remoto de usuarios/configuración, revisar y COMMIT.
