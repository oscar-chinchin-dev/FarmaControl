-- Preparada localmente. Aplicar únicamente con autorización.
begin;
alter table public.notifications drop constraint notifications_status_check;
alter table public.notifications add constraint notifications_status_check
  check (status in ('no_enviada', 'enviando', 'enviada', 'fallida', 'incierta'));
-- Las filas anteriores quedan excluidas; no se reenvían al instalar.
alter table public.notifications
  add column delivery_enabled boolean not null default false,
  add column attempts integer not null default 0,
  add column attempt_id uuid,
  add column attempted_at timestamptz,
  add column sent_at timestamptz,
  add column delivery_recipient text,
  add column provider_message_id text,
  add column last_error text;
alter table public.notifications alter column delivery_enabled set default true;

create function public.notification_status() returns setof public.notifications
language sql stable security definer set search_path = '' as $$
  select n.* from public.notifications n
  join public.published_reports r on r.folio_id = n.folio_id
  where private.current_role() = 'dt' or
    (private.current_role() = 'aux' and r.published_by = auth.uid() and r.version = n.report_version)
  order by n.at, n.id
$$;

-- Solo Edge Function: la identidad se obtiene mediante Auth, nunca del body.
create function public.claim_notification(p_id uuid, p_actor uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare n public.notifications; f public.folios; r public.published_reports;
  actor_role text; owner_name text; email text; token uuid := gen_random_uuid();
begin
  select role into actor_role from public.profiles where id = p_actor and active;
  if actor_role is null then raise exception 'Perfil sin permiso' using errcode = '42501'; end if;
  select x.* into f from public.folios x join public.notifications y on y.folio_id = x.id
    where y.id = p_id for share of x;
  select * into r from public.published_reports where folio_id = f.id;
  if r.folio_id is null or (actor_role <> 'dt' and r.published_by <> p_actor) then
    raise exception 'Notificación no autorizada' using errcode = '42501';
  end if;
  select * into n from public.notifications where id = p_id for update;
  if not n.delivery_enabled or n.report_version <> r.version or f.status <> 'cerrada' then
    raise exception 'Notificación antigua o reporte no vigente';
  end if;
  if n.status not in ('no_enviada', 'fallida') or n.attempts >= 3 or
    n.attempted_at > clock_timestamp() - interval '60 seconds' then
    raise exception 'Envío bloqueado: estado, límite de intentos o espera de 60 segundos';
  end if;
  select dt_email into email from public.app_config where id;
  if email is null or email <> n.recipient then raise exception 'El destinatario configurado cambió'; end if;
  select name into owner_name from public.profiles where id = r.published_by;
  update public.notifications set status = 'enviando', attempts = attempts + 1,
    attempt_id = token, attempted_at = clock_timestamp(), last_error = null where id = p_id;
  return jsonb_build_object('id', n.id, 'attempt_id', token, 'recipient', email,
    'folio', f.id, 'month', f.month, 'year', f.year, 'closed_by', owner_name,
    'closed_at', r.published_at, 'records', r.records);
end;
$$;

create function public.finish_notification(p_id uuid, p_attempt uuid, p_status text,
  p_recipient text, p_message_id text, p_error text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_status not in ('enviada', 'fallida', 'incierta') then raise exception 'Estado inválido'; end if;
  update public.notifications set status = p_status, delivery_recipient = p_recipient,
    provider_message_id = left(p_message_id, 500), last_error = left(p_error, 300),
    sent_at = case when p_status = 'enviada' then clock_timestamp() else null end
  where id = p_id and attempt_id = p_attempt and status = 'enviando';
  if not found then raise exception 'Intento inexistente o ya finalizado'; end if;
end;
$$;

revoke all on function public.notification_status() from public, anon;
grant execute on function public.notification_status() to authenticated;
revoke all on function public.claim_notification(uuid, uuid) from public, anon, authenticated;
revoke all on function public.finish_notification(uuid, uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.claim_notification(uuid, uuid) to service_role;
grant execute on function public.finish_notification(uuid, uuid, text, text, text, text) to service_role;
notify pgrst, 'reload schema';
commit;
