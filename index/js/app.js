/* Controlador asíncrono: Auth real y operaciones confirmadas por Supabase. */
(function (FC) {
  const { esc, num } = FC, ui = FC.ui;
  const root = document.getElementById('root');
  const user = () => FC.session.user;
  const pill = () => '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><path d="M10.5 20.5 3.5 13.5a4.95 4.95 0 1 1 7-7l7 7a4.95 4.95 0 1 1-7 7Z"/><path d="m8.5 8.5 7 7"/></svg>';
  let ready = false, connected = false;
  const disabled = new WeakMap();
  FC.applyBusy = () => {
    document.querySelectorAll('button,input,select,textarea').forEach(el => {
      if (FC.busy) { if (!disabled.has(el)) disabled.set(el, el.disabled); el.disabled = true; }
      else if (disabled.has(el)) { el.disabled = disabled.get(el); disabled.delete(el); }
    });
    root.setAttribute('aria-busy', String(!!FC.busy));
    document.getElementById('operation-status')?.remove();
    if (FC.busy) root.insertAdjacentHTML('afterbegin', '<div id="operation-status" class="operation-status" role="status">Procesando…</div>');
  };
  FC.perform = async fn => {
    if (FC.busy) throw new Error('Espere a que termine la operación en curso.');
    FC.busy = true; FC.applyBusy();
    try { return await fn(); } finally { FC.busy = false; FC.applyBusy(); }
  };
  const showError = e => { ui.error = FC.errorMessage(e); FC.render(); FC.toast(ui.error); };
  function loginView() {
    return `<div class="login"><main class="login-card" aria-labelledby="lg-t">
      <div class="brand" style="padding:0"><div class="brand-mark" aria-hidden="true">${pill()}</div><div><div class="brand-name">FarmaControl</div><div class="sub">Control de vencimientos · Farmacias Urrutia</div></div></div>
      <div><h1 id="lg-t" style="font-size:19px">Iniciar sesión</h1><p class="sub">Ingrese con su cuenta autorizada.</p></div>
      <form id="login-form" class="stack">
        <div class="field"><label for="login-username">Usuario</label><input id="login-username" name="username" type="text" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="32" required ${ready ? '' : 'disabled'} /></div>
        <div class="field"><label for="login-password">Contraseña</label><input id="login-password" name="password" type="password" autocomplete="current-password" required ${ready ? '' : 'disabled'} /></div>
        ${ui.error ? FC.notice('err', esc(ui.error)) : ''}
        <button class="btn primary" type="submit" ${ready ? '' : 'disabled'}>Iniciar sesión</button>
        ${ready ? '' : `<p role="status">${ui.error ? 'Conexión no disponible.' : 'Conectando…'}</p><button class="btn" type="button" data-act="retry">Reintentar conexión</button>`}
      </form></main></div>`;
  }
  function sidebar() {
    const u = user(), cur = FC.currentRevision();
    return `<aside aria-label="Navegación principal"><div class="brand"><div class="brand-mark" aria-hidden="true">${pill()}</div><div><div class="brand-name">FarmaControl</div><div class="brand-sub">Control de vencimientos</div></div></div>
      <nav><div class="nav-label">Módulos</div><ul>${FC.ROUTES.map(r => {
        const ok = FC.can(u, r.perm);
        return `<li><a ${ok ? `data-nav="${r.id}" href="#${r.id}"` : 'aria-disabled="true" title="Sin permiso para su perfil"'} ${ui.route === r.id ? 'aria-current="page"' : ''}>${FC.icon(r.icon)}<span class="label-text">${r.label}</span>${ok && r.id === 'revision' && cur ? `<span class="count">${FC.summary(cur.id).count}</span>` : ''}${ok ? '' : `<span class="lock">${FC.icon('lock', 13)}<span class="sr-only">(sin permiso)</span></span>`}</a></li>`;
      }).join('')}</ul></nav><div class="side-foot"><div class="who"><strong>${esc(u.name)}</strong>${FC.ROLES[u.role]}</div>
      <button class="btn sm" data-act="refresh">Actualizar datos</button><button class="btn sm" data-act="logout">${FC.icon('logout', 14)} Cerrar sesión</button></div></aside>`;
  }
  FC.render = () => {
    if (!user()?.role) root.innerHTML = loginView();
    else {
      if (!FC.can(user(), FC.ROUTES.find(r => r.id === ui.route)?.perm)) ui.route = 'inicio';
      root.innerHTML = `<div class="app">${sidebar()}<main id="main" tabindex="-1">${ui.error ? FC.notice('err', esc(ui.error)) : ''}${FC.needsRefresh ? FC.notice('warn', 'Actualice los datos antes de continuar.') : FC.views[ui.route]()}</main></div>`;
    }
    FC.applyBusy();
  };
  const resetUI = () => { FC.tables = {}; Object.assign(ui, { route: 'inicio', target: null, editing: null, form: null, errors: {}, warnings: [], error: '', flash: null, detailRev: null, reportRev: null, statsRev: null, audit: {}, histF: {} }); };
  const go = route => {
    if (!FC.can(user(), FC.ROUTES.find(r => r.id === route)?.perm)) throw new Error('Sin permiso para este módulo.');
    ui.route = route; ui.flash = null; ui.errors = {}; ui.warnings = []; ui.error = '';
    if (route !== 'registrar') { ui.editing = null; ui.form = null; }
    FC.render(); document.getElementById('main')?.focus({ preventScroll: true }); window.scrollTo(0, 0);
  };
  const refreshTable = id => { const el = document.getElementById(id + '-results'); if (el) el.innerHTML = FC.tableResults(id); };
  document.addEventListener('click', async e => {
    const t = e.target.closest('[data-nav],[data-act],[data-sort],[data-page],[data-clear],[data-tab]');
    if (!t || t.disabled || FC.busy) return;
    try {
      if (t.dataset.nav) { e.preventDefault(); await FC.perform(async () => { await FC.refresh(); go(t.dataset.nav); }); return; }
      if (t.dataset.sort) { const tb = FC.tables[t.dataset.tableId]; tb.sort = { key: t.dataset.sort, dir: tb.sort.key === t.dataset.sort ? -tb.sort.dir : 1 }; refreshTable(t.dataset.tableId); return; }
      if (t.dataset.page) { FC.tables[t.dataset.tableId].page = Number(t.dataset.page); refreshTable(t.dataset.tableId); return; }
      if (t.dataset.clear) { FC.tables[t.dataset.clear].filters = {}; FC.tables[t.dataset.clear].page = 1; FC.render(); return; }
      if (t.dataset.tab) { ui.histTab = t.dataset.tab; FC.render(); return; }
      const id = t.dataset.id;
      const actions = {
        retry: () => location.reload(),
        async logout() { await FC.perform(async () => { await FC.signOut(); resetUI(); FC.render(); }); },
        async refresh() { await FC.perform(async () => { await FC.refresh(); ui.error = ''; FC.render(); }); },
        'edit-rec'() {
          const rec = FC.state().records.find(r => r.id === id);
          if (!rec || !FC.can(user(), 'registro.editar')) throw new Error('Registro no editable.');
          Object.assign(ui, { editing: id, target: rec.revisionId, form: null, errors: {}, warnings: [], dupOk: false, flash: null, route: 'registrar' });
          FC.render(); document.getElementById('f-barcode').focus();
        },
        'cancel-edit'() { ui.editing = null; ui.form = null; go('revision'); },
        'clear-form'() { ui.form = ui.editing ? { barcode: '', desc: '', lot: '', exp: '', qtyRaw: '', obs: '' } : null; ui.errors = {}; ui.warnings = []; ui.dupOk = false; ui.flash = null; FC.render(); document.getElementById('f-barcode').focus(); },
        'dup-ok'() { ui.dupOk = true; document.getElementById('rec-form').requestSubmit(); },
        'annul-rec'() {
          const r = FC.state().records.find(x => x.id === id);
          FC.openModal('Anular registro', `<p>Se anulará <b>${esc(r.desc)}</b> · lote ${esc(r.lot)} (${num(r.qty)} u.). El registro se conserva en auditoría.</p><div class="field"><label for="an-r">Motivo</label><textarea id="an-r" name="reason" maxlength="300" required></textarea></div>`,
            { submitLabel: 'Anular registro', danger: true, onSubmit: async f => { const reason = f.reason.value.trim(); if (reason.length < 5) throw new Error('Indique un motivo de al menos 5 caracteres.'); await FC.actions.annulRecord(id, reason); FC.render(); FC.toast('Registro anulado y trazado en auditoría.'); } });
        },
        async 'retry-notification'() {
          const result = await FC.perform(() => FC.actions.retryNotification(id));
          FC.render(); FC.toast(result?.error || (result?.status === 'enviada' ? 'Correo aceptado por Brevo.' : 'Consulte el estado del envío.'));
        },
        'close-rev'() {
          const r = FC.rev(id), s = FC.summary(id);
          FC.openModal('Cerrar revisión mensual', `<p>Revisión ${FC.periodLabel(r.month, r.year)} · ${num(s.count)} registros · ${num(s.units)} unidades.</p>${FC.semStrip(s)}${FC.notice('warn', 'La revisión quedará bloqueada para edición. Una corrección posterior requiere reapertura de Dirección Técnica.')}${FC.notice('', 'Se publicará el reporte y se intentará enviar el aviso mediante la configuración autorizada del servidor. En modo prueba se usa exclusivamente el correo del desarrollador.')}<label class="check"><input name="ok" type="checkbox" /> Confirmo que la revisión está completa y deseo cerrarla.</label>`,
            { submitLabel: 'Cerrar revisión', onSubmit: async f => { if (!f.ok.checked) throw new Error('Debe confirmar el cierre marcando la casilla.'); const delivery = await FC.actions.closeRevision(id); ui.target = null; FC.render(); FC.toast('Revisión cerrada y reporte publicado. ' + (delivery?.error || (delivery?.status === 'enviada' ? 'Correo aceptado por Brevo.' : 'Consulte el estado de la notificación.'))); } });
        },
        'reopen-rev'() {
          const r = FC.rev(id);
          FC.openModal(`Reabrir revisión ${FC.periodLabel(r.month, r.year)}`, `${FC.notice('warn', 'El último reporte publicado se conserva hasta el nuevo cierre. La reapertura y su motivo quedarán en auditoría.')}<div class="field"><label for="ro-r">Motivo de la reapertura</label><textarea id="ro-r" name="reason" maxlength="300"></textarea><span class="hint">Mínimo 10 caracteres.</span></div><label class="check"><input name="ok" type="checkbox" /> Autorizo la reapertura controlada de esta revisión.</label>`,
            { submitLabel: 'Reabrir revisión', danger: true, onSubmit: async f => { if (!f.ok.checked) throw new Error('Debe confirmar la acción.'); await FC.actions.reopenRevision(id, f.reason.value.trim()); FC.render(); FC.toast('Revisión reabierta. El reporte publicado se conserva.'); } });
        },
        'detail-rev'() { ui.detailRev = ui.detailRev === id ? null : id; FC.render(); document.getElementById('det-t')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
        'audit-rev'() { ui.histTab = 'auditoria'; ui.audit = { rev: id }; FC.render(); },
        'export-rev'() { if (!FC.can(user(), 'exportar')) throw new Error('Sin permiso para exportar.'); const rev = FC.publishedRevision(id); if (!rev) throw new Error('El folio aún no tiene un reporte publicado.'); FC.exportXlsx(rev, FC.reportRecords(id).sort((a, b) => a.exp.localeCompare(b.exp))); },
        'export-filtered'() { if (!FC.can(user(), 'exportar')) throw new Error('Sin permiso para exportar.'); const rows = FC.tableRows(t.dataset.tableId); if (!rows.length) throw new Error('No hay resultados para exportar.'); FC.exportXlsx(FC.publishedRevision(id), rows, 'filtrado'); },
        'open-report'() { ui.reportRev = id; go('reportes'); },
        'hist-clear'() { ui.histF = {}; FC.render(); },
        'audit-clear'() { ui.audit = {}; FC.render(); },
      };
      if (actions[t.dataset.act]) await actions[t.dataset.act]();
    } catch (err) { showError(err); }
  });
  const onFilter = e => {
    if (FC.busy) return;
    const el = e.target, box = el.closest('[data-table]');
    if (box && el.dataset.f) {
      const tb = FC.tables[box.dataset.table];
      if ((tb.filters[el.dataset.f] || '') === el.value) return;
      tb.filters[el.dataset.f] = el.value; tb.page = 1; refreshTable(box.dataset.table); return;
    }
    if (e.type !== 'change') return;
    if (el.dataset.h) { ui.histF[el.dataset.h] = el.value; FC.render(); document.getElementById(el.id)?.focus(); return; }
    if (el.dataset.a) { ui.audit[el.dataset.a] = el.value; FC.render(); document.getElementById(el.id)?.focus(); return; }
    if (el.dataset.actChange === 'report') ui.reportRev = el.value;
    if (el.dataset.actChange === 'stats') ui.statsRev = el.value;
    if (el.dataset.actChange === 'target') { ui.target = el.value; ui.form = null; ui.errors = {}; }
    if (el.dataset.actChange) FC.render();
  };
  document.addEventListener('input', onFilter); document.addEventListener('change', onFilter);
  const readForm = f => ({ barcode: f.barcode.value.trim(), desc: f.desc.value.trim(), lot: f.lot.value.trim(), exp: f.exp.value, qtyRaw: f.qty.value.trim(), obs: f.obs.value.trim() });
  document.addEventListener('input', e => {
    const f = e.target.form; if (f?.id !== 'rec-form') return;
    ui.form = readForm(f);
    if (['barcode', 'lot', 'exp'].includes(e.target.name)) ui.dupOk = false;
    if (e.target.name === 'exp') document.getElementById('cls-preview').innerHTML = FC.isValidDate(f.exp.value) ? `${FC.stamp(FC.classify(f.exp.value))} <span class="sub">${FC.timeLeft(f.exp.value)}</span>` : 'Fecha incompleta o no válida';
  });
  document.addEventListener('keydown', e => {
    if (e.target.id !== 'f-barcode' || e.key !== 'Enter' || e.isComposing || FC.busy) return;
    e.preventDefault(); const f = e.target.form, hit = FC.catalogLookup(f.barcode.value.trim());
    if (hit && !f.desc.value.trim()) f.desc.value = hit;
    document.getElementById('cat-hint').textContent = hit ? 'Código encontrado en el catálogo publicado. Verifique la descripción.' : 'Código no encontrado: ingrese la descripción manualmente.';
    (f.desc.value.trim() ? f.lot : f.desc).focus(); ui.form = readForm(f);
  });
  document.addEventListener('submit', async e => {
    const f = e.target;
    if (!['login-form', 'rec-form', 'start-form', 'notes-form', 'cfg-form'].includes(f.id)) return;
    e.preventDefault(); if (FC.busy) return;
    ui.error = '';
    try {
      if (f.id === 'login-form') {
        const username = f.username.value.trim(), password = f.password.value;
        await FC.perform(async () => { await FC.signIn(username, password); resetUI(); FC.render(); }); return;
      }
      if (f.id === 'rec-form') { await submitRecord(f); return; }
      await FC.perform(async () => {
        if (f.id === 'start-form') { const r = await FC.actions.startRevision(Number(f.month.value), Number(f.year.value)); ui.target = r.id; FC.render(); FC.toast('Revisión iniciada.'); }
        if (f.id === 'notes-form') { await FC.actions.saveNotes(FC.currentRevision().id, f.notes.value.trim()); FC.render(); FC.toast('Observaciones guardadas.'); }
        if (f.id === 'cfg-form') { await FC.actions.setConfig({ dtEmail: f.dtEmail.value.trim() }); FC.render(); FC.toast('Configuración guardada.'); }
      });
    } catch (err) { showError(err); }
  });
  async function submitRecord(f) {
    const data = readForm(f); ui.form = data;
    const editingRec = ui.editing ? FC.state().records.find(r => r.id === ui.editing) : null;
    const rev = editingRec ? FC.rev(editingRec.revisionId) : FC.currentRevision();
    const { errors, warnings } = FC.validateRecord(data, { existing: FC.state().records.filter(r => r.revisionId === rev?.id), editingId: ui.editing, ref: FC.refDateFor(rev), revisionEditable: FC.isEditable(rev) });
    ui.errors = errors; ui.warnings = warnings; ui.flash = null;
    if (Object.keys(errors).length) { FC.render(); document.querySelector('#rec-form [aria-invalid="true"]')?.focus(); return; }
    if (warnings.some(w => w.blocking) && !ui.dupOk) { FC.render(); document.querySelector('[data-act="dup-ok"]').focus(); return; }
    const payload = { ...data, qty: Number(data.qtyRaw) };
    try {
      await FC.perform(async () => {
        if (editingRec) await FC.actions.updateRecord(editingRec.id, payload, { confirmDuplicate: ui.dupOk });
        else await FC.actions.addRecord(rev.id, payload, { confirmDuplicate: ui.dupOk });
        ui.editing = null; ui.form = null; ui.warnings = []; ui.dupOk = false;
        if (editingRec) { go('revision'); FC.toast('Cambios guardados y trazados en auditoría.'); }
        else { ui.flash = `Medicamento registrado: <b>${esc(payload.desc)}</b> · lote ${esc(payload.lot)} · ${num(payload.qty)} u.`; FC.render(); document.getElementById('f-barcode')?.focus(); }
      });
    } catch (err) { ui.errors = { _form: FC.errorMessage(err) }; FC.render(); }
  }
  async function boot() {
    FC.render();
    try {
      const api = await FC.connect();
      connected = true;
      const { data, error } = await api.auth.getSession(); if (error) throw error;
      await FC.loadSession(data.session); ready = true; FC.render();
      api.auth.onAuthStateChange((event, session) => {
        // No consultas SDK dentro del callback: evitar bloqueo del mutex Auth.
        if (event === 'SIGNED_OUT') { FC.clearSession(); resetUI(); document.getElementById('modal-root').innerHTML = ''; FC.render(); }
        else if (event === 'SIGNED_IN' && session?.user.id !== user()?.id) setTimeout(async () => {
          if (FC.busy) return;
          try { await FC.perform(async () => { await FC.loadSession(session); resetUI(); FC.render(); }); } catch (e) { showError(e); }
        }, 0);
      });
    } catch (e) { ready = connected; FC.clearSession(); showError(e); }
  }
  boot();
})(window.FC);
