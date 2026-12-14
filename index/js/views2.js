/* Pantallas: Historial (+ auditoría), Reportes, Estadísticas, Usuarios, Configuración. */
(function (FC) {
  const { esc, num, fmtDate, fmtDateTime, header } = FC;
  const opt = (val, lab, cur) => `<option value="${esc(val)}" ${String(cur ?? '') === String(val) ? 'selected' : ''}>${esc(lab)}</option>`;
  const revOptions = (cur, list = FC.revisions()) => list.map(r => opt(r.id, `${FC.periodLabel(r.month, r.year)} · ${FC.statusLabel(r.status)}${FC.vigente() && FC.vigente().id === r.id ? ' · Vigente' : ''}`, cur)).join('');

  /* ---------- Historial ---------- */
  FC.views.historial = () => {
    const ui = FC.ui; const u = FC.session.user;
    const tabs = `<div class="tabs" role="tablist">
      <button role="tab" aria-selected="${ui.histTab === 'revisiones'}" data-tab="revisiones">Revisiones</button>
      <button role="tab" aria-selected="${ui.histTab === 'auditoria'}" data-tab="auditoria">Historial de modificaciones</button></div>`;
    return header('Gestión / Historial de revisiones', 'Historial de revisiones') + tabs + (ui.histTab === 'auditoria' ? auditView() : revisionsView(u));
  };

  function revisionsView(u) {
    const f = FC.ui.histF; const vig = FC.vigente();
    const all = FC.revisions();
    const list = all.filter(r => (!f.year || r.year == f.year) && (!f.month || r.month == f.month) && (!f.status || r.status === f.status) && (!f.user || r.openedBy === f.user));
    const years = [...new Set(all.map(r => r.year))];
    const resp = [...new Set(all.map(r => r.openedBy))];
    const rows = list.map(r => {
      const s = FC.summary(r.id); const isV = vig && vig.id === r.id;
      return `<tr class="${isV ? 'is-vigente' : ''}">
        <td><div class="med">${FC.periodLabel(r.month, r.year)} ${isV ? '<span class="vigente">Vigente</span>' : ''}</div></td>
        <td class="nowrap sub">${fmtDateTime(r.openedAt)}</td><td class="nowrap sub">${fmtDateTime(r.closedAt)}</td>
        <td>${esc(FC.userName(r.openedBy))}</td><td>${FC.statusBadge(r.status)}</td>
        <td class="num">${num(s.count)}</td><td class="num">${num(s.units)}</td><td class="num">${r.reopenCount}</td>
        <td><div class="inline">
          <button class="btn sm" data-act="detail-rev" data-id="${r.id}" aria-pressed="${FC.ui.detailRev === r.id}">Detalle</button>
          ${FC.can(u, 'exportar') && FC.report(r.id) ? `<button class="btn sm" data-act="export-rev" data-id="${r.id}">${FC.icon('download', 14)} Excel</button>` : ''}
          <button class="btn sm" data-act="audit-rev" data-id="${r.id}">Modificaciones</button>
          ${r.status === 'cerrada' && FC.can(u, 'revision.reabrir') ? `<button class="btn sm danger" data-act="reopen-rev" data-id="${r.id}">Reabrir</button>` : ''}
        </div></td></tr>`;
    }).join('');
    const det = FC.rev(FC.ui.detailRev);
    return `<section class="card" aria-label="Revisiones mensuales">
      <div class="filters" data-hist style="grid-template-columns:repeat(4,minmax(0,1fr)) auto">
        <div class="field"><label for="hf-y">Año</label><select id="hf-y" data-h="year"><option value="">Todos</option>${years.map(y => opt(y, y, f.year)).join('')}</select></div>
        <div class="field"><label for="hf-m">Mes</label><select id="hf-m" data-h="month"><option value="">Todos</option>${FC.MONTHS.map((m, i) => opt(i + 1, m, f.month)).join('')}</select></div>
        <div class="field"><label for="hf-s">Estado</label><select id="hf-s" data-h="status"><option value="">Todos</option>${['abierta', 'reabierta', 'cerrada'].map(s => opt(s, FC.statusLabel(s), f.status)).join('')}</select></div>
        <div class="field"><label for="hf-u">Responsable</label><select id="hf-u" data-h="user"><option value="">Todos</option>${resp.map(x => opt(x, FC.userName(x), f.user)).join('')}</select></div>
        <button class="btn ghost" data-act="hist-clear">Limpiar</button>
      </div>
      <div class="table-wrap"><table style="min-width:980px"><thead><tr><th>Mes y año</th><th>Apertura</th><th>Cierre</th><th>Responsable</th><th>Estado</th><th class="num">Registros</th><th class="num">Unidades</th><th class="num">Reaperturas</th><th>Acciones</th></tr></thead><tbody>${rows}</tbody></table>
      ${list.length ? '' : '<div class="empty">No hay revisiones con esos filtros.</div>'}</div>
      <div class="table-foot"><span><b>${list.length}</b> revisiones</span><span class="sub">Las revisiones se conservan de forma independiente; ninguna se elimina.</span></div></section>
    ${det ? `<section class="card" aria-labelledby="det-t"><div class="card-head"><div><h2 id="det-t">Detalle · ${FC.periodLabel(det.month, det.year)}</h2><div class="sub">${det.status === 'cerrada' ? 'Revisión cerrada · solo lectura' : 'Revisión en edición · los cambios se realizan desde Revisión mensual'}</div></div><button class="btn sm ghost" data-act="detail-rev" data-id="${det.id}">Ocultar</button></div>
      <div class="card-body stack">${FC.revInfo(det, FC.summary(det.id))}${FC.semStrip(FC.summary(det.id))}</div>
      ${FC.recordsTable('tbl-det-' + det.id, { getRecords: () => FC.recordsOf(det.id), actions: false })}</section>` : ''}`;
  }

  function auditView() {
    const a = FC.ui.audit; const S = FC.state();
    const actions = [...new Set(S.audit.map(e => e.action))].sort();
    const list = [...S.audit].reverse().filter(e => (!a.rev || e.revisionId === a.rev) && (!a.action || e.action === a.action) && (!a.user || e.userId === a.user));
    const recDesc = id => { const r = S.records.find(x => x.id === id); return r ? `${esc(r.desc)}<div class="sub code">${esc(r.lot)}</div>` : '—'; };
    return `<section class="card" aria-label="Historial de modificaciones">
      <div class="card-head"><div><h2>Historial de modificaciones</h2><div class="sub">Registro de auditoría de solo lectura · no editable desde la interfaz</div></div></div>
      <div class="filters" data-audit style="grid-template-columns:repeat(3,minmax(0,1fr)) auto">
        <div class="field"><label for="af-r">Revisión</label><select id="af-r" data-a="rev"><option value="">Todas</option>${revOptions(a.rev)}</select></div>
        <div class="field"><label for="af-t">Tipo de acción</label><select id="af-t" data-a="action"><option value="">Todas</option>${actions.map(x => opt(x, x, a.action)).join('')}</select></div>
        <div class="field"><label for="af-u">Usuario</label><select id="af-u" data-a="user"><option value="">Todos</option>${FC.USERS.map(x => opt(x.id, x.name, a.user)).join('')}</select></div>
        <button class="btn ghost" data-act="audit-clear">Limpiar</button>
      </div>
      <div class="table-wrap"><table style="min-width:1100px"><thead><tr><th>Fecha y hora</th><th>Usuario</th><th>Acción</th><th>Revisión</th><th>Registro afectado</th><th>Campo</th><th>Valor anterior → nuevo</th><th>Motivo</th></tr></thead>
      <tbody>${list.map(e => { const r = FC.rev(e.revisionId); return `<tr>
        <td class="nowrap sub">${fmtDateTime(e.at)}</td><td class="nowrap">${esc(FC.userName(e.userId))}</td><td class="nowrap med">${esc(e.action)}</td>
        <td class="nowrap">${r ? FC.periodLabel(r.month, r.year) : '—'}</td><td>${e.recordId ? recDesc(e.recordId) : '—'}</td><td>${esc(e.field || '—')}</td>
        <td class="diff">${e.before ? `<del>${esc(e.before)}</del> → ` : ''}${e.after ? `<ins>${esc(e.after)}</ins>` : '—'}</td><td class="sub">${esc(e.reason || '—')}</td></tr>`; }).join('')}</tbody></table>
      ${list.length ? '' : '<div class="empty">Sin eventos.</div>'}</div>
      <div class="table-foot"><span><b>${list.length}</b> eventos</span><span class="sub">Operaciones confirmadas por la base de datos.</span></div></section>`;
  }

  /* ---------- Reportes ---------- */
  FC.views.reportes = () => {
    const vig = FC.vigente();
    const rev = FC.publishedRevision(FC.ui.reportRev) || vig;
    if (!rev) return header('Reportes', 'Reportes de vencimientos') + '<div class="card empty">Aún no hay reportes publicados. Se publicarán al cerrar una revisión.</div>';
    const S = FC.state(); const sum = FC.reportSummary(rev.id);
    const tid = 'tbl-rep-' + rev.id;
    const ntfs = [...S.notifications].reverse();
    const ntf = ntfs.find(n => n.revisionId === rev.id);
    const canExp = FC.can(FC.session.user, 'exportar');
    return header('Gestión / Reportes', 'Reportes de vencimientos', `<label class="inline sub" for="rep-sel">Revisión <select id="rep-sel" data-act-change="report" style="width:auto">${revOptions(rev.id, FC.publishedRevisions())}</select></label>`) +
    (FC.rev(rev.id)?.status === 'reabierta' ? FC.notice('warn', 'Folio reabierto: se muestra el último reporte publicado. Las modificaciones pendientes se publicarán al cerrar nuevamente.') : '') +
    (vig && rev.id === vig.id ? FC.notice('ok', `Consultando el <b>reporte vigente</b>: última revisión cerrada (${FC.periodLabel(rev.month, rev.year)}).`)
      : rev.status === 'cerrada' ? FC.notice('', `Reporte histórico de ${FC.periodLabel(rev.month, rev.year)}. ${vig ? `<button class="btn sm" data-act="open-report" data-id="${vig.id}">Ir al vigente</button>` : ''}`)
      : FC.notice('warn', `La revisión ${FC.periodLabel(rev.month, rev.year)} está <b>${FC.statusLabel(rev.status).toLowerCase()}</b>: la información puede cambiar hasta su cierre.`)) +
    `<section class="card" aria-labelledby="rp-t">
      <div class="card-head"><div><h2 id="rp-t">Medicamentos informados · ${FC.periodLabel(rev.month, rev.year)}</h2><div class="sub">${num(sum.count)} registros · ${num(sum.distinct)} medicamentos distintos · ${num(sum.units)} unidades</div></div>
        ${canExp ? `<div class="inline"><button class="btn" data-act="export-filtered" data-table-id="${tid}" data-id="${rev.id}">${FC.icon('download')} Exportar filtrados (.xlsx)</button><button class="btn primary" data-act="export-rev" data-id="${rev.id}">${FC.icon('download')} Exportar revisión completa (.xlsx)</button></div>` : ''}</div>
      <div class="card-body stack">${FC.semStrip(sum)}<p class="hint" style="margin:0">Clasificación al ${fmtDate(rev.referenceDate || FC.refDateFor(rev))}. Los ajustes realizados en Excel no modifican los registros históricos del sistema.</p></div>
      ${FC.recordsTable(tid, { getRecords: () => FC.reportRecords(rev.id), actions: false })}</section>
    <div class="row">
      <section class="card" aria-labelledby="em-t" style="flex:2 1 520px"><div class="card-head"><div><h2 id="em-t">Vista previa del correo a Dirección Técnica</h2><div class="sub">Se genera automáticamente al cerrar la revisión</div></div></div>
        <div class="card-body">${rev.status === 'cerrada' ? FC.emailPreview(rev, ntf) : FC.notice('', 'El correo se generará cuando la revisión sea cerrada.')}</div></section>
      <section class="card" aria-labelledby="nt-t" style="flex:1 1 300px"><div class="card-head"><h2 id="nt-t">Notificaciones</h2></div>
        <div class="card-body stack">${FC.notice('warn', 'Aceptada por Brevo indica admisión del envío; la recepción se confirma manualmente. Hasta 3 intentos con 60 segundos de espera. Un resultado incierto requiere revisar Brevo.')}
        <ul class="plain" style="list-style:none;padding:0">${ntfs.map(n => { const r = FC.rev(n.revisionId); return `<li class="inline" style="justify-content:space-between;border-bottom:1px solid var(--line);padding-bottom:8px">
          <div><div class="med">${esc(n.subject)}</div><div class="sub">${fmtDateTime(n.at)} · ${esc(n.actualTo || n.to)}${n.error ? ` · ${esc(n.error)}` : ''}</div></div>
          <div class="inline"><span class="pill warn">${esc(FC.notificationLabel(n))} · versión ${n.version}</span>${FC.canRetryNotification(n) ? `<button class="btn sm" data-act="retry-notification" data-id="${n.id}">Reintentar envío</button>` : ''}<button class="btn sm" data-act="open-report" data-id="${r.id}">Ver</button></div></li>`; }).join('')}</ul></div></section>
    </div>`;
  };

  /* ---------- Estadísticas ---------- */
  FC.views.estadisticas = () => {
    const rev = FC.rev(FC.ui.statsRev) || FC.currentRevision() || FC.vigente();
    if (!rev) return header('Estadísticas', 'Estadísticas') + '<div class="card empty">Aún no hay revisiones para analizar.</div>';
    const sum = FC.summary(rev.id); const recs = FC.recordsOf(rev.id);
    const maxC = Math.max(1, ...FC.CLASS_KEYS.map(k => sum.by[k].count));
    const fills = { vencido: 'var(--ink)', mes: 'var(--crit)', critico: 'var(--crit)', precaucion: 'var(--caut)', preventivo: 'var(--prev)', fuera: 'var(--line)' };
    const dist = FC.CLASS_KEYS.map(k => `<div class="hbar"><span>${FC.stamp(k)}</span><div class="track" role="img" aria-label="${FC.CLASSES[k].label}: ${sum.by[k].count} registros"><div class="fill" style="width:${sum.by[k].count / maxC * 100}%;background:${fills[k]}"></div></div><span class="num">${sum.by[k].count}</span></div>`).join('');
    const byMonth = {}; recs.forEach(r => { const k = r.exp.slice(0, 7); byMonth[k] = (byMonth[k] || 0) + r.qty; });
    const mk = Object.keys(byMonth).sort(); const maxM = Math.max(1, ...Object.values(byMonth));
    const vbars = (keys, vals, max, label, color = () => 'var(--primary)') => `<div class="vbars" role="img" aria-label="${label}">${keys.map((k, i) => `<div class="vbar"><span class="v">${num(vals[i])}</span><div class="bar" style="height:${vals[i] / max * 85}%;background:${color(k)}"></div></div>`).join('')}</div>`;
    const monthColor = k => fills[FC.classify(k + '-15', FC.refDateFor(rev))] || 'var(--primary)';
    const revs = FC.revisions().reverse(); const rs = revs.map(r => FC.summary(r.id));
    const W = 520, H = 180, pad = 32, maxR = Math.max(1, ...rs.map(s => s.count));
    const pts = rs.map((s, i) => [pad + i * ((W - pad * 2) / Math.max(1, rs.length - 1)), H - pad - s.count / maxR * (H - pad * 2)]);
    const line = `<svg class="line" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Evolución de registros por revisión">
      <line x1="${pad}" y1="${H - pad}" x2="${W - pad}" y2="${H - pad}" stroke="var(--line)"/>
      <polyline fill="none" stroke="var(--primary)" stroke-width="2.5" points="${pts.map(p => p.join(',')).join(' ')}"/>
      ${pts.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="var(--surface)" stroke="var(--primary)" stroke-width="2"/><text x="${p[0]}" y="${p[1] - 10}" text-anchor="middle" style="fill:var(--ink);font-weight:600">${rs[i].count}</text><text x="${p[0]}" y="${H - 12}" text-anchor="middle">${FC.MONTHS_SHORT[revs[i].month - 1]} ${revs[i].year}</text>`).join('')}</svg>`;
    const top = recs.filter(r => r.cls !== 'fuera').sort((a, b) => a.exp.localeCompare(b.exp)).slice(0, 8);
    return header('Gestión / Estadísticas', 'Estadísticas de vencimientos', `<label class="inline sub" for="st-sel">Revisión <select id="st-sel" data-act-change="stats" style="width:auto">${revOptions(rev.id)}</select></label>`) +
    `<div class="row">
      <section class="card"><div class="card-head"><h2>Distribución por clasificación</h2><span class="sub">${FC.periodLabel(rev.month, rev.year)} · registros</span></div><div class="card-body hbars">${dist}</div></section>
      <section class="card"><div class="card-head"><h2>Unidades por mes de vencimiento</h2><span class="sub">${FC.periodLabel(rev.month, rev.year)}</span></div><div class="card-body">${vbars(mk, mk.map(k => byMonth[k]), maxM, 'Unidades por mes de vencimiento', monthColor)}<div class="vlabels">${mk.map(k => `<span>${FC.monthKeyLabel(k)}</span>`).join('')}</div></div></section>
    </div>
    <div class="row">
      <section class="card"><div class="card-head"><h2>Evolución de registros entre revisiones</h2></div><div class="card-body">${line}</div></section>
      <section class="card"><div class="card-head"><h2>Unidades informadas por revisión</h2></div><div class="card-body">${vbars(revs.map(r => r.id), rs.map(s => s.units), Math.max(1, ...rs.map(s => s.units)), 'Unidades por revisión')}<div class="vlabels">${revs.map(r => `<span>${FC.MONTHS_SHORT[r.month - 1]} ${r.year}</span>`).join('')}</div></div></section>
    </div>
    <section class="card"><div class="card-head"><h2>Medicamentos con vencimientos más próximos</h2></div><div class="table-wrap"><table><thead><tr><th>Descripción</th><th>Lote</th><th>Vencimiento</th><th>Tiempo restante</th><th class="num">Cantidad</th><th>Clasificación</th></tr></thead>
      <tbody>${top.map(r => `<tr><td class="med">${esc(r.desc)}</td><td class="code">${esc(r.lot)}</td><td>${fmtDate(r.exp)}</td><td class="sub">${FC.timeLeft(r.exp)}</td><td class="num">${num(r.qty)}</td><td>${FC.stamp(r.cls)}</td></tr>`).join('')}</tbody></table></div></section>`;
  };

  /* ---------- Usuarios ---------- */
  FC.views.usuarios = () => header('Administración / Usuarios', 'Usuarios y permisos') +
    FC.notice('', 'Consulta de perfiles autorizados. La administración de cuentas se realiza mediante Supabase Auth. El permiso de cierre del Auxiliar es provisional.') +
    `<div class="row">
      <section class="card"><div class="card-head"><h2>Usuarios</h2></div><div class="table-wrap"><table><thead><tr><th>Nombre</th><th>Perfil</th><th>Correo</th><th>Estado</th></tr></thead>
        <tbody>${FC.USERS.map(u => `<tr><td class="med">${esc(u.name)}</td><td>${FC.ROLES[u.role]}</td><td class="code">${esc(u.email || 'No disponible')}</td><td><span class="status ${u.active ? 'st-abierta' : 'st-cerrada'}">${u.active ? 'Activo' : 'Inactivo'}</span></td></tr>`).join('')}</tbody></table></div></section>
      <section class="card"><div class="card-head"><h2>Matriz de permisos</h2><span class="tag-pending">Pendiente de validación</span></div><div class="table-wrap"><table><thead><tr><th>Permiso</th><th style="text-align:center">Auxiliar de farmacia</th><th style="text-align:center">Dirección Técnica</th></tr></thead>
        <tbody>${FC.PERMS.map(([, l, roles]) => `<tr><td>${l}</td>${['aux', 'dt'].map(r => `<td style="text-align:center">${roles.includes(r) ? `<span style="color:var(--prev)">${FC.icon('check')}</span><span class="sr-only">Sí</span>` : '<span class="sub" aria-label="No">—</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>
    </div>`;

  /* ---------- Configuración ---------- */
  FC.views.configuracion = () => { const c = FC.state().config; return header('Administración / Configuración', 'Configuración') +
    `<div class="row">
      <section class="card"><div class="card-head"><h2>Notificaciones</h2></div>
        <form id="cfg-form" class="card-body stack" novalidate>
          <div class="field"><label for="cfg-mail">Correo de Dirección Técnica <span class="req">*</span></label><input id="cfg-mail" name="dtEmail" type="email" value="${esc(c.dtEmail)}" aria-describedby="cfg-err" /><span class="hint">Destinatario exclusivo del aviso automático al cerrar una revisión.</span><span class="error" id="cfg-err" hidden></span></div>
          <div class="field"><label for="cfg-h">Horizonte de informe</label><input id="cfg-h" value="${FC.HORIZON_MONTHS} meses" readonly /></div>
          <div class="actions" style="margin-top:0"><button class="btn primary" type="submit">Guardar configuración</button></div>
        </form></section>
      <section class="card"><div class="card-head"><h2>Semáforo de vencimientos</h2></div><div class="card-body stack">
        ${FC.CLASS_KEYS.map(k => `<div class="inline" style="justify-content:space-between">${FC.stamp(k)}<span class="sub">${FC.CLASSES[k].range}</span></div>`).join('')}</div></section>
    </div>
    <section class="card"><div class="card-head"><h2>Reglas pendientes de validación con Dirección Técnica</h2><span class="tag-pending">Pendiente</span></div><div class="card-body"><ul class="plain">${FC.PENDING_RULES.map(r => `<li>${esc(r)}</li>`).join('')}</ul></div></section>
    `; };
})(window.FC);
