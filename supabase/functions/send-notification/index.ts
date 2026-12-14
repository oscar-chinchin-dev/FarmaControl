import { createClient } from 'npm:@supabase/supabase-js@2';
import { createHandler } from './handler.mjs';

// Las credenciales administrativas permanecen exclusivamente en el servidor.
Deno.serve(createHandler({ env: name => Deno.env.get(name), createClient, fetch }));
