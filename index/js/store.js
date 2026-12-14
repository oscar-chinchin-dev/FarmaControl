/* Datos de negocio en memoria; Supabase es la única persistencia. */
(function (FC) {
  const empty = () => ({ revisions: [], records: [], reports: [], audit: [], notifications: [],
    catalog: [], dashboard: null, config: { dtEmail: '' } });
  let S = empty(), api, generation = 0;
  FC.session = { user: null };
  FC.state = () => S;
  FC.clearSession = () => { generation++; S = empty(); FC.USERS = []; FC.session.user = null; FC.needsRefresh = false; };
  FC.connect = async () => { api = (await import('./supabase-client.js')).supabase; return api; };
  FC.errorMessage = error => {
    if (error?.code === 'PGRST202') return 'La operación no está disponible. Contacte al administrador.';
    if (error?.code === '23505') return 'Ya existe un folio para ese período o una revisión editable. Actualice los datos.';
    if (error?.code === '42501') return 'Su perfil no tiene permiso para realizar esta operación.';
    if (error?.code === '23514' || error?.code === '23502') return 'Revise los campos obligatorios y sus límites.';
    if (/fetch|network/i.test(error?.message || '')) return 'No se pudo conectar. Revise su conexión e intente nuevamente.';
    return error?.message || 'No se pudo completar la operación.';
  };
  const unwrap = ({ data, error }) => { if (error) throw new Error(FC.errorMessage(error)); return data; };
  const rows = async (table, order = 'id') => {
    const result = [];
    for (let offset = 0; ; offset += 500) {
      let query = api.from(table).select('*').order(order);
      if (order === 'at') query = query.order('id');
      const page = unwrap(await query.range(offset, offset + 499));
      result.push(...page);
      if (page.length < 500) return result;
    }
  };
  const rpc = async (name, params) => unwrap(await api.rpc(name, params));
  const optionalRpc = async name => {
    const result = await api.rpc(name);
    if (result.error?.code === 'PGRST202') return null;
    return unwrap(result);
  };
  FC.refresh = async () => {
    if (!FC.session.user) return;
    const currentGeneration = generation;
    const profile = unwrap(await api.from('profiles').select('*').eq('id', FC.session.user.id).maybeSingle());
    if (!profile?.active || !['aux', 'dt'].includes(profile.role)) {
      FC.clearSession(); throw new Error('Su cuenta no tiene un perfil autorizado activo.');
    }
    const dt = profile.role === 'dt';
    const [folios, records, catalog, config, reports, audit, notifications, directory, dashboard] = await Promise.all([
      rows('folios'), rows('medication_records'), rows('medications', 'barcode'), rows('app_config'),
      dt ? rows('published_reports', 'folio_id') : [], dt ? rows('audit_events', 'at') : [],
      optionalRpc('notification_status'), optionalRpc('user_directory'), optionalRpc('dashboard_publication'),
    ]);
    const users = directory || (dt ? await rows('profiles') : [profile]);
    if (generation !== currentGeneration) return;
    FC.USERS = users.map(p => ({ ...p, email: p.email || (p.id === profile.id ? FC.session.user.email : '') }));
    FC.session.user = { ...FC.session.user, name: profile.name, role: profile.role };
    S = {
      revisions: folios.map(FC.mapFolio), records: records.map(FC.mapRecord), catalog,
      reports: reports.map(r => ({ ...r, records: r.records.map(FC.mapRecord) })),
      config: { dtEmail: config[0]?.dt_email || '' }, dashboard,
      audit: audit.map(FC.mapAudit),
      notifications: (notifications || (dt ? await rows('notifications', 'at') : [])).map(n => ({ id: n.id, revisionId: n.folio_id, at: n.at,
        to: n.recipient, subject: n.subject, status: n.status, version: n.report_version,
        enabled: n.delivery_enabled, attempts: n.attempts, attemptedAt: n.attempted_at,
        error: n.last_error, actualTo: n.delivery_recipient })),
    };
    FC.needsRefresh = false;
  };
  // Alias de acceso a las cuentas Auth existentes; no contienen contraseñas ni conceden permisos.
  const loginAccounts = Object.freeze({ auxiliar: 'auxiliar@farmacontrol.example', quimico: 'dt@farmacontrol.example' });
  FC.signIn = async (username, password) => {
    const alias = String(username).trim().toLowerCase();
    const email = Object.hasOwn(loginAccounts, alias) ? loginAccounts[alias] : null;
    if (!email) throw new Error('Usuario o contraseña incorrectos.');
    const { data, error } = await api.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.code === 'invalid_credentials' ? 'Usuario o contraseña incorrectos.' : FC.errorMessage(error));
    try { await FC.loadSession(data.session); }
    catch (err) { await api.auth.signOut({ scope: 'local' }); FC.clearSession(); throw err; }
  };
  FC.loadSession = async session => {
    FC.clearSession();
    if (!session?.user) return;
    FC.session.user = { id: session.user.id, email: session.user.email };
    try { await FC.refresh(); } catch (e) { FC.clearSession(); throw e; }
  };
  FC.signOut = async () => { unwrap(await api.auth.signOut({ scope: 'local' })); FC.clearSession(); };
  const byPeriod = (a, b) => (b.year * 12 + b.month) - (a.year * 12 + a.month);
  FC.revisions = () => [...S.revisions].sort(byPeriod);
  FC.rev = id => S.revisions.find(r => r.id === id);
  FC.isEditable = r => !!r && ['abierta', 'reabierta'].includes(r.status);
  FC.editableRevisions = () => FC.revisions().filter(FC.isEditable);
  FC.openRevision = () => FC.revisions().find(r => r.status === 'abierta') || null;
  FC.currentRevision = () => FC.editableRevisions()[0] || null;
  FC.statusLabel = s => ({ abierta: 'Abierta', cerrada: 'Cerrada', reabierta: 'Reabierta' }[s] || s);
  FC.statusBadge = s => `<span class="status st-${s}">${FC.statusLabel(s)}</span>`;
  FC.catalogLookup = code => S.catalog.find(m => m.barcode === code)?.description || null;
  FC.report = id => S.reports.find(r => r.folio_id === id);
  FC.publishedRevision = id => {
    const report = FC.report(id), folio = FC.rev(id);
    return report && folio ? { ...folio, status: 'cerrada', closedAt: report.published_at,
      closedBy: report.published_by, notes: report.notes, referenceDate: report.reference_date, published: true } : null;
  };
  FC.publishedRevisions = () => FC.revisions().map(r => FC.publishedRevision(r.id)).filter(Boolean);
  FC.vigente = () => FC.publishedRevisions()[0] || (S.dashboard?.folio ?
    { ...FC.mapFolio(S.dashboard.folio), published: true } : null);
  FC.enrich = rec => ({ ...rec, cls: FC.classify(rec.exp, FC.refDateFor(FC.rev(rec.revisionId))), rev: FC.rev(rec.revisionId) });
  FC.recordsOf = (id, { includeAnnulled = false } = {}) => S.records
    .filter(r => r.revisionId === id && (includeAnnulled || r.status !== 'anulado')).map(FC.enrich);
  FC.reportRecords = id => (FC.report(id)?.records || []).map(r => ({ ...r, rev: FC.publishedRevision(id) }));
  const summarize = (recs, last = '', annulled = 0) => {
    const by = Object.fromEntries(FC.CLASS_KEYS.map(k => [k, { count: 0, units: 0 }]));
    recs.forEach(r => { by[r.cls].count++; by[r.cls].units += r.qty; });
    return { count: recs.length, distinct: new Set(recs.map(r => r.barcode)).size,
      units: recs.reduce((n, r) => n + r.qty, 0), by, last, annulled };
  };
  FC.summary = id => summarize(FC.recordsOf(id), FC.rev(id)?.closedAt || FC.rev(id)?.openedAt || '',
    S.records.filter(r => r.revisionId === id && r.status === 'anulado').length);
  FC.reportSummary = id => FC.report(id) ? summarize(FC.reportRecords(id), FC.report(id).published_at) :
    (S.dashboard?.folio?.id === id ? S.dashboard.summary : summarize([]));
  FC.dashboardRecords = () => FC.currentRevision() ? FC.recordsOf(FC.currentRevision().id) :
    FC.session.user.role === 'dt' ? FC.reportRecords(FC.vigente()?.id) : (S.dashboard?.upcoming || []).map(FC.mapRecord);
  const mutate = async (name, params) => {
    if (FC.needsRefresh) throw new Error('Actualice los datos antes de continuar.');
    let result;
    try { result = await rpc(name, params); }
    catch (e) {
      if (/conectar|conexión|fetch|network/i.test(e.message)) {
        FC.needsRefresh = true;
        throw new Error('No se recibió confirmación del servidor. Actualice los datos antes de repetir la operación.');
      }
      throw e;
    }
    try { await FC.refresh(); }
    catch { FC.needsRefresh = true; throw new Error('La operación fue confirmada, pero no se pudo actualizar la vista. Pulse Actualizar datos antes de continuar; no repita el envío.'); }
    return result;
  };
  const recordParams = (folioId, d, id, options = {}) => ({ p_folio_id: folioId,
    p_barcode: d.barcode, p_description: d.desc, p_lot: d.lot, p_expiration_date: d.exp,
    p_quantity: d.qty, p_observations: d.obs || '', p_record_id: id,
    p_confirm_duplicate: !!options.confirmDuplicate });
  FC.notificationLabel = n => ({ no_enviada: n?.enabled ? 'Pendiente' : 'Histórica · envío deshabilitado', enviando: 'En proceso · no repetir', enviada: 'Aceptada por Brevo', fallida: 'Fallida', incierta: 'Resultado incierto · revisar Brevo' }[n?.status] || 'Sin estado disponible');
  FC.canRetryNotification = n => n?.enabled && FC.rev(n.revisionId)?.status === 'cerrada' &&
    FC.report(n.revisionId)?.version === n.version && ['no_enviada', 'fallida'].includes(n.status) &&
    n.attempts < 3 && (!n.attemptedAt || Date.now() - Date.parse(n.attemptedAt) >= 60000);
  FC.sendNotification = async id => {
    let result;
    try {
      const response = await api.functions.invoke('send-notification', { body: { notification_id: id } });
      result = response.error ? { error: 'No se confirmó el envío. Actualice el estado antes de reintentar.' } : response.data;
    } catch { result = { error: 'No se confirmó el envío. Actualice el estado antes de reintentar.' }; }
    try { await FC.refresh(); } catch { FC.needsRefresh = true; }
    return result;
  };
  FC.actions = {
    async startRevision(month, year) { const id = await mutate('start_folio', { p_month: month, p_year: year }); return FC.rev(id); },
    async addRecord(id, d, options) { return mutate('save_record', recordParams(id, d, null, options)); },
    async updateRecord(id, d, options) {
      const rec = S.records.find(r => r.id === id);
      if (!rec) throw new Error('Registro inexistente. Actualice los datos.');
      return mutate('save_record', recordParams(rec.revisionId, d, id, options));
    },
    async annulRecord(id, reason) { return mutate('annul_record', { p_record_id: id, p_reason: reason }); },
    async saveNotes(id, notes) { return mutate('save_folio_notes', { p_folio_id: id, p_notes: FC.validateNotes(notes) }); },
    async closeRevision(id) {
      const version = await mutate('close_folio', { p_folio_id: id });
      const n = S.notifications.find(n => n.revisionId === id && n.version === version && n.enabled);
      if (!n) return { error: 'Envío pendiente de habilitación; el cierre y el reporte están guardados.' };
      return FC.sendNotification(n.id);
    },
    async retryNotification(id) {
      const n = S.notifications.find(n => n.id === id);
      if (!FC.canRetryNotification(n)) throw new Error('Reintento no disponible. Actualice el estado; se requieren 60 segundos entre intentos.');
      return FC.sendNotification(id);
    },
    async reopenRevision(id, reason) { return mutate('reopen_folio', { p_folio_id: id, p_reason: reason }); },
    async setConfig(cfg) { return mutate('set_dt_email', { p_email: FC.validateConfig(cfg).dtEmail }); },
  };
})(window.FC);
