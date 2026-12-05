import { shouldFinalize } from './ticketFlow.js';

type Sb = { from: (t: string) => any };

// Pasa a 'nuevo' los tickets 'recopilando' con 10+ min de silencio del cliente.
// El trigger de DB avisa al equipo al entrar en 'nuevo'.
export async function finalizeSilentTickets(supabase: Sb, now: Date): Promise<{ finalized: number }> {
  const { data, error } = await supabase
    .from('support_tickets')
    .select('id, status, clarifications_asked, last_client_message_at')
    .eq('status', 'recopilando');
  if (error) throw error;
  let finalized = 0;
  for (const t of data ?? []) {
    if (!t.last_client_message_at) continue;
    const state = {
      status: t.status,
      clarificationsAsked: t.clarifications_asked ?? 0,
      lastClientMessageAt: new Date(t.last_client_message_at),
    };
    if (!shouldFinalize(state, now)) continue;
    const { error: ue } = await supabase
      .from('support_tickets')
      .update({ status: 'nuevo', updated_at: now.toISOString() })
      .eq('id', t.id)
      .eq('status', 'recopilando');
    if (ue) throw ue;
    finalized++;
  }
  return { finalized };
}
