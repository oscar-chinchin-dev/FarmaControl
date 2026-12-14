/* Componentes reutilizables: íconos, tabla de medicamentos con filtros, modal, aviso, exportación y correo. */
(function (FC) {
  const { esc, num, fmtDate, fmtDateTime } = FC;
  const P = 'width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
  const IC = {
    home: '<path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2h-4v-7H9v7H5a2 2 0 0 1-2-2z"/>',
    clipboard: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2M9 13l2 2 4-4"/>',
    scan: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 8v8M11 8v8M15 8v8M18 8v8"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8"/>',
    chart: '<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 5-6"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
    alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
  };
  FC.icon = (n, s = 16) => `<svg ${P.replace(/16/g, s)}>${IC[n]}</svg>`;
  FC.notice = (type, html) => `<div class="notice ${type}" role="${type === 'err' ? 'alert' : 'status'}">${FC.icon(type === 'ok' ? 'check' : type === 'info' || !type ? 'info' : 'alert')}<div>${html}</div></div>`;

  FC.toast = msg => { const t = document.getElementById('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 3200); };

  /* Modal accesible */
  FC.openModal = (title, body, { submitLabel = 'Confirmar', danger = false, onSubmit } = {}) => {
    const root = document.getElementById('modal-root');
    const prev = document.activeElement;
    root.innerHTML = `<div class="modal-back"><form class="modal" role="dialog" aria-modal="true" aria-labelledby="mdl-t" novalidate>
      <div class="card-head"><h2 id="mdl-t">${title}</h2><button type="button" class="btn ghost sm" data-close aria-label="Cerrar">✕</button></div>
      <div class="card-body">${body}<div class="error" id="mdl-err" role="alert" hidden></div>
      <div class="actions" style="margin-top:4px"><button type="button" class="btn" data-close>Cancelar</button>${onSubmit ? `<button type="submit" class="btn ${danger ? 'danger' : 'primary'}">${submitLabel}</button>` : ''}</div></div></form></div>`;
    const form = root.querySelector('form');
    const close = () => { root.innerHTML = ''; document.removeEventListener('keydown', onKey); prev && prev.focus && prev.focus(); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    root.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', close));
    root.querySelector('.modal-back').addEventListener('click', e => { if (e.target.classList.contains('modal-back')) close(); });
    form.addEventListener('submit', e => {
      e.preventDefault();
      try { if (onSubmit(form) !== false) close(); }
      catch (err) { const el = form.querySelector('#mdl-err'); el.textContent = err.message; el.hidden = false; }
    });
    (form.querySelector('textarea, input, select') || form.querySelector('[type=submit]') || form.querySelector('[data-close]')).focus();
  };

  /* ---------- Tabla reutilizable de medicamentos ---------- */
  FC.tables = {};
  const COLS = [
    ['barcode', 'Código de barras'], ['desc', 'Descripción'], ['lot', 'Lote'], ['exp', 'Vencimiento'],
    ['left', 'Tiempo restante', false], ['qty', 'Cantidad', true, 'num'], ['cls', 'Clasificación'],
    ['user', 'Responsable'], ['createdAt', 'Fecha de registro'],
  ];
  FC.filterRecords = (list, f) => list.filter(r => {
    const q = (f.q || '').trim().toLowerCase();
    if (q && ![r.barcode, r.desc, r.lot, FC.userName(r.userId)].some(v => v.toLowerCase().includes(q))) return false;
    if (f.barcode && !r.barcode.includes(f.barcode.trim())) return false;
    if (f.desc && !r.desc.toLowerCase().includes(f.desc.trim().toLowerCase())) return false;
    if (f.lot && !r.lot.toLowerCase().includes(f.lot.trim().toLowerCase())) return false;
    if (f.cls && r.cls !== f.cls) return false;
    if (f.expMonth && r.exp.slice(0, 7) !== f.expMonth) return false;
    if (f.from && r.exp < f.from) return false;
    if (f.to && r.exp > f.to) return false;
    if (f.user && r.userId !== f.user) return false;
    return true;
  });
  const sortVal = (r, k) => k === 'cls' ? FC.CLASSES[r.cls].order : k === 'user' ? FC.userName(r.userId) : k === 'qty' ? r.qty : String(r[k] || '').toLowerCase();
  FC.tableRows = id => {
    const t = FC.tables[id];
    const rows = FC.filterRecords(t.getRecords(), t.filters);
    const { key, dir } = t.sort;
    rows.sort((a, b) => { const x = sortVal(a, key), y = sortVal(b, key); return (x > y ? 1 : x < y ? -1 : 0) * dir || a.exp.localeCompare(b.exp); });
    return rows;
  };

  FC.recordsTable = (id, opts) => {
    const t = FC.tables[id] = FC.tables[id] || { filters: {}, sort: { key: 'exp', dir: 1 }, page: 1, size: 10 };
    Object.assign(t, opts);
    const all = t.getRecords();
    const months = [...new Set(all.map(r => r.exp.slice(0, 7)))].sort();
    const users = [...new Set(all.map(r => r.userId))];
    const f = t.filters; const v = k => esc(f[k] || '');
    const sel = (k, opts2) => opts2.map(([val, lab]) => `<option value="${val}" ${f[k] === val ? 'selected' : ''}>${lab}</option>`).join('');
    return `<div class="filters" data-table="${id}" role="search" aria-label="Filtros de medicamentos">
      <div class="field wide"><label for="${id}-q">Búsqueda rápida</label><div class="search">${FC.icon('search')}<input id="${id}-q" data-f="q" value="${v('q')}" placeholder="Código, descripción, lote o responsable" /></div></div>
      <div class="field"><label for="${id}-bc">Código de barras</label><input id="${id}-bc" class="mono" data-f="barcode" value="${v('barcode')}" inputmode="numeric" /></div>
      <div class="field"><label for="${id}-ds">Descripción</label><input id="${id}-ds" data-f="desc" value="${v('desc')}" /></div>
      <div class="field"><label for="${id}-lt">Lote</label><input id="${id}-lt" data-f="lot" value="${v('lot')}" /></div>
      <div class="field"><label for="${id}-cl">Clasificación</label><select id="${id}-cl" data-f="cls"><option value="">Todas</option>${sel('cls', FC.CLASS_KEYS.map(k => [k, FC.CLASSES[k].label]))}</select></div>
      <div class="field"><label for="${id}-em">Mes de vencimiento</label><select id="${id}-em" data-f="expMonth"><option value="">Todos</option>${sel('expMonth', months.map(m => [m, FC.monthKeyLabel(m)]))}</select></div>
      <div class="field"><label for="${id}-fr">Vence desde</label><input id="${id}-fr" type="date" data-f="from" value="${v('from')}" /></div>
      <div class="field"><label for="${id}-to">Vence hasta</label><input id="${id}-to" type="date" data-f="to" value="${v('to')}" /></div>
      <div class="field"><label for="${id}-us">Responsable</label><select id="${id}-us" data-f="user"><option value="">Todos</option>${sel('user', users.map(u => [u, FC.userName(u)]))}</select></div>
    </div><div id="${id}-results" aria-live="polite">${FC.tableResults(id)}</div>`;
  };

  FC.tableResults = id => {
    const t = FC.tables[id];
    const rows = FC.tableRows(id);
    const pages = Math.max(1, Math.ceil(rows.length / t.size));
    t.page = Math.min(t.page, pages);
    const slice = rows.slice((t.page - 1) * t.size, t.page * t.size);
    const units = rows.reduce((s, r) => s + r.qty, 0);
    const head = COLS.map(([k, label, sortable = true, cls = '']) => {
      if (sortable === false) return `<th scope="col">${label}</th>`;
      const active = t.sort.key === k;
      return `<th scope="col" class="${cls}" aria-sort="${active ? (t.sort.dir > 0 ? 'ascending' : 'descending') : 'none'}"><button data-sort="${k}" data-table-id="${id}" ${active ? 'data-dir' : ''}>${label}<span class="arr" aria-hidden="true">${active ? (t.sort.dir > 0 ? '↑' : '↓') : '↕'}</span></button></th>`;
    }).join('') + (t.actions ? '<th scope="col">Acciones</th>' : '');
    const body = slice.map(r => {
      const editable = t.actions && FC.isEditable(r.rev) && FC.can(FC.session.user, 'registro.editar');
      return `<tr>
        <td class="code">${esc(r.barcode)}</td>
        <td><div class="med">${esc(r.desc)}</div>${r.obs ? `<div class="sub">${esc(r.obs)}</div>` : ''}</td>
        <td class="code">${esc(r.lot)}</td>
        <td class="nowrap">${fmtDate(r.exp)}</td>
        <td class="nowrap sub">${FC.timeLeft(r.exp)}</td>
        <td class="num">${num(r.qty)}</td>
        <td>${FC.stamp(r.cls)}</td>
        <td class="nowrap">${esc(FC.userName(r.userId))}</td>
        <td class="nowrap sub">${fmtDateTime(r.createdAt)}${r.updatedAt ? '<br>editado' : ''}</td>
        ${t.actions ? `<td class="nowrap">${editable
          ? `<div class="inline"><button class="btn sm" data-act="edit-rec" data-id="${r.id}">Editar</button><button class="btn sm danger" data-act="annul-rec" data-id="${r.id}">Anular</button></div>`
          : `<span class="sub inline">${FC.icon('lock', 14)} ${FC.isEditable(r.rev) ? 'Sin permiso' : 'Bloqueado'}</span>`}</td>` : ''}
      </tr>`;
    }).join('');
    return `<div class="table-wrap"><table class="records"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>
      ${rows.length ? '' : '<div class="empty">No hay medicamentos que coincidan con los filtros.</div>'}</div>
      <div class="table-foot"><span><b>${num(rows.length)}</b> resultados · <b>${num(units)}</b> unidades</span>
      <div class="pager"><button class="btn sm ghost" data-clear="${id}">Limpiar filtros</button>
      <button class="btn sm" data-page="${t.page - 1}" data-table-id="${id}" ${t.page <= 1 ? 'disabled' : ''} aria-label="Página anterior">‹</button>
      <span class="sub">Página ${t.page} de ${pages}</span>
      <button class="btn sm" data-page="${t.page + 1}" data-table-id="${id}" ${t.page >= pages ? 'disabled' : ''} aria-label="Página siguiente">›</button></div></div>`;
  };

  FC.semStrip = sum => `<div class="semstrip" role="list" aria-label="Resumen del semáforo">${FC.CLASS_KEYS.map(k =>
    `<div class="sv-${k}" role="listitem"><span>${FC.CLASSES[k].label} · ${FC.CLASSES[k].range}</span><b>${num(sum.by[k].count)}</b><span>${num(sum.by[k].units)} unidades</span></div>`).join('')}</div>`;

  /* Exportación Excel (.xlsx) */
  FC.exportXlsx = (rev, rows, suffix = 'completa') => {
    if (!window.XLSX) { FC.toast('No se pudo cargar la librería de Excel.'); return; }
    const data = rows.map(r => ({
      'Mes y año de la revisión': FC.periodLabel(rev.month, rev.year),
      'Código de barras': r.barcode, 'Descripción del medicamento': r.desc, 'Lote': r.lot, 'Cantidad': r.qty,
      'Fecha de vencimiento': fmtDate(r.exp), 'Clasificación': FC.CLASSES[r.cls].label,
      'Fecha de registro': fmtDateTime(r.createdAt), 'Responsable': FC.userName(r.userId),
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    ws['!cols'] = [22, 18, 42, 14, 10, 18, 18, 18, 20].map(w => ({ wch: w }));
    ws['!autofilter'] = { ref: ws['!ref'] };
    const sum = FC.summary(rev.id);
    const ws2 = XLSX.utils.aoa_to_sheet([
      ['FarmaControl · Control de vencimientos'], ['Revisión', FC.periodLabel(rev.month, rev.year)], ['Estado', FC.statusLabel(rev.status)],
      ['Fecha de cierre', fmtDateTime(rev.closedAt)], ['Registros exportados', rows.length], ['Unidades exportadas', rows.reduce((s, r) => s + r.qty, 0)], [],
      ['Clasificación', 'Registros (revisión)', 'Unidades (revisión)'], ...FC.CLASS_KEYS.map(k => [FC.CLASSES[k].label, sum.by[k].count, sum.by[k].units]), [],
      ['Nota: los ajustes realizados en este archivo no modifican los registros históricos del sistema.'],
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Medicamentos');
    XLSX.utils.book_append_sheet(wb, ws2, 'Resumen');
    XLSX.writeFile(wb, `FarmaControl_${rev.year}-${FC.pad(rev.month)}_${suffix}.xlsx`);
    FC.toast(`Archivo Excel generado (${rows.length} registros).`);
  };

  /* Vista previa del correo a Dirección Técnica */
  FC.emailPreview = (rev, ntf) => {
    const recs = FC.recordsOf(rev.id).filter(r => r.cls !== 'fuera').sort((a, b) => a.exp.localeCompare(b.exp));
    const sum = FC.summary(rev.id);
    const ref = FC.refDateFor(rev);
    const urgent = recs.filter(r => FC.monthsUntil(r.exp, ref) <= 1);
    const row = r => `<tr><td class="code">${esc(r.barcode)}</td><td>${esc(r.desc)}</td><td class="code">${esc(r.lot)}</td><td class="nowrap">${fmtDate(r.exp)}</td><td class="num">${num(r.qty)}</td><td>${FC.stamp(r.cls)}</td></tr>`;
    const thead = '<thead><tr><th>Código</th><th>Descripción</th><th>Lote</th><th>Vence</th><th class="num">Cant.</th><th>Clasificación</th></tr></thead>';
    return `<div class="email">
      <div class="email-head">
        <div class="inline" style="justify-content:space-between"><span><b>Para</b>${esc(ntf ? ntf.to : FC.state().config.dtEmail)}</span>
        <span class="pill warn">${FC.icon('info', 14)} Simulada · no enviada</span></div>
        <span><b>Asunto</b>Revisión de vencimientos ${FC.periodLabel(rev.month, rev.year)} cerrada</span>
        <span><b>Fecha</b>${fmtDateTime(rev.closedAt || (ntf && ntf.at))}</span>
      </div>
      <div class="email-body">
        <p>Estimada Dirección Técnica:</p>
        <p>Se informa el cierre de la revisión mensual de vencimientos de <b>${FC.periodLabel(rev.month, rev.year)}</b>, realizada por <b>${esc(FC.userName(rev.closedBy || rev.openedBy))}</b> y cerrada el ${fmtDateTime(rev.closedAt)}.</p>
        <p>Total de medicamentos registrados: <b>${num(sum.count)}</b> · Total de unidades informadas: <b>${num(sum.units)}</b></p>
        ${FC.semStrip(sum)}
        <p><b>Atención prioritaria — vencen este mes o el próximo (${urgent.length}):</b></p>
        <div class="table-wrap"><table>${thead}<tbody>${urgent.map(row).join('') || '<tr><td colspan="6" class="sub">Sin productos en este rango.</td></tr>'}</tbody></table></div>
        <p><b>Listado completo dentro del horizonte de ${FC.HORIZON_MONTHS} meses (${recs.length}):</b></p>
        <div class="table-wrap"><table>${thead}<tbody>${recs.map(row).join('')}</tbody></table></div>
        <p class="sub">Correo generado automáticamente por FarmaControl. En este prototipo el envío es simulado.</p>
      </div></div>`;
  };
})(window.FC);
