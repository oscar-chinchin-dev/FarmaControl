-- FarmaControl: instalación inicial vacía. Ejecutar únicamente con autorización.
-- No modifica Auth ni importa datos de demostración. Zona de negocio: Chile.
begin;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete restrict,
  name text not null check (length(btrim(name)) between 1 and 120),
  role text not null check (role in ('aux', 'dt')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.medications (
  barcode text primary key check (barcode ~ '^[0-9A-Za-z-]{4,32}$'),
  description text not null check (length(btrim(description)) between 1 and 120),
  created_at timestamptz not null default now()
);

create table public.folios (
  id uuid primary key default gen_random_uuid(),
  month integer not null check (month between 1 and 12),
  year integer not null check (year between 2000 and 2100),
  status text not null default 'abierta' check (status in ('abierta', 'cerrada', 'reabierta')),
  opened_at timestamptz not null default now(),
  opened_by uuid not null references public.profiles(id),
  closed_at timestamptz,
  closed_by uuid references public.profiles(id),
  reopen_count integer not null default 0 check (reopen_count >= 0),
  notes text not null default '' check (length(notes) <= 500),
  unique (year, month),
  check ((closed_at is null) = (closed_by is null)),
  check (status <> 'cerrada' or closed_at is not null),
  check (status <> 'reabierta' or (closed_at is not null and reopen_count > 0))
);
-- También protege carreras entre aperturas y reaperturas de distintos períodos.
create unique index folios_one_editable on public.folios ((true))
  where status in ('abierta', 'reabierta');
create index folios_opened_by on public.folios(opened_by);
create index folios_closed_by on public.folios(closed_by);

create table public.medication_records (
  id uuid primary key default gen_random_uuid(),
  folio_id uuid not null references public.folios(id),
  -- Sin FK al catálogo: un código nuevo solo ingresa al catálogo al cerrar.
  barcode text not null check (barcode ~ '^[0-9A-Za-z-]{4,32}$'),
  description text not null check (length(btrim(description)) between 1 and 120),
  lot text not null check (length(btrim(lot)) between 1 and 30),
  expiration_date date not null check (expiration_date between date '2000-01-01' and date '2100-12-31'),
  quantity integer not null check (quantity between 1 and 99999),
  observations text not null default '' check (length(observations) <= 300),
  user_id uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  status text not null default 'activo' check (status in ('activo', 'anulado'))
);
create index records_folio_exp on public.medication_records(folio_id, expiration_date);
create index records_barcode_lot on public.medication_records(folio_id, barcode, lower(lot), expiration_date);
create index records_user on public.medication_records(user_id);

-- Un snapshot publicado por folio, reemplazado únicamente en un nuevo cierre.
create table public.published_reports (
  folio_id uuid primary key references public.folios(id),
  version integer not null check (version > 0),
  published_at timestamptz not null,
  published_by uuid not null references public.profiles(id),
  reference_date date not null,
  notes text not null,
  records jsonb not null check (jsonb_typeof(records) = 'array')
);
create index reports_publisher on public.published_reports(published_by);

create table public.audit_events (
  id uuid primary key default gen_random_uuid(),
  at timestamptz not null default now(),
  user_id uuid not null references public.profiles(id),
  action text not null,
  folio_id uuid references public.folios(id),
  record_id uuid references public.medication_records(id),
  before_data jsonb,
  after_data jsonb,
  reason text not null default ''
);
create index audit_folio_at on public.audit_events(folio_id, at desc);
create index audit_user on public.audit_events(user_id);
create index audit_record on public.audit_events(record_id);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  folio_id uuid not null references public.folios(id),
  report_version integer not null check (report_version > 0),
  at timestamptz not null default now(),
  recipient text not null,
  subject text not null,
  status text not null default 'no_enviada' check (status = 'no_enviada'),
  unique (folio_id, report_version)
);

-- Necesaria: el prototipo permite configurar un correo DT distinto del login.
create table public.app_config (
  id boolean primary key default true check (id),
  dt_email text check (length(dt_email) <= 254 and dt_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]{2,}$')
);
insert into public.app_config(id) values (true);

-- No se confía en user_metadata, parámetros del cliente ni roles del JWT.
create function private.current_role() returns text
language sql stable security definer set search_path = '' as $$
  select p.role from public.profiles p where p.id = (select auth.uid()) and p.active
$$;

