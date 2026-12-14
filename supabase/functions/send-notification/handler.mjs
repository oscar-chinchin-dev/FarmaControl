const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const email = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const dtEmail = 'direcciontecnica.farmaurrutia@gmail.com';

export function message(n, appUrl) {
  const period = new Intl.DateTimeFormat('es-CL', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(n.year, n.month - 1, 1)));
  const date = new Intl.DateTimeFormat('es-CL', { dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Santiago' })
    .format(new Date(n.closed_at));
  return {
    subject: `Revisión mensual de vencimientos finalizada — ${period}`,
    textContent: `FarmaControl\n\nRevisión mensual finalizada\nFolio: ${n.folio}\nPeríodo: ${period}\nResponsable del cierre: ${n.closed_by}\nFecha de cierre: ${date}\nRegistros: ${n.records.length}\nMedicamentos distintos: ${new Set(n.records.map(r => r.barcode)).size}\nTotal de unidades: ${n.records.reduce((sum, r) => sum + r.quantity, 0)}\n\n${appUrl ? `Acceda a FarmaControl: ${appUrl}\n` : ''}El archivo Excel puede descargarse desde la aplicación.`,
  };
}

export function createHandler({ env, createClient, fetch: request }) {
  return async req => {
    const origin = req.headers.get('origin');
    const allowed = !origin || origin === 'https://farmacontrol-urrutia.netlify.app';
    const cors = { ...(allowed && origin ? { 'Access-Control-Allow-Origin': origin } : {}), Vary: 'Origin', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
    const reply = (status, data) => new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
    if (!allowed) return reply(403, { error: 'Origen no autorizado.' });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (req.method !== 'POST') return reply(405, { error: 'Método no permitido.' });
    const token = req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
    if (!token) return reply(401, { error: 'Autenticación requerida.' });
    try {
      const url = env('SUPABASE_URL'), key = env('SUPABASE_ANON_KEY');
      const auth = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
      const { data: identity, error: authError } = await auth.auth.getUser(token);
      if (authError || !identity?.user) return reply(401, { error: 'Sesión inválida.' });
      let body;
      try { body = await req.json(); } catch { return reply(400, { error: 'Solicitud inválida.' }); }
      if (!body || Object.keys(body).length !== 1 || !uuid.test(body.notification_id)) return reply(400, { error: 'Envíe únicamente notification_id.' });

      // Modo prueba por defecto. Sin destinatario verificado no se reclama ni envía.
      const mode = env('NOTIFICATION_MODE') || 'test';
      const testEmail = env('NOTIFICATION_TEST_EMAIL');
      const brevoKey = env('BREVO_API_KEY'), sender = env('SENDER_EMAIL'), senderName = env('SENDER_NAME');
      const appUrl = env('APP_URL') || 'https://farmacontrol-urrutia.netlify.app/';
      if (!brevoKey || !email.test(sender || '') || !senderName ||
        !['test', 'production'].includes(mode) ||
        (mode === 'test' && (!email.test(testEmail || '') || testEmail.toLowerCase() === dtEmail)) ||
        (appUrl && !/^https:\/\/[^\s]+$/.test(appUrl))) return reply(503, { error: 'Configuración de correo pendiente.' });

      const worker = createClient(url, env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false, autoRefreshToken: false } });
      const { data: n, error: claimError } = await worker.rpc('claim_notification', { p_id: body.notification_id, p_actor: identity.user.id });
      if (claimError) return reply(claimError.code === '42501' ? 403 : 409, { error: 'Notificación no autorizada o envío bloqueado. Actualice su estado.' });
      const recipient = mode === 'test' ? testEmail : n.recipient;
      let status = 'incierta', messageId = null, error = 'Resultado incierto. Revisar Brevo antes de repetir.';
      try {
        const response = await request('https://api.brevo.com/v3/smtp/email', {
          method: 'POST', signal: AbortSignal.timeout(15000),
          headers: { 'api-key': brevoKey, 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ sender: { name: senderName, email: sender }, to: [{ email: recipient }],
            ...message(n, appUrl), headers: { idempotencyKey: n.id } }),
        });
        const result = await response.json().catch(() => ({}));
        if (response.ok && typeof result.messageId === 'string') {
          status = 'enviada'; messageId = result.messageId; error = null;
        } else if (response.status >= 400 && response.status < 500 && response.status !== 408 && result.code !== 'duplicate_parameter') {
          status = 'fallida'; error = `Brevo rechazó el envío (HTTP ${response.status}).`;
        }
      } catch { /* Timeout/red: no repetir un correo que pudo haberse aceptado. */ }
      const { error: finishError } = await worker.rpc('finish_notification', {
        p_id: n.id, p_attempt: n.attempt_id, p_status: status,
        p_recipient: recipient, p_message_id: messageId, p_error: error,
      });
      if (finishError) return reply(503, { error: 'Resultado pendiente de conciliación. No repita el envío.' });
      return reply(200, { status, recipient, error });
    } catch { return reply(503, { error: 'Servicio de notificaciones no disponible. Actualice el estado antes de continuar.' }); }
  };
}
