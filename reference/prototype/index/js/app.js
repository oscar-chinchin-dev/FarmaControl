/* Controlador: sesión simulada, navegación, eventos y formularios. */
(function (FC) {
  const { esc, num } = FC;
  const root = document.getElementById('root');
  const ui = FC.ui;
  const user = () => FC.session.user;

  function loginView() {
    return `<div class="login"><main class="login-card" aria-labelledby="lg-t">
      <div class="brand" style="padding:0"><div class="brand-mark" aria-hidden="true">${pill()}</div><div><div class="brand-name">FarmaControl</div><div class="sub">Control de vencimientos · Farmacias Urrutia</div></div></div>
      <div><h1 id="lg-t" style="font-size:19px">Iniciar sesión</h1><p class="sub" style="margin:4px 0 0">Seleccione un usuario ficticio para la demostración.</p></div>
      ${FC.notice('warn', 'Inicio de sesión <b>simulado</b>. No constituye un mecanismo de autenticación seguro para producción.')}
      <div class="users">${FC.USERS.map(u => `<button class="user-opt" data-login="${u.id}"><span class="avatar" aria-hidden="true">${esc(u.name.replace('Q.F. ', '').split(' ').map(w => w[0]).join(''))}</span><span><span class="med">${esc(u.name)}</span><br><span class="sub">${esc(u.email)}</span></span><span class="role status ${u.role === 'dt' ? 'st-abierta' : 'st-cerrada'}">${FC.ROLES[u.role]}</span></button>`).join('')}</div>
    </main></div>`;
  }
  const pill = () => '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.5 20.5 3.5 13.5a4.95 4.95 0 1 1 7-7l7 7a4.95 4.95 0 1 1-7 7Z"/><path d="m8.5 8.5 7 7"/></svg>';

  function sidebar() {
    const u = user(); const cur = FC.currentRevision();
    return `<aside aria-label="Navegación principal">
      <div class="brand"><div class="brand-mark" aria-hidden="true">${pill()}</div><div><div class="brand-name">FarmaControl</div><div class="brand-sub">Control de vencimientos</div></div></div>
      <nav><div class="nav-label">Módulos</div><ul>${FC.ROUTES.map(r => {
        const ok = FC.can(u, r.perm);
        const badge = r.id === 'revision' && cur ? `<span class="count" title="Registros en la revisión en curso">${FC.summary(cur.id).count}</span>` : '';
        return `<li><a ${ok ? `data-nav="${r.id}" href="#${r.id}"` : 'aria-disabled="true" title="Sin permiso para su perfil"'} ${ui.route === r.id ? 'aria-current="page"' : ''}>${FC.icon(r.icon)}<span class="label-text">${r.label}</span>${ok ? badge : `<span class="lock">${FC.icon('lock', 13)}<span class="sr-only">(sin permiso)</span></span>`}</a></li>`;
      }).join('')}</ul></nav>
      <div class="side-foot"><div class="who"><strong>${esc(u.name)}</strong>${FC.ROLES[u.role]}</div><button class="btn sm" data-act="logout">${FC.icon('logout', 14)}<span class="label-text">Cerrar sesión</span></button></div>
    </aside>`;
  }

  FC.render = () => {
    if (!user()) { root.innerHTML = loginView(); return; }
    if (!FC.can(user(), FC.ROUTES.find(r => r.id === ui.route).perm)) ui.route = 'inicio';
    root.innerHTML = `<div class="app">${sidebar()}<main id="main" tabindex="-1">${FC.views[ui.route]()}</main></div>`;
  };
  const go = route => { ui.route = route; ui.flash = null; ui.errors = {}; ui.warnings = []; if (route !== 'registrar') { ui.editing = null; ui.form = null; } FC.render(); document.getElementById('main').focus({ preventScroll: true }); window.scrollTo(0, 0); };
  const refreshTable = id => { const el = document.getElementById(id + '-results'); if (el) el.innerHTML = FC.tableResults(id); };
  const safe = fn => { try { fn(); } catch (e) { FC.toast(e.message); } };

  /* ---------- Clicks ---------- */
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-login],[data-nav],[data-act],[data-sort],[data-page],[data-clear],[data-tab]');
    if (!t || t.disabled) return;
    if (t.dataset.login) { FC.session.user = FC.USERS.find(u => u.id === t.dataset.login); ui.route = 'inicio'; FC.render(); FC.toast(`Sesión iniciada como ${FC.ROLES[user().role]}`); return; }
    if (t.dataset.nav) { e.preventDefault(); go(t.dataset.nav); return; }
    if (t.dataset.sort) { const tb = FC.tables[t.dataset.tableId]; tb.sort = { key: t.dataset.sort, dir: tb.sort.key === t.dataset.sort ? -tb.sort.dir : 1 }; refreshTable(t.dataset.tableId); return; }
    if (t.dataset.page) { FC.tables[t.dataset.tableId].page = Number(t.dataset.page); refreshTable(t.dataset.tableId); return; }
    if (t.dataset.clear) { const id = t.dataset.clear; FC.tables[id].filters = {}; FC.tables[id].page = 1; FC.render(); return; }
    if (t.dataset.tab) { ui.histTab = t.dataset.tab; FC.render(); return; }
    const id = t.dataset.id;
    const A = {
      logout() { FC.session.user = null; ui.route = 'inicio'; FC.render(); },
      'edit-rec'() { const r = FC.state().records.find(x => x.id === id); ui.editing = id; ui.target = r.revisionId; ui.form = null; ui.errors = {}; ui.warnings = []; ui.dupOk = false; ui.flash = null; ui.route = 'registrar'; FC.render(); document.getElementById('f-barcode').focus(); },
      'cancel-edit'() { ui.editing = null; ui.form = null; go('revision'); },
      'clear-form'() { ui.form = null; ui.errors = {}; ui.warnings = []; ui.dupOk = false; ui.flash = null; if (ui.editing) ui.form = { barcode: '', desc: '', lot: '', exp: '', qtyRaw: '', obs: '' }; FC.render(); document.getElementById('f-barcode').focus(); },
      'dup-ok'() { ui.dupOk = true; document.getElementById('rec-form').requestSubmit(); },
      'annul-rec'() {
        const r = FC.state().records.find(x => x.id === id);
        FC.openModal('Anular registro', `<p style="margin:0">Se anulará <b>${esc(r.desc)}</b> · lote <span class="code">${esc(r.lot)}</span> (${num(r.qty)} u.). El registro no se elimina: queda trazado en auditoría y se excluye de los totales.</p>
          <div class="field"><label for="an-r">Motivo <span class="req">*</span></label><textarea id="an-r" name="reason" maxlength="300" required></textarea></div>`,
          { submitLabel: 'Anular registro', danger: true, onSubmit: f => { const reason = f.reason.value.trim(); if (reason.length < 5) throw new Error('Indique el motivo de la anulación (mínimo 5 caracteres).'); FC.actions.annulRecord(id, reason); FC.render(); FC.toast('Registro anulado y trazado en auditoría.'); } });
      },
      'close-rev'() {
        const r = FC.rev(id); const s = FC.summary(id);
        FC.openModal('Cerrar revisión mensual', `<dl class="info" style="grid-template-columns:repeat(3,1fr)"><div><dt>Revisión</dt><dd>${FC.periodLabel(r.month, r.year)}</dd></div><div><dt>Registros</dt><dd>${num(s.count)}</dd></div><div><dt>Unidades</dt><dd>${num(s.units)}</dd></div></dl>
          ${FC.semStrip(s)}
          ${FC.notice('warn', 'Al cerrar, la revisión quedará <b>bloqueada para edición directa</b>. Cualquier corrección posterior requerirá una reapertura autorizada por Dirección Técnica, con motivo obligatorio.')}
          ${FC.notice('', `Se generará el reporte consolidado, pasará a ser el <b>reporte vigente</b> y se notificará a Dirección Técnica (<span class="code">${esc(FC.state().config.dtEmail)}</span>). <b>Envío simulado.</b>`)}
          <label class="check"><input type="checkbox" name="ok" /> Confirmo que la revisión está completa y deseo cerrarla.</label>`,
          { submitLabel: 'Cerrar revisión', onSubmit: f => {
            if (!f.ok.checked) throw new Error('Debe confirmar el cierre marcando la casilla.');
            const closed = FC.actions.closeRevision(id); ui.target = null; FC.render();
            setTimeout(() => FC.openModal('Revisión cerrada', `${FC.notice('ok', `La revisión ${FC.periodLabel(closed.month, closed.year)} fue cerrada el ${FC.fmtDateTime(closed.closedAt)} por ${esc(user().name)}.`)}${FC.emailPreview(closed, FC.state().notifications.slice(-1)[0])}`), 0);
          } });
      },
      'reopen-rev'() {
        const r = FC.rev(id);
        FC.openModal(`Reabrir revisión ${FC.periodLabel(r.month, r.year)}`, `${FC.notice('warn', 'La reapertura permite modificar una revisión cerrada. Se registrará en auditoría el usuario, fecha y hora, motivo, estado anterior y estado nuevo. Mientras esté reabierta, el reporte vigente pasará a ser la revisión cerrada anterior.')}
          <div class="field"><label for="ro-r">Motivo de la reapertura <span class="req">*</span></label><textarea id="ro-r" name="reason" maxlength="300"></textarea><span class="hint">Mínimo 10 caracteres.</span></div>
          <label class="check"><input type="checkbox" name="ok" /> Autorizo la reapertura controlada de esta revisión.</label>`,
          { submitLabel: 'Reabrir revisión', danger: true, onSubmit: f => { if (!f.ok.checked) throw new Error('Debe confirmar la acción.'); FC.actions.reopenRevision(id, f.reason.value); FC.render(); FC.toast('Revisión reabierta. Evento registrado en auditoría.'); } });
      },
      'detail-rev'() { ui.detailRev = ui.detailRev === id ? null : id; FC.render(); const d = document.getElementById('det-t'); d && d.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
      'audit-rev'() { ui.histTab = 'auditoria'; ui.audit = { rev: id }; FC.render(); },
      'export-rev'() { safe(() => { if (!FC.can(user(), 'exportar')) throw new Error('Sin permiso para exportar.'); FC.exportXlsx(FC.rev(id), FC.recordsOf(id).sort((a, b) => a.exp.localeCompare(b.exp))); }); },
      'export-filtered'() { safe(() => { const rows = FC.tableRows(t.dataset.tableId); if (!rows.length) throw new Error('No hay resultados para exportar.'); FC.exportXlsx(FC.rev(id), rows, 'filtrado'); }); },
      'open-report'() { ui.reportRev = id; if (FC.can(user(), 'reportes.ver')) go('reportes'); },
      'hist-clear'() { ui.histF = {}; FC.render(); },
      'audit-clear'() { ui.audit = {}; FC.render(); },
      'reset-demo'() { FC.openModal('Restablecer datos de demostración', '<p style="margin:0">Se descartarán todos los cambios realizados en esta sesión de demostración.</p>', { submitLabel: 'Restablecer', danger: true, onSubmit: () => { FC.actions.resetDemo(); FC.tables = {}; Object.assign(ui, { target: null, detailRev: null, reportRev: null, statsRev: null, audit: {}, histF: {} }); FC.render(); FC.toast('Datos de demostración restablecidos.'); } }); },
    };
    if (A[t.dataset.act]) A[t.dataset.act]();
  });

  /* ---------- Filtros y selectores ---------- */
  const onFilter = e => {
    const el = e.target;
    const box = el.closest('[data-table]');
    if (box && el.dataset.f) {
      const tb = FC.tables[box.dataset.table];
      // input already applied this value; a following change must not replace a clicked button.
      if ((tb.filters[el.dataset.f] || '') === el.value) return;
      tb.filters[el.dataset.f] = el.value; tb.page = 1; refreshTable(box.dataset.table); return;
    }
    if (e.type !== 'change') return;
    if (el.dataset.h) { ui.histF[el.dataset.h] = el.value; FC.render(); document.getElementById(el.id).focus(); return; }
    if (el.dataset.a) { ui.audit[el.dataset.a] = el.value; FC.render(); document.getElementById(el.id).focus(); return; }
    const c = el.dataset.actChange;
    if (c === 'target') { ui.target = el.value; ui.form = null; ui.errors = {}; ui.warnings = []; FC.render(); }
    if (c === 'report') { ui.reportRev = el.value; FC.render(); }
    if (c === 'stats') { ui.statsRev = el.value; FC.render(); }
  };
  document.addEventListener('input', onFilter);
  document.addEventListener('change', onFilter);

  /* ---------- Formulario de registro: lector de código y vista previa ---------- */
  const readForm = f => ({ barcode: f.barcode.value.trim(), desc: f.desc.value.trim(), lot: f.lot.value.trim(), exp: f.exp.value, qtyRaw: f.qty.value.trim(), obs: f.obs.value.trim() });
  document.addEventListener('input', e => {
    const f = e.target.form; if (!f || f.id !== 'rec-form') return;
    ui.form = readForm(f);
    if (e.target.name === 'exp') {
      const rev = FC.rev(ui.editing ? FC.state().records.find(r => r.id === ui.editing).revisionId : (FC.isEditable(FC.rev(ui.target)) ? ui.target : FC.currentRevision().id));
      document.getElementById('cls-preview').innerHTML = FC.isValidDate(f.exp.value) ? `${FC.stamp(FC.classify(f.exp.value, FC.refDateFor(rev)))} <span class="sub">${FC.timeLeft(f.exp.value)}</span>` : '<span class="sub">Fecha incompleta o no válida</span>';
    }
    if (['barcode', 'lot', 'exp'].includes(e.target.name)) ui.dupOk = false;
  });
  document.addEventListener('keydown', e => {
    if (e.target.id !== 'f-barcode' || e.key !== 'Enter') return;
    if (e.isComposing || e.keyCode === 229) return;
    e.preventDefault();
    const f = e.target.form; const code = f.barcode.value.trim();
    const hit = FC.catalogLookup(code);
    const hint = document.getElementById('cat-hint');
    if (hit && !f.desc.value.trim()) { f.desc.value = hit; hint.textContent = 'Descripción obtenida del catálogo local de demostración. Verifique antes de registrar.'; f.lot.focus(); }
    else { hint.textContent = hit ? 'Código encontrado en el catálogo local de demostración.' : 'Código no encontrado en el catálogo local: ingrese la descripción manualmente.'; (f.desc.value.trim() ? f.lot : f.desc).focus(); }
    ui.form = readForm(f);
  });

  /* ---------- Envío de formularios ---------- */
  document.addEventListener('submit', e => {
    const f = e.target;
    if (f.id === 'rec-form') { e.preventDefault(); submitRecord(f); }
    if (f.id === 'start-form') {
      e.preventDefault();
      try { const r = FC.actions.startRevision(Number(f.month.value), Number(f.year.value)); ui.target = r.id; FC.render(); FC.toast(`Revisión ${FC.periodLabel(r.month, r.year)} iniciada.`); }
      catch (err) { const el = document.getElementById('st-err'); el.textContent = err.message; el.hidden = false; }
    }
    if (f.id === 'notes-form') { e.preventDefault(); const rev = FC.currentRevision(); safe(() => { FC.actions.saveNotes(FC.isEditable(FC.rev(ui.target)) ? ui.target : rev.id, f.notes.value.trim()); FC.toast('Observaciones guardadas.'); FC.render(); }); }
    if (f.id === 'cfg-form') {
      e.preventDefault(); const v = f.dtEmail.value.trim(); const err = document.getElementById('cfg-err');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) { err.textContent = 'Ingrese un correo electrónico válido.'; err.hidden = false; f.dtEmail.setAttribute('aria-invalid', 'true'); f.dtEmail.focus(); return; }
      FC.actions.setConfig({ dtEmail: v }); FC.render(); FC.toast('Configuración guardada.');
    }
  });

  function submitRecord(f) {
    const data = readForm(f); ui.form = data;
    const editingRec = ui.editing ? FC.state().records.find(r => r.id === ui.editing) : null;
    const rev = editingRec ? FC.rev(editingRec.revisionId) : (FC.isEditable(FC.rev(ui.target)) ? FC.rev(ui.target) : FC.currentRevision());
    const { errors, warnings } = FC.validateRecord(data, { existing: FC.state().records.filter(r => r.revisionId === (rev && rev.id)), editingId: ui.editing, ref: FC.refDateFor(rev), revisionEditable: FC.isEditable(rev) });
    ui.errors = errors; ui.warnings = warnings; ui.flash = null;
    if (Object.keys(errors).length) { FC.render(); const first = document.querySelector('#rec-form [aria-invalid="true"]'); (first || document.getElementById('f-barcode')).focus(); return; }
    if (warnings.some(w => w.blocking) && !ui.dupOk) { FC.render(); document.querySelector('[data-act="dup-ok"]').focus(); return; }
    const payload = { barcode: data.barcode, desc: data.desc, lot: data.lot, exp: data.exp, qty: Number(data.qtyRaw), obs: data.obs };
    const note = warnings.length ? ` Advertencias registradas: ${warnings.map(w => ({ vencido: 'vencido', fuera: 'fuera de horizonte', duplicado: 'posible duplicado confirmado' }[w.type])).join(', ')}.` : '';
    try {
      if (editingRec) {
          const n = FC.actions.updateRecord(editingRec.id, payload, { confirmDuplicate: ui.dupOk });
        ui.editing = null; ui.form = null; ui.warnings = []; ui.dupOk = false;
        go('revision'); FC.toast(n ? `Cambios guardados (${n} campo${n > 1 ? 's' : ''}) y trazados en auditoría.` : 'Sin cambios.');
        return;
      }
      FC.actions.addRecord(rev.id, payload, { confirmDuplicate: ui.dupOk });
      const cls = FC.CLASSES[FC.classify(payload.exp, FC.refDateFor(rev))].label;
      ui.form = null; ui.warnings = []; ui.dupOk = false;
      ui.flash = `Medicamento registrado: <b>${esc(payload.desc)}</b> · lote ${esc(payload.lot)} · ${num(payload.qty)} u. · clasificación <b>${cls}</b>.${esc(note)}`;
      FC.render(); document.getElementById('f-barcode').focus();
    } catch (err) { ui.errors = { _form: err.message }; FC.render(); }
  }

  FC.render();
})(window.FC);