create function private.require_role(expected text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if private.current_role() is distinct from expected then
    raise exception 'Perfil sin permiso para esta operación' using errcode = '42501';
  end if;
end;
$$;

create function public.classify_expiration(expiration date, reference_date date) returns text
language sql immutable strict set search_path = '' as $$
  select case
    when expiration <= reference_date then 'vencido'
    when m <= 0 then 'mes'
    when m <= 2 then 'critico'
    when m <= 4 then 'precaucion'
    when m <= 6 then 'preventivo'
    else 'fuera' end
  from (select (extract(year from expiration)::integer * 12 + extract(month from expiration)::integer)
    - (extract(year from reference_date)::integer * 12 + extract(month from reference_date)::integer) as m) months
$$;

-- Las escrituras solo se realizan por RPC. Los bloqueos del folio serializan
-- registros/notas/cierre/reapertura: no puede entrar una edición tras el cierre.
create function public.start_folio(p_month integer, p_year integer) returns uuid
language plpgsql security definer set search_path = '' as $$
declare result uuid;
begin
  perform private.require_role('aux');
  perform pg_catalog.pg_advisory_xact_lock(72461007);
  insert into public.folios(month, year, opened_by)
    values (p_month, p_year, auth.uid()) returning id into result;
  insert into public.audit_events(user_id, action, folio_id, after_data)
    values (auth.uid(), 'Apertura de revisión', result, jsonb_build_object('status', 'abierta'));
  return result;
end;
$$;

create function public.save_record(
  p_folio_id uuid, p_barcode text, p_description text, p_lot text,
  p_expiration_date date, p_quantity integer, p_observations text default '',
  p_record_id uuid default null, p_confirm_duplicate boolean default false
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  f public.folios;
  previous public.medication_records;
  saved public.medication_records;
begin
  perform private.require_role('aux');
  select * into f from public.folios where id = p_folio_id for update;
  if not found or f.status not in ('abierta', 'reabierta') then
    raise exception 'El folio no existe o está cerrado';
  end if;
  p_barcode := btrim(p_barcode); p_description := btrim(p_description);
  p_lot := btrim(p_lot); p_observations := btrim(p_observations);
  if p_record_id is not null then
    select * into previous from public.medication_records where id = p_record_id and folio_id = p_folio_id;
    if not found or previous.status <> 'activo' then
      raise exception 'Registro inexistente o anulado';
    end if;
  end if;
  if not coalesce(p_confirm_duplicate, false) and exists (
    select 1 from public.medication_records r where r.folio_id = p_folio_id
      and r.status = 'activo' and r.id is distinct from p_record_id
      and r.barcode = p_barcode and lower(r.lot) = lower(p_lot) and r.expiration_date = p_expiration_date
  ) then
    raise exception 'Posible duplicado: requiere confirmación explícita';
  end if;
  if p_record_id is null then
    insert into public.medication_records(folio_id, barcode, description, lot, expiration_date, quantity, observations, user_id)
      values (p_folio_id, p_barcode, p_description, p_lot, p_expiration_date, p_quantity, p_observations, auth.uid())
      returning * into saved;
  else
    update public.medication_records set barcode = p_barcode, description = p_description,
      lot = p_lot, expiration_date = p_expiration_date, quantity = p_quantity,
      observations = p_observations, updated_at = now()
      where id = p_record_id returning * into saved;
  end if;
  insert into public.audit_events(user_id, action, folio_id, record_id, before_data, after_data)
    values (auth.uid(), case when p_record_id is null then 'Registro de medicamento' else 'Modificación de medicamento' end,
      p_folio_id, saved.id, case when p_record_id is null then null else to_jsonb(previous) end,
      to_jsonb(saved) || jsonb_build_object('duplicate_confirmed', coalesce(p_confirm_duplicate, false)));
  return saved.id;
end;
$$;

create function public.annul_record(p_record_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare previous public.medication_records; f public.folios;
begin
  perform private.require_role('aux');
  if p_reason is null or length(btrim(p_reason)) not between 5 and 300 then
    raise exception 'Indique un motivo de 5 a 300 caracteres';
  end if;
  select * into previous from public.medication_records where id = p_record_id;
  if not found then raise exception 'Registro inexistente'; end if;
  select * into f from public.folios where id = previous.folio_id for update;
  if f.status not in ('abierta', 'reabierta') then raise exception 'Folio cerrado'; end if;
  -- Releer después del bloqueo: otra RPC puede haber editado/anulado el registro.
  select * into previous from public.medication_records where id = p_record_id;
  if previous.status <> 'activo' then raise exception 'Registro ya anulado'; end if;
  update public.medication_records set status = 'anulado', updated_at = now() where id = p_record_id;
  insert into public.audit_events(user_id, action, folio_id, record_id, before_data, after_data, reason)
    values (auth.uid(), 'Anulación de registro', f.id, p_record_id, to_jsonb(previous),
      jsonb_build_object('status', 'anulado'), btrim(p_reason));
end;
$$;

create function public.save_folio_notes(p_folio_id uuid, p_notes text) returns void
language plpgsql security definer set search_path = '' as $$
declare f public.folios;
begin
  perform private.require_role('aux');
  select * into f from public.folios where id = p_folio_id for update;
  if not found or f.status not in ('abierta', 'reabierta') then raise exception 'Folio inexistente o cerrado'; end if;
  update public.folios set notes = btrim(p_notes) where id = p_folio_id;
  insert into public.audit_events(user_id, action, folio_id, before_data, after_data)
    values (auth.uid(), 'Modificación de observaciones', f.id,
      jsonb_build_object('notes', f.notes), jsonb_build_object('notes', btrim(p_notes)));
end;
$$;

create function public.close_folio(p_folio_id uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  f public.folios; conflict_code text; recipient_email text; report_version integer;
  closed_time timestamptz := now();
  ref date := (now() at time zone 'America/Santiago')::date;
begin
  -- Permiso PROVISIONAL del prototipo; autorización definitiva pendiente.
  perform private.require_role('aux');
  perform pg_catalog.pg_advisory_xact_lock(72461007);
  select * into f from public.folios where id = p_folio_id for update;
  if not found or f.status not in ('abierta', 'reabierta') then raise exception 'Folio inexistente o ya cerrado'; end if;
  select dt_email into recipient_email from public.app_config where id for share;
  if recipient_email is null then raise exception 'Configure el correo de Dirección Técnica antes de cerrar'; end if;

  -- Detener el cierre completo si un código tiene descripciones diferentes,
  -- tanto dentro del folio como frente al catálogo publicado. No sobrescribir.
  select r.barcode into conflict_code from public.medication_records r
    left join public.medications m on m.barcode = r.barcode
    where r.folio_id = p_folio_id and r.status = 'activo'
    group by r.barcode having count(distinct r.description) > 1
      or bool_or(m.barcode is not null and m.description <> r.description)
    order by r.barcode limit 1;
  if conflict_code is not null then
    raise exception 'Conflicto de descripción para código %. Corrija los registros antes de cerrar; el catálogo no se sobrescribe.', conflict_code;
  end if;

  insert into public.medications(barcode, description)
    select barcode, min(description) from public.medication_records
      where folio_id = p_folio_id and status = 'activo' group by barcode
    on conflict (barcode) do nothing;

  insert into public.published_reports(folio_id, version, published_at, published_by, reference_date, notes, records)
    select p_folio_id, 1, closed_time, auth.uid(), ref, f.notes,
      coalesce(jsonb_agg(to_jsonb(r) || jsonb_build_object('classification', public.classify_expiration(r.expiration_date, ref))
        order by r.expiration_date, r.created_at, r.id), '[]'::jsonb)
    from public.medication_records r where r.folio_id = p_folio_id and r.status = 'activo'
    on conflict (folio_id) do update set version = public.published_reports.version + 1,
      published_at = excluded.published_at, published_by = excluded.published_by,
      reference_date = excluded.reference_date, notes = excluded.notes, records = excluded.records
    returning version into report_version;
  update public.folios set status = 'cerrada', closed_at = closed_time, closed_by = auth.uid() where id = p_folio_id;
  insert into public.notifications(folio_id, report_version, at, recipient, subject)
    values (p_folio_id, report_version, closed_time, recipient_email,
      format('Revisión de vencimientos %s-%s cerrada', f.year, lpad(f.month::text, 2, '0')));
  insert into public.audit_events(user_id, action, folio_id, before_data, after_data)
    values (auth.uid(), 'Cierre de revisión', p_folio_id, to_jsonb(f),
      jsonb_build_object('status', 'cerrada', 'closed_at', closed_time, 'report_version', report_version));
  return report_version;
end;
$$;

create function public.reopen_folio(p_folio_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare f public.folios;
begin
  perform private.require_role('dt');
  if p_reason is null or length(btrim(p_reason)) not between 10 and 300 then
    raise exception 'Indique un motivo de 10 a 300 caracteres';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(72461007);
  select * into f from public.folios where id = p_folio_id for update;
  if not found or f.status <> 'cerrada' then raise exception 'Solo se puede reabrir un folio cerrado'; end if;
  update public.folios set status = 'reabierta', reopen_count = reopen_count + 1 where id = p_folio_id;
  insert into public.audit_events(user_id, action, folio_id, before_data, after_data, reason)
    values (auth.uid(), 'Reapertura de revisión', p_folio_id, to_jsonb(f),
      jsonb_build_object('status', 'reabierta', 'reopen_count', f.reopen_count + 1), btrim(p_reason));
  -- No tocar published_reports: el último snapshot permanece publicado.
end;
$$;

create function public.set_dt_email(p_email text) returns void
language plpgsql security definer set search_path = '' as $$
declare previous text;
begin
  perform private.require_role('dt');
  if p_email is null then raise exception 'Indique un correo válido'; end if;
  select dt_email into previous from public.app_config where id for update;
  update public.app_config set dt_email = btrim(p_email) where id;
  insert into public.audit_events(user_id, action, before_data, after_data)
    values (auth.uid(), 'Modificación de configuración', jsonb_build_object('dt_email', previous),
      jsonb_build_object('dt_email', btrim(p_email)));
end;
$$;

-- RLS explícita en TODAS las tablas expuestas. Sin DML directo para clientes.
alter table public.profiles enable row level security;
alter table public.medications enable row level security;
alter table public.folios enable row level security;
alter table public.medication_records enable row level security;
alter table public.published_reports enable row level security;
alter table public.audit_events enable row level security;
alter table public.notifications enable row level security;
alter table public.app_config enable row level security;

create policy profiles_read on public.profiles for select to authenticated
  using ((select private.current_role()) = 'dt' or (id = (select auth.uid()) and (select private.current_role()) = 'aux'));
create policy medications_read on public.medications for select to authenticated
  using ((select private.current_role()) in ('aux', 'dt'));
create policy folios_read on public.folios for select to authenticated
  using ((select private.current_role()) = 'dt' or ((select private.current_role()) = 'aux' and status in ('abierta', 'reabierta')));
create policy records_read on public.medication_records for select to authenticated
  using ((select private.current_role()) = 'dt' or ((select private.current_role()) = 'aux' and exists
    (select 1 from public.folios f where f.id = folio_id and f.status in ('abierta', 'reabierta'))));
create policy reports_read on public.published_reports for select to authenticated
  using ((select private.current_role()) = 'dt');
create policy audit_read on public.audit_events for select to authenticated
  using ((select private.current_role()) = 'dt');
create policy notifications_read on public.notifications for select to authenticated
  using ((select private.current_role()) = 'dt');
create policy config_read on public.app_config for select to authenticated
  using ((select private.current_role()) in ('aux', 'dt'));

revoke all on table public.profiles, public.medications, public.folios,
  public.medication_records, public.published_reports, public.audit_events,
  public.notifications, public.app_config from public, anon, authenticated;
grant select on table public.profiles, public.medications, public.folios,
  public.medication_records, public.published_reports, public.audit_events,
  public.notifications, public.app_config to authenticated;

-- PostgreSQL concede EXECUTE a PUBLIC por defecto: revocarlo en cada función.
revoke all on function private.current_role(), private.require_role(text) from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.current_role() to authenticated;
revoke all on function public.classify_expiration(date, date), public.start_folio(integer, integer),
  public.save_record(uuid, text, text, text, date, integer, text, uuid, boolean),
  public.annul_record(uuid, text), public.save_folio_notes(uuid, text),
  public.close_folio(uuid), public.reopen_folio(uuid, text), public.set_dt_email(text)
  from public, anon, authenticated;
grant execute on function public.classify_expiration(date, date), public.start_folio(integer, integer),
  public.save_record(uuid, text, text, text, date, integer, text, uuid, boolean),
  public.annul_record(uuid, text), public.save_folio_notes(uuid, text),
  public.close_folio(uuid), public.reopen_folio(uuid, text), public.set_dt_email(text)
  to authenticated;

commit;
