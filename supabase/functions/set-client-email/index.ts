// ==============================================================================
// Edge Function: set-client-email
// CreAPP Innovation Hub
//
// Cambia el email de ingreso al portal del usuario cliente de una empresa.
// Actualiza auth.users (confirmado, para que siga pudiendo entrar con su clave),
// user_profiles y la credencial guardada para el equipo.
//
// Entrada:  { clientId, email }
// Salida:   { success: true, email }
//           { error, code? } con status 400 / 401 / 403 / 404 / 500
//
// SEGURIDAD: service_role es acceso total. Verificamos que quien llama tenga JWT
// válido y rol 'admin' o 'vendedor'. El target DEBE ser rol 'client' y miembro
// de ese clientId: nunca se puede tocar el email de un miembro del equipo.
// ==============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.99.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      return json({ error: 'Faltan variables de entorno en la función.' }, 500);
    }

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return json({ error: 'No autenticado: falta el token de sesión.' }, 401);
    }

    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const {
      data: { user: caller },
      error: callerError,
    } = await callerClient.auth.getUser();
    if (callerError || !caller) {
      return json({ error: 'Sesión inválida o expirada.' }, 401);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: callerProfile } = await admin
      .from('user_profiles')
      .select('role')
      .eq('id', caller.id)
      .single();
    if (callerProfile?.role !== 'admin' && callerProfile?.role !== 'vendedor') {
      return json(
        { error: 'No autorizado: solo el equipo puede gestionar el acceso de clientes.' },
        403
      );
    }

    // 1. Validación de entrada
    const payload = await req.json().catch(() => ({}));
    const clientId = String(payload?.clientId || '').trim();
    const email = String(payload?.email || '').trim().toLowerCase();

    if (!clientId) return json({ error: 'Falta el clientId.', code: 'missing_client' }, 400);
    if (!EMAIL_RE.test(email)) return json({ error: 'El email no es válido.', code: 'invalid_email' }, 400);

    // 2. Resolver el usuario cliente de esa empresa (preferimos el owner).
    const { data: members, error: memberError } = await admin
      .from('client_members')
      .select('user_id, role')
      .eq('client_id', clientId);
    if (memberError) return json({ error: memberError.message, code: 'lookup_failed' }, 500);
    const list = (members ?? []) as { user_id: string; role: string }[];
    if (list.length === 0) {
      return json({ error: 'Ese cliente todavía no tiene acceso dado de alta.', code: 'no_access' }, 404);
    }
    const target = list.find((m) => m.role === 'owner') ?? list[0];

    // 3. El target DEBE ser rol 'client'.
    const { data: targetProfile, error: profileError } = await admin
      .from('user_profiles')
      .select('role, email')
      .eq('id', target.user_id)
      .single();
    if (profileError || !targetProfile) {
      return json({ error: 'No se encontró el perfil del cliente.', code: 'profile_not_found' }, 404);
    }
    if (targetProfile.role !== 'client') {
      return json({ error: 'El usuario asociado no es un cliente; no se puede cambiar su email acá.', code: 'not_a_client' }, 403);
    }
    if ((targetProfile.email ?? '').toLowerCase() === email) {
      return json({ success: true, email });
    }

    // 4. El email nuevo no puede pertenecer a otro usuario (equipo u otro cliente).
    const { data: taken } = await admin
      .from('user_profiles')
      .select('id')
      .ilike('email', email)
      .neq('id', target.user_id)
      .limit(1);
    if ((taken ?? []).length > 0) {
      return json({ error: 'Ese email ya está en uso por otro usuario.', code: 'email_in_use' }, 409);
    }

    // 5. Cambiar el email de ingreso. email_confirm:true evita que quede pendiente
    //    de confirmación y el cliente no pueda entrar.
    const { error: updateError } = await admin.auth.admin.updateUserById(target.user_id, {
      email,
      email_confirm: true,
    });
    if (updateError) {
      const inUse = /already|registered|exists/i.test(updateError.message);
      return json({ error: inUse ? 'Ese email ya está en uso por otro usuario.' : updateError.message, code: inUse ? 'email_in_use' : 'update_failed' }, inUse ? 409 : 500);
    }

    // 6. Espejar en user_profiles y en la credencial guardada. Si falla, el login
    //    ya cambió: logueamos pero no abortamos.
    const { error: profUpd } = await admin.from('user_profiles').update({ email }).eq('id', target.user_id);
    if (profUpd) console.error('No se pudo actualizar user_profiles.email:', profUpd.message);
    const { error: credUpd } = await admin
      .from('client_portal_credentials')
      .update({ email, updated_at: new Date().toISOString(), updated_by: caller.id })
      .eq('client_id', clientId);
    if (credUpd) console.error('No se pudo actualizar la credencial del portal:', credUpd.message);

    return json({ success: true, email });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error inesperado.';
    return json({ error: message }, 500);
  }
});
