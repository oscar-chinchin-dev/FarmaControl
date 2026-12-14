-- Handoff 10: ambos perfiles autorizados por el responsable funcional.
begin;
create or replace function public.close_folio(p_folio_id uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  f public.folios; conflict_code text; recipient_email text; report_version integer;
  closed_time timestamptz := now();
  ref date := (now() at time zone 'America/Santiago')::date;
begin
  if coalesce(private.current_role(), '') not in ('aux', 'dt') then
    raise exception 'Perfil sin permiso para esta operacion' using errcode = '42501';
  end if;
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

notify pgrst, 'reload schema';
commit;
