/* Estado compartido + acciones. Preparado para reemplazar por llamadas a una API REST. */
(function (FC) {
  const KEY = 'farmacontrol-urrutia-demo-v1';
  let S;
  try { S = JSON.parse(localStorage.getItem(KEY)); } catch (e) { S = null; }
  if (!S || S.version !== 1) S = FC.buildSeed();
  FC.state = () => S;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* almacenamiento local no disponible */ } };
  FC.session = { user: null };

  const byPeriod = (a, b) => (b.year * 12 + b.month) - (a.year * 12 + a.month);
  FC.revisions = () => [...S.revisions].sort(byPeriod);
  FC.rev = id => S.revisions.find(r => r.id === id);
  FC.isEditable = r => !!r && (r.status === 'abierta' || r.status === 'reabierta');
  FC.editableRevisions = () => FC.revisions().filter(FC.isEditable);
  FC.openRevision = () => FC.revisions().find(r => r.status === 'abierta') || null;
  FC.vigente = () => FC.revisions().find(r => r.status === 'cerrada') || null;
  FC.currentRevision = () => FC.openRevision() || FC.editableRevisions()[0] || null;
  FC.statusLabel = s => ({ abierta: 'Abierta', cerrada: 'Cerrada', reabierta: 'Reabierta' }[s]);
  FC.statusBadge = s => `<span class="status st-${s}">${FC.statusLabel(s)}</span>`;

  FC.enrich = rec => { const r = FC.rev(rec.revisionId); return { ...rec, cls: FC.classify(rec.exp, FC.refDateFor(r)), rev: r }; };
  FC.recordsOf = (revId, { includeAnnulled = false } = {}) =>
    S.records.filter(r => r.revisionId === revId && (includeAnnulled || r.status !== 'anulado')).map(FC.enrich);
  FC.summary = revId => {
    const recs = FC.recordsOf(revId);
    const by = Object.fromEntries(FC.CLASS_KEYS.map(k => [k, { count: 0, units: 0 }]));
    recs.forEach(r => { by[r.cls].count++; by[r.cls].units += r.qty; });
    const last = recs.reduce((m, r) => [m, r.updatedAt || '', r.createdAt].sort().pop(), (FC.rev(revId) || {}).openedAt || '');
    return { count: recs.length, distinct: new Set(recs.map(r => r.barcode)).size, units: recs.reduce((s, r) => s + r.qty, 0), by, last, annulled: S.records.filter(r => r.revisionId === revId && r.status === 'anulado').length };
  };

  const log = (action, revisionId, extra = {}) => S.audit.push({ id: FC.uid('aud'), at: FC.nowStamp(), userId: FC.session.user.id, action, revisionId, recordId: null, field: null, before: null, after: null, reason: '', ...extra });
  const guard = perm => { if (!FC.can(FC.session.user, perm)) throw new Error('Su perfil no tiene permiso para realizar esta acción.'); };
  const revisionOrThrow = id => { const revision = FC.rev(id); if (!revision) throw new Error('La revisión indicada no existe.'); return revision; };
  const recordOrThrow = id => { const record = S.records.find(r => r.id === id); if (!record) throw new Error('El registro indicado no existe.'); return record; };
  const recordInput = d => ({ barcode: String((d || {}).barcode ?? '').trim(), desc: String((d || {}).desc ?? '').trim(), lot: String((d || {}).lot ?? '').trim(), exp: String((d || {}).exp ?? ''), qtyRaw: String((d || {}).qty ?? (d || {}).qtyRaw ?? '').trim(), obs: String((d || {}).obs ?? '').trim() });
  const validRecord = (rev, d, { editingId = null, confirmDuplicate = false } = {}) => {
    const input = recordInput(d);
    const result = FC.validateRecord(input, { existing: S.records.filter(r => r.revisionId === rev.id), editingId, ref: FC.refDateFor(rev), revisionEditable: FC.isEditable(rev) });
    if (Object.keys(result.errors).length) throw new Error(result.errors._form || Object.values(result.errors)[0]);
    if (result.warnings.some(w => w.blocking) && !confirmDuplicate) throw new Error('Confirme explícitamente el posible duplicado antes de continuar.');
    return { barcode: input.barcode, desc: input.desc, lot: input.lot, exp: input.exp, qty: Number(input.qtyRaw), obs: input.obs };
  };

  FC.actions = {
    startRevision(month, year) {
      guard('revision.iniciar');
      if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(year) || year < 2000 || year > 2100) throw new Error('El mes y año de la revisión no son válidos.');
      const editable = FC.editableRevisions()[0];
      if (editable) throw new Error(`Ya existe una revisión ${FC.statusLabel(editable.status).toLowerCase()} (${FC.periodLabel(editable.month, editable.year)}). Finalícela antes de iniciar otra.`);
      if (S.revisions.some(r => r.month === month && r.year === year)) throw new Error(`Ya existe una revisión para ${FC.periodLabel(month, year)}. No se permiten revisiones duplicadas para el mismo mes y año.`);
      const r = { id: `rev-${year}-${FC.pad(month)}`, month, year, openedAt: FC.nowStamp(), closedAt: null, openedBy: FC.session.user.id, closedBy: null, status: 'abierta', reopenCount: 0, notes: '' };
      S.revisions.push(r); log('Apertura de revisión', r.id, { after: 'Abierta' }); save(); return r;
    },
    addRecord(revId, d, { confirmDuplicate = false } = {}) {
      guard('registro.crear');
      const r = revisionOrThrow(revId); if (!FC.isEditable(r)) throw new Error('La revisión no admite registros.');
      const data = validRecord(r, d, { confirmDuplicate });
      const rec = { id: FC.uid('rec'), revisionId: revId, ...data, userId: FC.session.user.id, createdAt: FC.nowStamp(), status: 'activo' };
      S.records.push(rec); log('Registro de medicamento', revId, { recordId: rec.id, after: `${rec.desc} · ${rec.lot} · ${rec.qty} u.` }); save(); return rec;
    },
    updateRecord(id, d, { confirmDuplicate = false } = {}) {
      guard('registro.editar');
      const rec = recordOrThrow(id); const r = revisionOrThrow(rec.revisionId);
      if (!FC.isEditable(r)) throw new Error('La revisión está cerrada. Solicite una reapertura controlada para modificarla.');
      const data = validRecord(r, d, { editingId: id, confirmDuplicate });
      const labels = { barcode: 'Código de barras', desc: 'Descripción', lot: 'Lote', exp: 'Vencimiento', qty: 'Cantidad', obs: 'Observaciones' };
      const changes = Object.keys(labels).filter(k => String(rec[k]) !== String(data[k]));
      changes.forEach(k => log('Modificación de medicamento', r.id, { recordId: id, field: labels[k], before: String(rec[k] || '—'), after: String(data[k] || '—') }));
      Object.assign(rec, data, { updatedAt: FC.nowStamp() }); save(); return changes.length;
    },
    annulRecord(id, reason) {
      guard('registro.editar');
      const rec = recordOrThrow(id); const r = revisionOrThrow(rec.revisionId);
      if (!FC.isEditable(r)) throw new Error('No se pueden anular registros de una revisión cerrada.');
      rec.status = 'anulado'; rec.updatedAt = FC.nowStamp();
      log('Anulación de registro', r.id, { recordId: id, before: 'Activo', after: 'Anulado', reason }); save();
    },
    saveNotes(revId, notes) {
      guard('registro.editar');
      const r = revisionOrThrow(revId); if (!FC.isEditable(r)) throw new Error('Revisión cerrada.');
      const value = FC.validateNotes(notes);
      if (r.notes !== value) { log('Modificación de observaciones', revId, { field: 'Observaciones', before: r.notes || '—', after: value || '—' }); r.notes = value; save(); }
    },
    closeRevision(revId) {
      guard('revision.cerrar');
      const r = revisionOrThrow(revId); if (!FC.isEditable(r)) throw new Error('La revisión ya está cerrada.');
      const before = FC.statusLabel(r.status);
      Object.assign(r, { status: 'cerrada', closedAt: FC.nowStamp(), closedBy: FC.session.user.id });
      log('Cierre de revisión', revId, { before, after: 'Cerrada' });
      S.notifications.push({ id: FC.uid('ntf'), revisionId: revId, at: r.closedAt, to: S.config.dtEmail, status: 'simulada', subject: `Revisión de vencimientos ${FC.periodLabel(r.month, r.year)} cerrada` });
      save(); return r;
    },
    reopenRevision(revId, reason) {
      guard('revision.reabrir');
      const r = revisionOrThrow(revId); if (r.status !== 'cerrada') throw new Error('Solo se pueden reabrir revisiones cerradas.');
      const editable = FC.editableRevisions().find(x => x.id !== revId);
      if (editable) throw new Error(`No se puede reabrir esta revisión mientras ${FC.periodLabel(editable.month, editable.year)} esté ${FC.statusLabel(editable.status).toLowerCase()}. Primero finalice la revisión en curso.`);
      if (!reason || reason.trim().length < 10) throw new Error('Indique un motivo de al menos 10 caracteres.');
      r.status = 'reabierta'; r.reopenCount++;
      log('Reapertura de revisión', revId, { before: 'Cerrada', after: 'Reabierta', reason: reason.trim() }); save();
    },
    setConfig(cfg) { guard('config.editar'); const data = FC.validateConfig(cfg); const before = S.config.dtEmail; Object.assign(S.config, data); if (before !== data.dtEmail) log('Modificación de configuración', null, { field: 'Correo Dirección Técnica', before, after: data.dtEmail }); save(); },
    resetDemo() { guard('config.editar'); S = FC.buildSeed(); save(); },
  };
})(window.FC);
