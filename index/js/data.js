/* Adaptadores Supabase al modelo de las vistas. Sin datos de demostración. */
(function (FC) {
  FC.USERS = [];
  FC.userName = id => (FC.USERS.find(u => u.id === id) || {}).name || 'Usuario registrado';
  FC.mapFolio = r => ({ id: r.id, month: r.month, year: r.year, status: r.status,
    openedAt: r.opened_at, openedBy: r.opened_by, closedAt: r.closed_at, closedBy: r.closed_by,
    reopenCount: r.reopen_count, notes: r.notes || '' });
  FC.mapRecord = r => ({ id: r.id, revisionId: r.folio_id, barcode: r.barcode,
    desc: r.description, lot: r.lot, exp: r.expiration_date, qty: r.quantity,
    obs: r.observations, userId: r.user_id, createdAt: r.created_at,
    updatedAt: r.updated_at, status: r.status, cls: r.classification });
  FC.mapAudit = e => {
    const labels = { barcode: 'Código de barras', description: 'Descripción', lot: 'Lote',
      expiration_date: 'Vencimiento', quantity: 'Cantidad', observations: 'Observaciones',
      notes: 'Observaciones generales', status: 'Estado', closed_at: 'Fecha de cierre',
      report_version: 'Versión publicada', reopen_count: 'Reaperturas', dt_email: 'Correo DT',
      duplicate_confirmed: 'Duplicado confirmado' };
    const before = e.before_data || {}, after = e.after_data || {};
    const fields = Object.keys(labels).filter(k => k in after && JSON.stringify(before[k]) !== JSON.stringify(after[k]));
    const describe = data => fields.filter(k => k in data).map(k => `${labels[k]}: ${
      k === 'closed_at' ? FC.fmtDateTime(data[k]) : k === 'expiration_date' ? FC.fmtDate(data[k]) :
      typeof data[k] === 'boolean' ? (data[k] ? 'Sí' : 'No') : data[k] ?? '—'}`).join(' · ');
    return { id: e.id, at: e.at, userId: e.user_id, action: e.action, revisionId: e.folio_id,
      recordId: e.record_id, reason: e.reason, field: fields.map(k => labels[k]).join(', '),
      before: describe(before), after: describe(after) };
  };
})(window.FC);
