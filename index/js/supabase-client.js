/* SDK v2 cargado mediante el script CDN de index.html, sin compilación. */
if (!window.supabase?.createClient) throw new Error('No se pudo cargar Supabase. Revise su conexión y recargue la página.');
const { createClient } = window.supabase;

export const SUPABASE_URL = 'https://mzfxwqaazkzjbuohztgr.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_P-5oJmANSwQarXhMQieKsA_Fp-NKn6x';

// La publishable key es pública. La autorización depende de Auth, RLS y las RPC.
export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    storageKey: 'farmacontrol-supabase-auth',
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});
