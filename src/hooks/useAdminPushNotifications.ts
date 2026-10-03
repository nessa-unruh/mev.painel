import { useEffect, useMemo, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { showBrowserNotification } from '@/lib/pushNotifications'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/components/ui/Toast'
import type { Profile } from '@/types'

type PushEventType = 'novos_cadastros' | 'novas_assinaturas' | 'cancelamentos'

interface AdminPushEvent {
  id: string
  type: PushEventType
  title: string
  body: string
  link: string
  createdAt: string
}

interface StoredPushState {
  lastDigestAt: string | null
  pending: AdminPushEvent[]
  seen: string[]
}

interface ProfileRow {
  id?: string
  full_name?: string | null
  email?: string | null
}

interface SubscriptionRow {
  id?: string
  user_id?: string | null
  status?: string | null
}

const PREF_KEYS: Record<PushEventType, string> = {
  novos_cadastros: 'push_novos_cadastros',
  novas_assinaturas: 'push_novas_assinaturas',
  cancelamentos: 'push_cancelamentos',
}

const STORAGE_PREFIX = 'mev-admin-push-state:'
const POLL_INTERVAL_MS = 30_000
const DIGEST_INTERVALS: Record<string, number> = {
  diario: 24 * 60 * 60 * 1000,
  semanal: 7 * 24 * 60 * 60 * 1000,
}

function loadState(key: string): StoredPushState {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return { lastDigestAt: null, pending: [], seen: [] }
    const parsed = JSON.parse(raw) as Partial<StoredPushState>
    return {
      lastDigestAt: typeof parsed.lastDigestAt === 'string' ? parsed.lastDigestAt : null,
      pending: Array.isArray(parsed.pending) ? parsed.pending : [],
      seen: Array.isArray(parsed.seen) ? parsed.seen.filter((item): item is string => typeof item === 'string') : [],
    }
  } catch {
    return { lastDigestAt: null, pending: [], seen: [] }
  }
}

function saveState(key: string, state: StoredPushState) {
  try {
    localStorage.setItem(key, JSON.stringify({ ...state, seen: state.seen.slice(-200), pending: state.pending.slice(-100) }))
  } catch {
    // ignore localStorage failures
  }
}

function formatUser(row: ProfileRow | null | undefined, fallback?: string | null) {
  return row?.full_name || row?.email || fallback || 'Usuário'
}

