-- Solo lectura. Ejecutar mediante una sesión administrativa existente.
-- Guardar resultados privados en .backups/, nunca subirlos al repositorio.
begin transaction isolation level repeatable read read only;
select u.id, u.email, u.created_at, u.last_sign_in_at,
  p.name, p.role, p.active, (p.id is null) as sin_perfil
from auth.users u left join public.profiles p on p.id=u.id order by u.created_at;
select * from pg_policies where schemaname='public' order by tablename,policyname;
select c.relname,c.relrowsecurity,c.relacl
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relkind='r' order by c.relname;
select p.proname,pg_get_function_identity_arguments(p.oid) as arguments,p.proacl,
 pg_get_functiondef(p.oid) as definition
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname in ('public','private') and p.prokind='f' order by p.proname;
commit;
