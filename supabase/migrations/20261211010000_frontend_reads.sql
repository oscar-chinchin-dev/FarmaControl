-- Handoff 08. Pendiente de autorización remota. No cambia tablas ni políticas RLS.
begin;

-- El dashboard de Aux necesita solo la última publicación y sus primeros ocho
-- vencimientos, no acceso a todos los registros ni a reportes históricos.
create function public.dashboard_publication() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  report public.published_reports;
  folio public.folios;
  last_period jsonb;
  categories jsonb;
  totals jsonb;
  upcoming jsonb;
begin
  if private.current_role() is null then
    raise exception 'Perfil sin permiso para esta operación' using errcode = '42501';
  end if;
  select jsonb_build_object('month', f.month, 'year', f.year) into last_period
    from public.folios f order by f.year desc, f.month desc limit 1;
  select p.* into report from public.published_reports p join public.folios f on f.id = p.folio_id
    order by f.year desc, f.month desc limit 1;
  if not found then return jsonb_build_object('folio', null, 'last_period', last_period); end if;
  select * into folio from public.folios where id = report.folio_id;
  select jsonb_object_agg(category, jsonb_build_object('count', n, 'units', units)) into categories
  from (
    select k.category, count(r.item)::integer n, coalesce(sum((r.item->>'quantity')::integer), 0) units
    from unnest(array['vencido','mes','critico','precaucion','preventivo','fuera']) k(category)
    left join jsonb_array_elements(report.records) r(item) on r.item->>'classification' = k.category
    group by k.category
  ) c;
  select jsonb_build_object('count', count(*), 'distinct', count(distinct item->>'barcode'),
    'units', coalesce(sum((item->>'quantity')::integer), 0), 'by', categories,
    'last', report.published_at, 'annulled', 0) into totals from jsonb_array_elements(report.records) r(item);
  select coalesce(jsonb_agg(item order by item->>'expiration_date', item->>'id'), '[]'::jsonb) into upcoming
    from (select item from jsonb_array_elements(report.records) r(item)
      order by item->>'expiration_date', item->>'id' limit 8) first_eight;
  return jsonb_build_object('folio', to_jsonb(folio) || jsonb_build_object(
      'status', 'cerrada', 'closed_at', report.published_at, 'closed_by', report.published_by, 'notes', report.notes),
    'summary', totals, 'upcoming', upcoming, 'last_period', last_period);
end;
$$;

-- DT ve los correos de cuentas con perfil de aplicación. Aux solo nombres y
-- perfiles de participantes del folio editable y de su dashboard, sin emails.
create function public.user_directory()
returns table(id uuid, name text, role text, active boolean, email text)
language plpgsql stable security definer set search_path = '' as $$
declare caller_role text := private.current_role(); dashboard jsonb;
begin
  if caller_role is null then raise exception 'Perfil sin permiso para esta operación' using errcode = '42501'; end if;
  if caller_role = 'dt' then
    return query select p.id, p.name, p.role, p.active, u.email::text
      from public.profiles p join auth.users u on u.id = p.id order by p.name, p.id;
  else
    dashboard := public.dashboard_publication();
    return query select p.id, p.name, p.role, p.active, null::text from public.profiles p
      where p.id = auth.uid()
        or p.id::text in (dashboard->'folio'->>'opened_by', dashboard->'folio'->>'closed_by')
        or exists (select 1 from jsonb_array_elements(coalesce(dashboard->'upcoming','[]'::jsonb)) r(item) where r.item->>'user_id' = p.id::text)
        or exists (select 1 from public.folios f where f.status in ('abierta','reabierta') and (f.opened_by = p.id or f.closed_by = p.id))
        or exists (select 1 from public.medication_records r join public.folios f on f.id = r.folio_id
          where f.status in ('abierta','reabierta') and r.user_id = p.id)
      order by p.name, p.id;
  end if;
end;
$$;

revoke all on function public.dashboard_publication(), public.user_directory() from public, anon, authenticated;
grant execute on function public.dashboard_publication(), public.user_directory() to authenticated;
notify pgrst, 'reload schema';
commit;