export function useAdminPushNotifications(logoUrl?: string) {
  const { profile: authProfile } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()
  const processingRef = useRef(false)
  const lastPollAtRef = useRef(new Date().toISOString())
  const userLabelCacheRef = useRef(new Map<string, string>())

  const { data: profile } = useQuery<Profile | null>({
    queryKey: ['me'],
    enabled: !!authProfile?.id,
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return null
      const { data } = await supabase.from('profiles').select('*').eq('id', user.id).single()
      return (data as Profile | null) ?? null
    },
  })

  const prefs = (profile?.notification_prefs ?? {}) as Record<string, unknown>
  const prefsKey = useMemo(() => JSON.stringify({
    cadastros: prefs.push_novos_cadastros === true,
    assinaturas: prefs.push_novas_assinaturas === true,
    cancelamentos: prefs.push_cancelamentos === true,
    frequency: typeof prefs.push_frequency === 'string' ? prefs.push_frequency : 'imediato',
  }), [prefs])

  useEffect(() => {
    if (!profile?.id) return

    const enabled = (type: PushEventType) => prefs[PREF_KEYS[type]] === true
    if (!enabled('novos_cadastros') && !enabled('novas_assinaturas') && !enabled('cancelamentos')) return

    const storageKey = `${STORAGE_PREFIX}${profile.id}`
    const frequency = typeof prefs.push_frequency === 'string' ? prefs.push_frequency : 'imediato'

    const deliver = (event: AdminPushEvent) => {
      showBrowserNotification(event.title, {
        body: event.body,
        tag: event.id,
        icon: logoUrl || undefined,
      }, () => navigate(event.link))
      toast('success', `${event.title}: ${event.body}`)
    }

    const deliverDigest = (events: AdminPushEvent[]) => {
      if (events.length === 0) return
      const title = events.length === 1 ? events[0].title : `${events.length} novas notificações`
      const body = events.length === 1
        ? events[0].body
        : `${events.slice(0, 3).map((event) => event.title).join(' · ')}${events.length > 3 ? ` e mais ${events.length - 3}` : ''}`
      const firstEvent = events[0]
      showBrowserNotification(title, {
        body,
        tag: `digest-${Date.now()}`,
        icon: logoUrl || undefined,
      }, () => navigate(firstEvent.link))
      toast('success', `${title}: ${body}`)
    }

    const flushDueDigest = () => {
      const state = loadState(storageKey)
      if (state.pending.length === 0) return
      const interval = DIGEST_INTERVALS[frequency]
      const due = frequency === 'imediato'
        || !interval
        || !state.lastDigestAt
        || Date.now() - new Date(state.lastDigestAt).getTime() >= interval
      if (!due) return
      const events = state.pending
      state.pending = []
      state.lastDigestAt = new Date().toISOString()
      saveState(storageKey, state)
      deliverDigest(events)
    }

    const enqueue = (event: AdminPushEvent) => {
      if (!enabled(event.type)) return
      const state = loadState(storageKey)
      if (state.seen.includes(event.id)) return
      state.seen.push(event.id)

      if (frequency === 'imediato') {
        saveState(storageKey, state)
        deliver(event)
        return
      }

      state.pending.push(event)
      saveState(storageKey, state)
      flushDueDigest()
    }

    const getUserLabel = async (userId?: string | null) => {
      if (!userId) return 'Usuário'
      const cached = userLabelCacheRef.current.get(userId)
      if (cached) return cached
      const { data } = await supabase.from('profiles').select('full_name, email').eq('id', userId).maybeSingle()
      const label = formatUser(data as ProfileRow | null, userId)
      userLabelCacheRef.current.set(userId, label)
      return label
    }

    const handleProfile = (row: ProfileRow) => {
      if (!row.id) return
      enqueue({
        id: `profile-created-${row.id}`,
        type: 'novos_cadastros',
        title: 'Novo cadastro',
        body: `${formatUser(row)} acabou de se cadastrar`,
        link: `/usuarios/${row.id}`,
        createdAt: new Date().toISOString(),
      })
    }

    const handleSubscription = async (row: SubscriptionRow) => {
      if (!row.id) return
      const status = String(row.status ?? '').toLowerCase()
      const userLabel = await getUserLabel(row.user_id)

      if (status === 'active' || status === 'trialing') {
        enqueue({
          id: `subscription-active-${row.id}`,
          type: 'novas_assinaturas',
          title: 'Nova assinatura',
          body: `${userLabel} iniciou uma assinatura`,
          link: row.user_id ? `/usuarios/${row.user_id}` : '/assinaturas/lista',
          createdAt: new Date().toISOString(),
        })
      }

      if (status === 'canceled' || status === 'cancelled') {
        enqueue({
          id: `subscription-canceled-${row.id}`,
          type: 'cancelamentos',
          title: 'Assinatura cancelada',
          body: `${userLabel} cancelou a assinatura`,
          link: row.user_id ? `/usuarios/${row.user_id}` : '/assinaturas/lista',
          createdAt: new Date().toISOString(),
        })
      }
    }

    const poll = async () => {
      if (processingRef.current) return
      processingRef.current = true
      const since = lastPollAtRef.current
      lastPollAtRef.current = new Date().toISOString()

      try {
        const [profilesResult, newSubscriptionsResult, updatedSubscriptionsResult] = await Promise.all([
          supabase.from('profiles').select('id, full_name, email, created_at').gt('created_at', since).order('created_at', { ascending: true }),
          supabase.from('subscriptions').select('id, user_id, status, created_at, updated_at').gt('created_at', since).order('created_at', { ascending: true }),
          supabase.from('subscriptions').select('id, user_id, status, created_at, updated_at').gt('updated_at', since).order('updated_at', { ascending: true }),
        ])

        for (const row of profilesResult.data ?? []) {
          handleProfile(row as ProfileRow)
        }

        const subscriptions = [
          ...(newSubscriptionsResult.data ?? []),
          ...(updatedSubscriptionsResult.data ?? []),
        ] as SubscriptionRow[]

        for (const row of subscriptions) {
          await handleSubscription(row)
        }
      } finally {
        processingRef.current = false
      }
    }

    flushDueDigest()
    lastPollAtRef.current = new Date().toISOString()
    void poll()

    const channel = supabase
      .channel(`admin-push-${profile.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'profiles' }, (payload) => {
        handleProfile(payload.new as ProfileRow)
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'subscriptions' }, (payload) => {
        void handleSubscription(payload.new as SubscriptionRow)
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'subscriptions' }, (payload) => {
        void handleSubscription(payload.new as SubscriptionRow)
      })
      .subscribe()

    const interval = window.setInterval(() => {
      void poll()
    }, POLL_INTERVAL_MS)

    return () => {
      window.clearInterval(interval)
      void supabase.removeChannel(channel)
    }
  }, [profile?.id, prefsKey, logoUrl, navigate, toast])
}
