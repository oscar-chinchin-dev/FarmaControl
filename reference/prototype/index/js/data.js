/* Datos ficticios de demostración. Ninguna información corresponde a personas o productos reales de la farmacia. */
(function (FC) {
  FC.USERS = [
    { id: 'u1', name: 'Camila Rojas',    role: 'aux', email: 'c.rojas@demo.local' },
    { id: 'u2', name: 'Diego Fuentes',   role: 'aux', email: 'd.fuentes@demo.local' },
    { id: 'u3', name: 'Valentina Soto',  role: 'aux', email: 'v.soto@demo.local' },
    { id: 'u4', name: 'Q.F. Andrea Muñoz', role: 'dt', email: 'direccion.tecnica@demo.local' },
  ];
  FC.userName = id => (FC.USERS.find(u => u.id === id) || { name: '—' }).name;

  /* Catálogo local SIMULADO solo para la demostración (no proviene de una fuente externa). */
  FC.CATALOG = [
    ['7801234500011', 'Paracetamol 500 mg x 16 comprimidos'],
    ['7801234500028', 'Ibuprofeno 400 mg x 20 comprimidos'],
    ['7801234500035', 'Losartán potásico 50 mg x 30 comprimidos'],
    ['7801234500042', 'Amoxicilina 500 mg x 21 cápsulas'],
    ['7801234500059', 'Omeprazol 20 mg x 30 cápsulas'],
    ['7801234500066', 'Metformina 850 mg x 30 comprimidos'],
    ['7801234500073', 'Atorvastatina 20 mg x 30 comprimidos'],
    ['0712345600084', 'Salbutamol inhalador 100 mcg x 200 dosis'],
    ['7801234500097', 'Loratadina 10 mg x 30 comprimidos'],
    ['7801234500103', 'Enalapril 10 mg x 20 comprimidos'],
    ['7801234500110', 'Sertralina 50 mg x 30 comprimidos'],
    ['0012345600127', 'Diclofenaco gel 1% x 50 g'],
    ['7801234500134', 'Ácido fólico 1 mg x 30 comprimidos'],
    ['7801234500141', 'Levotiroxina 100 mcg x 50 comprimidos'],
    ['7801234500158', 'Cetirizina jarabe 5 mg/5 ml x 100 ml'],
  ];
  FC.catalogLookup = code => (FC.CATALOG.find(([c]) => c === code) || [])[1] || null;

  let seed = 7;
  const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  const pick = arr => arr[Math.floor(rnd() * arr.length)];
  const addMonths = (y, m, k) => { const t = y * 12 + (m - 1) + k; return [Math.floor(t / 12), (t % 12) + 1]; };
  const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const P = FC.pad;

  function makeRecords(rev, plan, startDay) {
    const recs = [];
    plan.forEach(([catIdx, offset, day, lots], i) => {
      const [code, desc] = FC.CATALOG[catIdx];
      const [y, m] = addMonths(rev.year, rev.month, offset);
      const d = Math.min(day, lastDay(y, m));
      for (let l = 0; l < lots; l++) {
        const regDay = Math.min(startDay + Math.floor(i / 5), 28);
        recs.push({
          id: `rec-${rev.id}-${recs.length + 1}`,
          revisionId: rev.id,
          barcode: code, desc,
          lot: `L${String(y).slice(2)}${P(m)}${String.fromCharCode(65 + ((catIdx + l) % 26))}${P(10 + Math.floor(rnd() * 80))}`,
          exp: `${y}-${P(m)}-${P(d)}`,
          qty: 1 + Math.floor(rnd() * 24),
          obs: '',
          userId: pick(['u1', 'u2', 'u3']),
          createdAt: `${rev.year}-${P(rev.month)}-${P(regDay)}T${P(9 + Math.floor(rnd() * 8))}:${P(Math.floor(rnd() * 60))}:00`,
          status: 'activo',
        });
      }
    });
    return recs;
  }

  FC.buildSeed = function () {
    seed = 7;
    const revisions = [
      { id: 'rev-2026-09', month: 9,  year: 2026, openedAt: '2026-09-01T09:05:00', closedAt: '2026-09-04T17:40:00', openedBy: 'u1', closedBy: 'u1', status: 'cerrada', reopenCount: 0, notes: 'Revisión completa de góndola y bodega.' },
      { id: 'rev-2026-10', month: 10, year: 2026, openedAt: '2026-10-01T09:12:00', closedAt: '2026-10-07T12:20:00', openedBy: 'u2', closedBy: 'u2', status: 'cerrada', reopenCount: 1, notes: 'Reabierta por corrección de lote.' },
      { id: 'rev-2026-11', month: 11, year: 2026, openedAt: '2026-11-02T08:58:00', closedAt: '2026-11-05T18:10:00', openedBy: 'u3', closedBy: 'u3', status: 'cerrada', reopenCount: 0, notes: '' },
      { id: 'rev-2026-12', month: 12, year: 2026, openedAt: '2026-12-01T09:00:00', closedAt: null, openedBy: 'u1', closedBy: null, status: 'abierta', reopenCount: 0, notes: 'Pendiente revisar bodega 2.' },
    ];
    const plans = {
      'rev-2026-09': [[0,0,25,1],[1,1,15,2],[2,2,28,1],[3,3,10,1],[4,4,20,2],[5,5,5,1],[6,6,30,1],[8,2,12,1],[9,4,18,1],[12,5,22,1]],
      'rev-2026-10': [[1,0,28,1],[2,1,28,1],[3,1,20,1],[4,3,20,2],[6,5,30,1],[7,2,14,1],[10,4,9,1],[11,6,15,1],[13,3,25,1],[14,5,11,2],[0,6,5,1]],
      'rev-2026-11': [[0,0,30,1],[2,0,28,1],[3,1,15,2],[5,2,10,1],[6,3,28,1],[7,4,14,1],[8,4,20,1],[9,5,8,1],[10,6,9,1],[11,1,15,1],[12,2,22,2],[13,3,25,1],[14,6,11,1]],
      'rev-2026-12': [[2,0,28,1],[0,0,20,1],[1,1,15,2],[3,1,20,1],[4,2,20,1],[5,3,10,2],[7,4,14,1],[8,5,20,1],[11,6,15,1],[13,3,25,1],[14,7,11,1]],
    };
    let records = [];
    revisions.forEach(r => { records = records.concat(makeRecords(r, plans[r.id], r.id === 'rev-2026-12' ? 1 : 1)); });

    const dec = records.filter(r => r.revisionId === 'rev-2026-12');
    dec.push({ ...dec[1], id: 'rec-rev-2026-12-x1', lot: 'L2611Z07', exp: '2026-12-03', qty: 4, obs: 'Detectado en góndola, retirado de exhibición.', createdAt: '2026-12-02T11:42:00' });
    records.push(dec[dec.length - 1]);

    const oct = records.find(r => r.revisionId === 'rev-2026-10' && r.barcode === '7801234500035');
    const oldLot = oct.lot; oct.lot = oldLot.replace(/\d{2}$/, '99'); oct.updatedAt = '2026-10-06T16:05:00';

    const audit = [];
    const ev = (at, userId, action, revisionId, extra = {}) => audit.push({ id: `aud-${audit.length + 1}`, at, userId, action, revisionId, recordId: null, field: null, before: null, after: null, reason: '', ...extra });
    revisions.forEach(r => {
      ev(r.openedAt, r.openedBy, 'Apertura de revisión', r.id, { after: 'Abierta' });
      records.filter(x => x.revisionId === r.id).slice(0, 3).forEach(x => ev(x.createdAt, x.userId, 'Registro de medicamento', r.id, { recordId: x.id, after: `${x.desc} · ${x.lot} · ${x.qty} u.` }));
      if (r.id === 'rev-2026-10') {
        ev('2026-10-04T17:30:00', 'u2', 'Cierre de revisión', r.id, { before: 'Abierta', after: 'Cerrada' });
        ev('2026-10-06T15:48:00', 'u4', 'Reapertura de revisión', r.id, { before: 'Cerrada', after: 'Reabierta', reason: 'Lote de Losartán 50 mg mal digitado; se requiere corrección antes del informe.' });
        ev('2026-10-06T16:05:00', 'u2', 'Modificación de medicamento', r.id, { recordId: oct.id, field: 'Lote', before: oldLot, after: oct.lot, reason: 'Corrección solicitada en reapertura.' });
      }
      if (r.closedAt) ev(r.closedAt, r.closedBy, 'Cierre de revisión', r.id, { before: r.id === 'rev-2026-10' ? 'Reabierta' : 'Abierta', after: 'Cerrada' });
    });
    audit.sort((a, b) => a.at.localeCompare(b.at));

    const notifications = revisions.filter(r => r.closedAt).map(r => ({
      id: `ntf-${r.id}`, revisionId: r.id, at: r.closedAt, to: 'direccion.tecnica@demo.local', status: 'simulada',
      subject: `Revisión de vencimientos ${FC.periodLabel(r.month, r.year)} cerrada`,
    }));

    return { version: 1, revisions, records, audit, notifications, config: { dtEmail: 'direccion.tecnica@demo.local' } };
  };
})(window.FC);
