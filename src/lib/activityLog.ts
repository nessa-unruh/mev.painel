import { supabase } from './supabase'

export async function logActivity(
  entityType: string,
  entityId: string | null,
  action: 'create' | 'update' | 'delete' | string,
  metadata: Record<string, unknown> = {},
) {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return
  await supabase.from('activity_log').insert({
    actor_id: user.id,
    entity_type: entityType,
    entity_id: entityId,
    action,
    metadata,
  })
}
