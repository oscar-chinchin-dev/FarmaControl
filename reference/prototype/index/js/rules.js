/* Reglas de negocio centralizadas: fechas, semáforo, permisos y validaciones. */
window.FC = window.FC || {};
(function (FC) {
  FC.DEMO_TODAY = '2026-12-08';
  FC.HORIZON_MONTHS = 6;
  FC.MONTHS = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
  FC.MONTHS_SHORT = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];

  const pad = n => String(n).padStart(2, '0');
  FC.pad = pad;
  FC.esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
  FC.num = n => Number(n || 0).toLocaleString('es-CL');
  FC.fmtDate = s => s ? s.slice(0, 10).split('-').reverse().join('-') : '—';
  FC.fmtDateTime = s => s ? `${FC.fmtDate(s)} ${s.slice(11, 16)}` : '—';
  FC.periodLabel = (m, y) => `${FC.MONTHS[m - 1]} ${y}`;
  FC.monthKeyLabel = k => { const [y, m] = k.split('-').map(Number); return `${FC.MONTHS_SHORT[m - 1]} ${y}`; };
  FC.nowStamp = () => { const d = new Date(); return `${FC.DEMO_TODAY}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; };
  FC.uid = p => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

  const toUTC = s => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return Date.UTC(y, m - 1, d); };
  FC.daysBetween = (from, to) => Math.round((toUTC(to) - toUTC(from)) / 86400000);
  FC.isValidDate = s => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return false;
    const [y, m, d] = s.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d && y >= 2000 && y <= 2100;
  };

  /* Semáforo. Única fuente de verdad para la clasificación.
     Meses restantes = diferencia de meses calendario entre la fecha de referencia y el vencimiento.
     Referencia: revisión abierta/reabierta -> fecha actual; revisión cerrada -> fecha de cierre (clasificación congelada). */
  FC.CLASSES = {
    vencido:    { label: 'Vencido',            range: 'Fecha ya cumplida',   order: 0 },
    mes:        { label: 'Vence este mes',     range: 'Mes en curso',        order: 1 },
    critico:    { label: 'Crítico',            range: '1 a 2 meses',         order: 2, color: 'var(--crit)' },
    precaucion: { label: 'Precaución',         range: '3 a 4 meses',         order: 3, color: 'var(--caut)' },
    preventivo: { label: 'Preventivo',         range: '5 a 6 meses',         order: 4, color: 'var(--prev)' },
    fuera:      { label: 'Fuera de horizonte', range: 'Más de 6 meses',      order: 5 },
  };
  FC.CLASS_KEYS = Object.keys(FC.CLASSES);
  FC.monthsUntil = (exp, ref) => {
    const [ey, em] = exp.split('-').map(Number);
    const [ry, rm] = ref.split('-').map(Number);
    return (ey * 12 + em) - (ry * 12 + rm);
  };
  FC.classify = (exp, ref = FC.DEMO_TODAY) => {
    if (FC.daysBetween(ref, exp) < 0) return 'vencido';
    const m = FC.monthsUntil(exp, ref);
    if (m <= 0) return 'mes';
    if (m <= 2) return 'critico';
    if (m <= 4) return 'precaucion';
    if (m <= FC.HORIZON_MONTHS) return 'preventivo';
    return 'fuera';
  };
  FC.refDateFor = rev => rev && rev.status === 'cerrada' && rev.closedAt ? rev.closedAt.slice(0, 10) : FC.DEMO_TODAY;
  FC.timeLeft = exp => {
    const d = FC.daysBetween(FC.DEMO_TODAY, exp);
    if (d < 0) return `Vencido hace ${-d} ${-d === 1 ? 'día' : 'días'}`;
    if (d === 0) return 'Vence hoy';
    if (d === 1) return 'Vence mañana';
    return `${d} días restantes`;
  };
  FC.stamp = key => `<span class="stamp s-${key}" title="${FC.CLASSES[key].range}"><i aria-hidden="true"></i>${FC.CLASSES[key].label}</span>`;

  /* Roles y permisos (matriz pendiente de validación) */
  FC.ROLES = { aux: 'Auxiliar de farmacia', dt: 'Dirección Técnica' };
  FC.PERMS = [
    ['inicio',            'Consultar dashboard',                         ['aux', 'dt']],
    ['revision.ver',      'Consultar revisión mensual actual',           ['aux', 'dt']],
    ['revision.iniciar',  'Iniciar revisión mensual',                    ['aux']],
    ['registro.crear',    'Registrar medicamentos',                      ['aux']],
    ['registro.editar',   'Editar registros de revisiones abiertas',     ['aux']],
    ['revision.cerrar',   'Cerrar revisión mensual',                     ['aux']],
    ['historial.ver',     'Consultar revisiones históricas',             ['dt']],
    ['reportes.ver',      'Consultar reportes',                          ['dt']],
    ['exportar',          'Exportar información a Excel',                ['dt']],
    ['estadisticas.ver',  'Consultar estadísticas',                      ['dt']],
    ['auditoria.ver',     'Consultar registros de auditoría',            ['dt']],
    ['revision.reabrir',  'Autorizar o realizar reaperturas',            ['dt']],
    ['notif.recibir',     'Recibir notificaciones por correo',           ['dt']],
    ['usuarios.ver',      'Consultar usuarios y permisos',               ['dt']],
    ['config.editar',     'Editar configuración',                        ['dt']],
  ];
  FC.can = (user, perm) => !!user && FC.PERMS.some(([k, , roles]) => k === perm && roles.includes(user.role));

  FC.ROUTES = [
    { id: 'inicio',        label: 'Inicio',                 perm: 'inicio',          icon: 'home' },
    { id: 'revision',      label: 'Revisión mensual',       perm: 'revision.ver',    icon: 'clipboard' },
    { id: 'registrar',     label: 'Registrar medicamento',  perm: 'registro.crear',  icon: 'scan' },
    { id: 'historial',     label: 'Historial de revisiones',perm: 'historial.ver',   icon: 'history' },
    { id: 'reportes',      label: 'Reportes',               perm: 'reportes.ver',    icon: 'file' },
    { id: 'estadisticas',  label: 'Estadísticas',           perm: 'estadisticas.ver',icon: 'chart' },
    { id: 'usuarios',      label: 'Usuarios',               perm: 'usuarios.ver',    icon: 'users' },
    { id: 'configuracion', label: 'Configuración',          perm: 'config.editar',   icon: 'gear' },
  ];

  /* Validación del formulario de registro */
  FC.validateRecord = (data, { existing = [], editingId = null, ref = FC.DEMO_TODAY, revisionEditable }) => {
    const errors = {}; const warnings = [];
    if (!revisionEditable) errors._form = 'No hay una revisión abierta o reabierta. Inicie una revisión mensual antes de registrar.';
    if (!data.barcode) errors.barcode = 'Ingrese o escanee el código de barras.';
    else if (!/^[0-9A-Za-z-]{4,32}$/.test(data.barcode)) errors.barcode = 'El código debe tener entre 4 y 32 caracteres (dígitos, letras o guion).';
    if (!data.desc) errors.desc = 'Ingrese la descripción del medicamento.';
    else if (data.desc.length > 120) errors.desc = 'Máximo 120 caracteres.';
    if (!data.lot) errors.lot = 'Ingrese el lote.';
    else if (data.lot.length > 30) errors.lot = 'Máximo 30 caracteres.';
    if (!data.exp) errors.exp = 'Ingrese la fecha de vencimiento.';
    else if (!FC.isValidDate(data.exp)) errors.exp = 'La fecha de vencimiento no es válida.';
    if (data.qtyRaw === '' || data.qtyRaw == null) errors.qty = 'Ingrese la cantidad.';
    else if (!/^\d+$/.test(data.qtyRaw) || Number(data.qtyRaw) <= 0) errors.qty = 'La cantidad debe ser un número entero mayor que cero.';
    else if (Number(data.qtyRaw) > 99999) errors.qty = 'La cantidad no puede superar 99.999 unidades.';
    if ((data.obs || '').length > 300) errors.obs = 'Máximo 300 caracteres.';

    if (!errors.exp && data.exp) {
      const cls = FC.classify(data.exp, ref);
      if (cls === 'vencido') warnings.push({ type: 'vencido', text: 'El medicamento ya se encuentra vencido. Se registrará y quedará identificado como «Vencido».' });
      if (cls === 'fuera') warnings.push({ type: 'fuera', text: `El vencimiento está fuera del horizonte de ${FC.HORIZON_MONTHS} meses. Se registrará como «Fuera de horizonte» y no se informará en el semáforo.` });
    }
    if (!errors.barcode && !errors.lot && !errors.exp) {
      const dup = existing.find(r => r.id !== editingId && r.status !== 'anulado' && r.barcode === data.barcode && r.lot.toLowerCase() === data.lot.toLowerCase() && r.exp === data.exp);
      if (dup) warnings.push({ type: 'duplicado', blocking: true, text: `Posible duplicado: ya existe un registro con el mismo código, lote y vencimiento en esta revisión (${FC.num(dup.qty)} unidades, registrado el ${FC.fmtDateTime(dup.createdAt)}).` });
    }
    return { errors, warnings };
  };

  FC.validateNotes = notes => {
    const value = String(notes ?? '').trim();
    if (value.length > 500) throw new Error('Las observaciones generales no pueden superar 500 caracteres.');
    return value;
  };

  FC.validateConfig = cfg => {
    const dtEmail = String((cfg || {}).dtEmail ?? '').trim();
    if (!/^\S+@\S+\.\S{2,}$/.test(dtEmail)) throw new Error('Ingrese un correo electrónico válido.');
    return { dtEmail };
  };

  FC.PENDING_RULES = [
    'Límites exactos del semáforo: se usan meses calendario entre la fecha de referencia y el mes de vencimiento (1–2 crítico, 3–4 precaución, 5–6 preventivo).',
    'Tratamiento del mes en curso: los productos que vencen dentro del mes actual se muestran como «Vence este mes», separados de «Crítico».',
    'Medicamentos ya vencidos: se permite registrarlos con advertencia y se identifican como «Vencido».',
    'Productos fuera del horizonte de 6 meses: se permite registrarlos con advertencia como «Fuera de horizonte».',
    'Registros duplicados (mismo código, lote y vencimiento): se advierte y se exige confirmación explícita para continuar.',
    'Fecha de referencia: las revisiones cerradas congelan su clasificación a la fecha de cierre.',
    'Revisión reabierta: mientras está reabierta, el reporte vigente pasa a ser la revisión cerrada anterior.',
    'Restricción provisional: no se permite reabrir una revisión mientras exista otra revisión abierta o reabierta; requiere validación de Dirección Técnica.',
    'Matriz de permisos y administración definitiva de usuarios.',
  ];
})(window.FC);
