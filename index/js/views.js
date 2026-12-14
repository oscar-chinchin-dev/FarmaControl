/* Pantallas: Inicio, Revisión mensual, Registrar medicamento. */
(function (FC) {
  const { esc, num, fmtDate, fmtDateTime } = FC;
  FC.ui = { route: 'inicio', editing: null, target: null, form: null, errors: {}, warnings: [], dupOk: false, flash: null, histTab: 'revisiones', detailRev: null, reportRev: null, statsRev: null, audit: {}, histF: {} };
  FC.views = {};
  const header = (crumb, title, right = '') => `<header class="top"><div><div class="crumb">${crumb}</div><h1>${title}</h1></div><div class="summary">${right}</div></header>`;
  FC.header = header;

  const revInfo = (rev, sum) => `<dl class="info">
    <div><dt>Mes y año</dt><dd>${FC.periodLabel(rev.month, rev.year)}</dd></div>
    <div><dt>Estado</dt><dd>${FC.statusBadge(rev.status)}</dd></div>
    <div><dt>Fecha de apertura</dt><dd>${fmtDateTime(rev.openedAt)}</dd></div>
    <div><dt>Responsable</dt><dd>${esc(FC.userName(rev.openedBy))}</dd></div>
    <div><dt>Registros</dt><dd>${num(sum.count)}</dd></div>
    <div><dt>Unidades</dt><dd>${num(sum.units)}</dd></div>
    <div><dt>${rev.closedAt ? 'Fecha de cierre' : 'Última actualización'}</dt><dd>${fmtDateTime(rev.closedAt || sum.last)}</dd></div>
    <div><dt>Reaperturas</dt><dd>${rev.reopenCount}</dd></div>
    ${rev.notes ? `<div><dt>Observaciones</dt><dd>${esc(rev.notes)}</dd></div>` : ''}
  </dl>`;
  FC.revInfo = revInfo;

  /* ---------- Inicio ---------- */
  FC.views.inicio = () => {
    const cur = FC.currentRevision(); const vig = FC.vigente();
    const focus = cur || vig; const sum = focus ? (cur ? FC.summary(cur.id) : FC.reportSummary(vig.id)) : null;
    const u = FC.session.user;
    const unavailable = u.role === 'aux' && !FC.state().dashboard;
    const unknown = unavailable && !cur;
    const kpi = (label, value, note = '', cls = '') => `<div class="kpi ${cls}"><span class="k-label">${label}</span><span class="k-value">${value}</span><span class="k-note">${note}</span></div>`;
    const ctx = focus ? `${cur ? 'Revisión en curso' : 'Reporte vigente'} · ${FC.periodLabel(focus.month, focus.year)}` : unknown ? 'Resumen no disponible' : 'Sin revisiones';
    const upcoming = FC.dashboardRecords().sort((a, b) => a.exp.localeCompare(b.exp)).slice(0, 8);
    return header('FarmaControl / Inicio', `Hola, ${esc(u.name.split(' ').slice(-2).join(' '))}`, `<span class="pill">${FC.icon('info', 14)} Fecha: <b>${fmtDate(FC.today())}</b></span>`) +
    (u.role === 'aux' && !FC.state().dashboard ? FC.notice('warn', 'El resumen del reporte publicado no está disponible. Puede continuar trabajando en la revisión en curso.') : '') +
    `<section aria-label="Indicadores" class="kpis">
      ${kpi('Estado de la revisión', focus ? FC.statusLabel(focus.status) : unknown ? 'No disponible' : '—', ctx)}
      ${kpi('Registros informados', sum ? num(sum.count) : unknown ? '—' : 0, sum && sum.annulled ? `${sum.annulled} anulados no considerados` : 'Registros activos')}
      ${kpi('Medicamentos distintos', sum ? num(sum.distinct) : unknown ? '—' : 0, 'Códigos de barras únicos')}
      ${kpi('Unidades informadas', sum ? num(sum.units) : unknown ? '—' : 0, 'Total de la revisión')}
    </section>
    ${sum ? `<section class="card"><div class="card-body stack"><div class="inline" style="justify-content:space-between"><b>Distribución de vencimientos</b><span class="sub">${num(sum.count)} registros activos clasificados</span></div>${FC.semStrip(sum)}</div></section>` : ''}
    <div class="row">
      <section class="card" aria-labelledby="cur-t">
        <div class="card-head"><div><h2 id="cur-t">Revisión mensual en curso</h2><div class="sub">Trabajo actual del equipo de auxiliares</div></div>
          ${cur ? `<button class="btn primary" data-nav="revision">${FC.can(u, 'registro.editar') ? 'Continuar revisión' : 'Consultar revisión'}</button>` : ''}</div>
        <div class="card-body">${cur ? revInfo(cur, FC.summary(cur.id)) : `<div class="stack">${FC.notice('', 'No hay una revisión abierta. El reporte vigente corresponde a la última revisión cerrada.')}${FC.can(u, 'revision.iniciar') ? '<div><button class="btn primary" data-nav="revision">Iniciar revisión mensual</button></div>' : ''}</div>`}</div>
      </section>
      <section class="card" aria-labelledby="vig-t">
        <div class="card-head"><div><h2 id="vig-t">Reporte vigente <span class="vigente">Vigente</span></h2><div class="sub">Última revisión cerrada · información oficial</div></div>
          ${vig && FC.can(u, 'reportes.ver') ? `<button class="btn" data-act="open-report" data-id="${vig.id}">Ver reporte</button>` : ''}</div>
        <div class="card-body">${vig ? revInfo(vig, FC.reportSummary(vig.id)) : `<p class="sub">${unavailable ? 'El reporte publicado no se puede consultar en este momento.' : 'Aún no existen reportes publicados.'}</p>`}</div>
      </section>
    </div>
    <section class="card" aria-labelledby="up-t">
      <div class="card-head"><div><h2 id="up-t">Vencimientos más próximos</h2><div class="sub">${ctx} · ordenados por fecha de vencimiento</div></div></div>
      <div class="table-wrap"><table><thead><tr><th>Código</th><th>Descripción</th><th>Lote</th><th>Vencimiento</th><th>Tiempo restante</th><th class="num">Cantidad</th><th>Clasificación</th></tr></thead>
      <tbody>${upcoming.map(r => `<tr><td class="code">${esc(r.barcode)}</td><td class="med">${esc(r.desc)}</td><td class="code">${esc(r.lot)}</td><td class="nowrap">${fmtDate(r.exp)}</td><td class="sub nowrap">${FC.timeLeft(r.exp)}</td><td class="num">${num(r.qty)}</td><td>${FC.stamp(r.cls)}</td></tr>`).join('')}</tbody></table>
      ${upcoming.length ? '' : `<div class="empty">${unknown ? 'Resumen de vencimientos no disponible.' : 'Sin registros.'}</div>`}</div>
    </section>`;
  };

  /* ---------- Revisión mensual ---------- */
  FC.views.revision = () => {
    const u = FC.session.user;
    const editable = FC.editableRevisions();
    const open = FC.openRevision();
    let rev = FC.rev(FC.ui.target) ; if (!FC.isEditable(rev)) rev = FC.currentRevision();
    const nextP = (() => { const last = FC.revisions()[0] || FC.state().dashboard?.last_period; if (!last) { const [y, m] = FC.today().split('-').map(Number); return [m, y]; } return last.month === 12 ? [1, last.year + 1] : [last.month + 1, last.year]; })();
    const startCard = !editable.length && FC.can(u, 'revision.iniciar') ? `<section class="card" aria-labelledby="st-t"><div class="card-head"><h2 id="st-t">Iniciar revisión mensual</h2><span class="hint">Cada revisión es independiente y no sobrescribe las anteriores.</span></div>
      <form class="card-body" id="start-form" novalidate><div class="fgrid">
        <div class="field"><label for="st-m">Mes <span class="req">*</span></label><select id="st-m" name="month">${FC.MONTHS.map((m, i) => `<option value="${i + 1}" ${i + 1 === nextP[0] ? 'selected' : ''}>${m}</option>`).join('')}</select></div>
        <div class="field"><label for="st-y">Año <span class="req">*</span></label><input id="st-y" name="year" type="number" min="2000" max="2100" step="1" value="${Math.min(nextP[1], 2100)}" /></div>
        <div class="field span2"><span class="hint" style="margin-top:28px">Responsable: <b>${esc(u.name)}</b> · Apertura: ${fmtDate(FC.today())} (automático)</span></div>
      </div><div class="error" id="st-err" role="alert" hidden></div><div class="actions"><button class="btn primary" type="submit">${FC.icon('plus')} Iniciar revisión</button></div></form></section>` : '';
    if (!rev) return header('Revisión mensual', 'Revisión mensual') + (startCard || `<div class="card card-body">${FC.notice('', 'No hay revisiones abiertas. Solo el perfil Auxiliar de farmacia puede iniciar una revisión.')}</div>`);
    const sum = FC.summary(rev.id);
    const canClose = FC.can(u, 'revision.cerrar');
    const selector = editable.length > 1 ? `<label class="inline sub" for="rev-sel">Revisión editable <select id="rev-sel" data-act-change="target" style="width:auto">${editable.map(r => `<option value="${r.id}" ${r.id === rev.id ? 'selected' : ''}>${FC.periodLabel(r.month, r.year)} · ${FC.statusLabel(r.status)}</option>`).join('')}</select></label>` : '';
    return header('Gestión / Revisión mensual', `Revisión ${FC.periodLabel(rev.month, rev.year)}`, `${selector}${FC.statusBadge(rev.status)}`) +
    (rev.status === 'reabierta' ? FC.notice('warn', `Esta revisión fue <b>reabierta</b> (${rev.reopenCount} ${rev.reopenCount === 1 ? 'vez' : 'veces'}). Los cambios quedan en auditoría. El último reporte publicado se conserva hasta el nuevo cierre.`) : '') +
    `<section class="card" aria-labelledby="rv-t">
      <div class="card-head"><h2 id="rv-t">Datos de la revisión</h2>
        <div class="inline">${FC.can(u, 'registro.crear') ? `<button class="btn" data-nav="registrar">${FC.icon('scan')} Registrar medicamento</button>` : ''}
        ${canClose ? `<button class="btn primary" data-act="close-rev" data-id="${rev.id}">Cerrar revisión mensual</button>` : `<span class="sub inline">${FC.icon('lock', 14)} Solo lectura para su perfil</span>`}</div></div>
      <div class="card-body stack">${revInfo(rev, sum)}${FC.semStrip(sum)}
        ${FC.can(u, 'registro.editar') ? `<form id="notes-form" class="field" novalidate><label for="rv-notes">Observaciones generales</label><textarea id="rv-notes" name="notes" maxlength="500">${esc(rev.notes)}</textarea><div class="actions" style="margin-top:0"><button class="btn sm" type="submit">Guardar observaciones</button></div></form>` : ''}
      </div></section>
    <section class="card" aria-labelledby="rr-t"><div class="card-head"><div><h2 id="rr-t">Medicamentos registrados</h2><div class="sub">${sum.annulled ? `${sum.annulled} registro(s) anulado(s) excluidos · ver auditoría` : 'Registros activos de esta revisión'}</div></div></div>
      ${FC.recordsTable('tbl-rev', { getRecords: () => FC.recordsOf(rev.id), actions: true })}</section>` + startCard;
  };

  /* ---------- Registrar medicamento ---------- */
  FC.views.registrar = () => {
    const ui = FC.ui; const u = FC.session.user;
    const editable = FC.editableRevisions();
    let rev = FC.rev(ui.target); if (!FC.isEditable(rev)) rev = FC.currentRevision();
    if (!rev) return header('Gestión / Registrar medicamento', 'Registrar medicamento') + `<div class="card card-body stack">${FC.notice('err', 'No es posible registrar medicamentos: no existe una revisión abierta o reabierta.')}<div><button class="btn primary" data-nav="revision">Ir a Revisión mensual</button></div></div>`;
    const editing = ui.editing ? FC.state().records.find(r => r.id === ui.editing) : null;
    const f = ui.form || (editing ? { barcode: editing.barcode, desc: editing.desc, lot: editing.lot, exp: editing.exp, qtyRaw: String(editing.qty), obs: editing.obs } : { barcode: '', desc: '', lot: '', exp: '', qtyRaw: '', obs: '' });
    const e = ui.errors || {};
    const fld = (k, label, input, cls = '', hint = '') => `<div class="field ${cls}"><label for="f-${k}">${label}</label>${input}${hint ? `<span class="hint" id="h-${k}">${hint}</span>` : ''}<span class="error" id="e-${k}" ${e[k] ? '' : 'hidden'}>${esc(e[k] || '')}</span></div>`;
    const inv = k => `aria-invalid="${e[k] ? 'true' : 'false'}" aria-describedby="e-${k}${k === 'barcode' ? ' h-barcode' : ''}"`;
    const preview = f.exp && FC.isValidDate(f.exp) ? `${FC.stamp(FC.classify(f.exp, FC.refDateFor(rev)))} <span class="sub">${FC.timeLeft(f.exp)}</span>` : '<span class="sub">Se calcula al ingresar la fecha</span>';
    const recent = FC.recordsOf(rev.id).sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt)).slice(0, 6);
    const selector = editable.length > 1 && !editing ? `<label class="inline sub" for="reg-sel">Revisión destino <select id="reg-sel" data-act-change="target" style="width:auto">${editable.map(r => `<option value="${r.id}" ${r.id === rev.id ? 'selected' : ''}>${FC.periodLabel(r.month, r.year)} · ${FC.statusLabel(r.status)}</option>`).join('')}</select></label>` : '';
    return header('Gestión / Registrar medicamento', editing ? 'Editar registro' : 'Registrar medicamento', `${selector}<span class="pill green">Revisión <b>${FC.periodLabel(rev.month, rev.year)}</b></span>${FC.statusBadge(rev.status)}`) +
    (ui.flash ? FC.notice('ok', ui.flash) : '') +
    `<section class="card" aria-labelledby="fm-t">
      <div class="card-head"><h2 id="fm-t">${editing ? 'Modificar medicamento' : 'Datos del medicamento'}</h2><span class="hint">Los campos con <span class="req">*</span> son obligatorios · Usuario, fecha y clasificación se asignan automáticamente</span></div>
      <form id="rec-form" class="card-body" novalidate>
        ${e._form ? FC.notice('err', esc(e._form)) : ''}
        <div class="fgrid">
          ${fld('barcode', 'Código de barras <span class="req">*</span>', `<input id="f-barcode" name="barcode" class="mono" value="${esc(f.barcode)}" autocomplete="off" inputmode="numeric" maxlength="32" ${inv('barcode')} />`, 'span2 barcode', 'Escanee con el lector o digite y presione Enter. Se guarda como texto (conserva ceros iniciales).')}
          ${fld('desc', 'Descripción del medicamento <span class="req">*</span>', `<input id="f-desc" name="desc" value="${esc(f.desc)}" maxlength="120" ${inv('desc')} />`, 'span2', '<span id="cat-hint">Se autocompleta si el código existe en el catálogo publicado.</span>')}
          ${fld('lot', 'Lote <span class="req">*</span>', `<input id="f-lot" name="lot" class="mono" value="${esc(f.lot)}" maxlength="30" autocomplete="off" ${inv('lot')} />`)}
          ${fld('exp', 'Fecha de vencimiento <span class="req">*</span>', `<input id="f-exp" name="exp" type="date" value="${esc(f.exp)}" ${inv('exp')} />`)}
          ${fld('qty', 'Cantidad <span class="req">*</span>', `<input id="f-qty" name="qty" type="number" min="1" step="1" inputmode="numeric" value="${esc(f.qtyRaw)}" ${inv('qty')} />`)}
          <div class="field"><span style="font-size:13px;font-weight:500">Clasificación automática</span><div id="cls-preview" class="inline" style="min-height:38px" aria-live="polite">${preview}</div></div>
          ${fld('obs', 'Observaciones', `<textarea id="f-obs" name="obs" maxlength="300" ${inv('obs')}>${esc(f.obs)}</textarea>`, 'span4')}
        </div>
        <div class="stack" style="margin-top:14px">${(ui.warnings || []).map(w => FC.notice('warn', `${esc(w.text)}${w.blocking && !ui.dupOk ? `<div style="margin-top:8px"><button type="button" class="btn sm" data-act="dup-ok">Registrar de todas formas</button></div>` : ''}`)).join('')}</div>
        <div class="actions">
          ${editing ? '<button type="button" class="btn" data-act="cancel-edit">Cancelar edición</button>' : ''}
          <button type="button" class="btn" data-act="clear-form">Limpiar formulario</button>
          <button type="submit" class="btn primary">${editing ? 'Guardar cambios' : 'Registrar medicamento'}</button>
        </div>
      </form></section>
    <section class="card" aria-labelledby="lr-t"><div class="card-head"><h2 id="lr-t">Últimos movimientos de la revisión</h2><button class="btn sm" data-nav="revision">Ver todos</button></div>
      <div class="table-wrap"><table><thead><tr><th>Código</th><th>Descripción</th><th>Lote</th><th>Vence</th><th class="num">Cant.</th><th>Clasificación</th><th>Responsable</th><th>Registro</th></tr></thead>
      <tbody>${recent.map(r => `<tr><td class="code">${esc(r.barcode)}</td><td class="med">${esc(r.desc)}</td><td class="code">${esc(r.lot)}</td><td class="nowrap">${fmtDate(r.exp)}</td><td class="num">${num(r.qty)}</td><td>${FC.stamp(r.cls)}</td><td>${esc(FC.userName(r.userId))}</td><td class="sub nowrap">${fmtDateTime(r.updatedAt || r.createdAt)}</td></tr>`).join('')}</tbody></table></div></section>`;
  };
})(window.FC);
