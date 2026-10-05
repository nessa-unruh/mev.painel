import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Crown, Calendar, CreditCard, RefreshCw, Pencil, Trash2, FileText, MessageCircle, Camera, Heart, Clock, BookOpen, Smartphone, LogIn } from 'lucide-react'
import { addMonths, addYears } from 'date-fns'
import clsx from 'clsx'
import { supabase } from '@/lib/supabase'
import { fmtDate, fmtDateTime, fmtCurrency } from '@/lib/format'
import { logActivity } from '@/lib/activityLog'
import { Button } from '@/components/ui/Button'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { Badge } from '@/components/ui/Badge'
import { Input, Textarea } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { DataTable, Column } from '@/components/ui/DataTable'
import { Pagination } from '@/components/ui/Pagination'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import type { Profile, Subscription, Plan, Payment, Assessment, Post, Comment, Like, UserEvent } from '@/types'

const TABS = ['Dados', 'Assinatura', 'Histórico', 'Avaliações', 'Atividade', 'Posts']
const HISTORY_PAGE = 7

function computeExpiresAt(status: string, plan: Plan | null) {
  if (status !== 'active' || !plan) return null
  const now = new Date()
  switch (plan.billing_period) {
    case 'monthly':
      return addMonths(now, 1).toISOString()
    case 'quarterly':
      return addMonths(now, 3).toISOString()
    case 'semiannual':
      return addMonths(now, 6).toISOString()
    case 'annual':
      return addYears(now, 1).toISOString()
    default:
      return addMonths(now, 1).toISOString()
  }
}

export default function UsuarioDetalhe() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const qc = useQueryClient()
  const { toast } = useToast()
  const [tab, setTab] = useState('Dados')
  const [editing, setEditing] = useState(false)
  const [historyPage, setHistoryPage] = useState(1)
  const [historyFilter, setHistoryFilter] = useState('30')
  const [changePlan, setChangePlan] = useState(false)
  const [selectedPlanId, setSelectedPlanId] = useState('')
  const [deactivateOpen, setDeactivateOpen] = useState(false)

  useEffect(() => {
    const t = searchParams.get('tab')
    if (t && TABS.includes(t)) setTab(t)
  }, [searchParams])

  if (!id) return <p className="text-text-secondary">Usuário não encontrado</p>

  const { data: profile } = useQuery({
    queryKey: ['profile', id],
    queryFn: async () => {
      const { data } = await supabase.from('profiles').select('*').eq('id', id).single()
      return data as Profile | null
    },
  })

  const { data: subscription } = useQuery({
    queryKey: ['subscription-user', id],
    queryFn: async () => {
      const { data } = await supabase
        .from('subscriptions')
        .select('*')
        .eq('user_id', id)
        .order('updated_at', { ascending: false })
        .order('created_at', { ascending: false })
      const rows = (data ?? []) as Subscription[]
      return rows.find((s) => s.status?.toLowerCase() === 'active') ?? rows[0] ?? null
    },
  })

  useEffect(() => {
    const channel = supabase
      .channel(`subscription-user-${id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'subscriptions', filter: `user_id=eq.${id}` }, () => {
        qc.invalidateQueries({ queryKey: ['subscription-user', id] })
        qc.invalidateQueries({ queryKey: ['subscriptions'] })
        qc.invalidateQueries({ queryKey: ['usuarios'] })
      })
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [id, qc])

  useEffect(() => {
    if (changePlan) setSelectedPlanId(subscription?.plan_id ?? '')
  }, [changePlan, subscription?.plan_id])

  const { data: plan } = useQuery({
    queryKey: ['plan', subscription?.plan_id],
    enabled: !!subscription?.plan_id,
    queryFn: async () => {
      const { data } = await supabase.from('plans').select('*').eq('id', subscription!.plan_id!).single()
      return data as Plan | null
    },
  })

  const { data: payments = [] } = useQuery({
    queryKey: ['payments-user', id],
    queryFn: async () => {
      const { data } = await supabase.from('payments').select('*').eq('user_id', id).order('created_at', { ascending: false })
      return (data ?? []) as Payment[]
    },
  })

  const { data: assessments = [] } = useQuery({
    queryKey: ['assessments-user', id],
    queryFn: async () => {
      const { data } = await supabase.from('assessments').select('*').eq('user_id', id).order('created_at', { ascending: false })
      return (data ?? []) as Assessment[]
    },
  })

  const { data: posts = [] } = useQuery({
    queryKey: ['posts-user', id],
    queryFn: async () => {
      const { data } = await supabase.from('posts').select('*').eq('user_id', id).order('created_at', { ascending: false })
      return (data ?? []) as Post[]
    },
  })

  const { data: comments = [] } = useQuery({
    queryKey: ['comments-user', id],
    queryFn: async () => {
      const { data } = await supabase.from('comments').select('*').eq('user_id', id).order('created_at', { ascending: false })
      return (data ?? []) as Comment[]
    },
  })

  const { data: likes = [] } = useQuery({
    queryKey: ['likes-user', id],
    queryFn: async () => {
      const { data } = await supabase.from('likes').select('*').eq('user_id', id)
      return (data ?? []) as Like[]
    },
  })

  const { data: userEvents = [] } = useQuery({
    queryKey: ['user-events', id],
    queryFn: async () => {
      const { data } = await supabase.from('user_events').select('*').eq('user_id', id).order('created_at', { ascending: false })
      return (data ?? []) as UserEvent[]
    },
  })

  const { data: plans = [] } = useQuery({
    queryKey: ['plans-list'],
    queryFn: async () => {
      const { data } = await supabase.from('plans').select('*')
      return (data ?? []) as Plan[]
    },
  })

  const timeline = [
    ...posts.map((p) => ({ id: p.id, type: 'post' as const, label: 'Publicou um post', date: p.created_at, icon: FileText, detail: p.content.slice(0, 60) })),
    ...comments.map((c) => ({ id: c.id, type: 'comment' as const, label: 'Comentou em um post', date: c.created_at, icon: MessageCircle, detail: c.content.slice(0, 60) })),
    ...assessments.map((a) => ({ id: a.id, type: 'assessment' as const, label: 'Realizou uma avaliação', date: a.created_at, icon: Camera, detail: a.photo_url ? 'Com foto' : 'Sem foto' })),
    ...payments.map((p) => ({ id: p.id, type: 'payment' as const, label: `Pagamento ${p.status}`, date: p.created_at, icon: CreditCard, detail: fmtCurrency(p.amount_cents) })),
    ...(subscription ? [{ id: subscription.id, type: 'subscription' as const, label: 'Assinatura criada', date: subscription.created_at, icon: Crown, detail: subscription.plan ?? '—' }] : []),
    ...userEvents.map(userEventToTimeline),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())

  const lastActivity = timeline[0]?.date ?? null
  const totalInteractions = posts.length + comments.length + likes.length + assessments.length + payments.length + userEvents.length + (subscription ? 1 : 0)

  const sessionSeconds = userEvents
    .filter((e) => e.event_type === 'session_time')
    .reduce((s, e) => s + Number(e.metadata?.duration_seconds ?? 0), 0)
  const fmtDuration = (seconds: number) => {
    const h = Math.floor(seconds / 3600)
    const m = Math.floor((seconds % 3600) / 60)
    const sec = seconds % 60
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
  }

  const logins = userEvents.filter((e) => e.event_type === 'login').length
  const tipsRead = userEvents.filter((e) => e.event_type === 'tip_read').length
  const screensViewed = userEvents.filter((e) => e.event_type === 'screen_view').length

  const filteredActivity = timeline.filter((a) => {
    const days = Number(historyFilter)
    if (!days) return true
    const d = new Date(a.date)
    const limit = new Date()
    limit.setDate(limit.getDate() - days)
    return d >= limit
  })

  const [formData, setFormData] = useState<Partial<Profile>>({})

  useEffect(() => {
    if (profile) setFormData(profile)
  }, [profile])

  useEffect(() => {
    const isAdminUser = ['admin', 'superadmin'].includes(profile?.role ?? '')
    const allowed = isAdminUser ? ['Dados', 'Histórico', 'Atividade', 'Posts'] : TABS
    if (!allowed.includes(tab)) setTab('Dados')
  }, [profile?.role, tab])

  const updateProfile = useMutation({
    mutationFn: async (p: Partial<Profile>) => {
      const { error } = await supabase.from('profiles').update(p).eq('id', id)
      if (error) throw error
      await logActivity('profiles', id, 'update', { updated_fields: Object.keys(p) })
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['profile', id] }); setEditing(false); toast('success', 'Dados salvos') },
    onError: (e) => toast('error', `Erro: ${e.message}`),
  })

  const savePlan = useMutation({
    mutationFn: async (planId: string) => {
      const selected = plans.find((p) => p.id === planId)
      if (!selected) throw new Error('Plano não encontrado')
      if (subscription?.id) {
        const inactive = ['canceled', 'expired'].includes(subscription.status?.toLowerCase() ?? '')
        const { data, error } = await supabase
          .from('subscriptions')
          .update({
            plan_id: planId,
            plan: selected.name,
            updated_at: new Date().toISOString(),
            ...(inactive ? { status: 'active', auto_renew: true, expires_at: computeExpiresAt('active', selected) } : {}),
          })
          .eq('id', subscription.id)
          .select('id')
        if (error) throw error
        if (!data?.length) throw new Error('Assinatura não atualizada. Verifique as permissões de administrador no Supabase.')
        await logActivity('subscriptions', subscription.id, 'update', { plan_id: planId, reactivated: inactive })
      } else {
        const { data, error } = await supabase.from('subscriptions').insert({
          user_id: id,
          plan_id: planId,
          plan: selected.name,
          status: 'active',
          store: 'manual',
          auto_renew: true,
          expires_at: computeExpiresAt('active', selected),
        }).select('id').single()
        if (error) throw error
        await logActivity('subscriptions', data.id, 'create', { plan_id: planId })
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['subscription-user', id] })
      qc.invalidateQueries({ queryKey: ['subscriptions'] })
      qc.invalidateQueries({ queryKey: ['usuarios'] })
      setChangePlan(false)
      toast('success', 'Assinatura salva')
    },
    onError: (e) => toast('error', `Erro: ${e.message}`),
  })

  const deactivateSubscription = useMutation({
    mutationFn: async () => {
      if (!subscription?.id) throw new Error('Assinatura não encontrada')
      const { data, error } = await supabase
        .from('subscriptions')
        .update({ status: 'canceled', auto_renew: false, expires_at: null, updated_at: new Date().toISOString() })
        .eq('id', subscription.id)
        .select('id')
      if (error) throw error
      if (!data?.length) throw new Error('Assinatura não desativada. Verifique as permissões de administrador no Supabase.')
      await logActivity('subscriptions', subscription.id, 'update', { status: 'canceled', auto_renew: false, expires_at: null })
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['subscription-user', id] })
      qc.invalidateQueries({ queryKey: ['subscriptions'] })
      qc.invalidateQueries({ queryKey: ['usuarios'] })
      setDeactivateOpen(false)
      toast('success', 'Assinatura desativada')
    },
    onError: (e) => toast('error', `Erro: ${e.message}`),
  })

  const deletePost = useMutation({
    mutationFn: async (postId: string) => {
      const { error: likesError } = await supabase.from('likes').delete().eq('post_id', postId)
      if (likesError) throw likesError
      const { error: commentsError } = await supabase.from('comments').delete().eq('post_id', postId)
      if (commentsError) throw commentsError
      const { error } = await supabase.from('posts').delete().eq('id', postId)
      if (error) throw error
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['posts-user', id] }); toast('success', 'Post removido') },
    onError: (e) => toast('error', `Erro: ${e.message}`),
  })

  function userEventToTimeline(e: UserEvent) {
    const seconds = Number(e.metadata?.duration_seconds ?? 0)
    switch (e.event_type) {
      case 'login':
        return { id: e.id, type: 'login' as const, label: 'Login no app', date: e.created_at, icon: LogIn, detail: '—' }
      case 'screen_view':
        return { id: e.id, type: 'screen' as const, label: 'Acessou tela', date: e.created_at, icon: Smartphone, detail: (e.metadata?.screen as string) ?? '—' }
      case 'tip_read':
        return { id: e.id, type: 'tip' as const, label: 'Leu artigo', date: e.created_at, icon: BookOpen, detail: (e.metadata?.title as string) ?? (e.metadata?.tip_id as string) ?? '—' }
      case 'session_time':
        return { id: e.id, type: 'session' as const, label: `Sessão de ${seconds}s`, date: e.created_at, icon: Clock, detail: `Duração: ${seconds}s` }
      default:
        return { id: e.id, type: 'event' as const, label: 'Evento', date: e.created_at, icon: Clock, detail: '—' }
    }
  }

  if (!profile) return <p className="text-text-secondary">Carregando…</p>

  const fullName = profile.full_name ?? '—'
  const planName = plan?.name ?? subscription?.plan ?? '—'
  const subscriptionInactive = ['canceled', 'expired'].includes(subscription?.status?.toLowerCase() ?? '')
  const planActionLabel = !subscription ? 'Vincular plano' : subscriptionInactive ? 'Reativar/alterar plano' : 'Alterar plano'
  const isPremium = plan ? plan.price_cents > 0 && !plan.name.toLowerCase().includes('gratuito') : (subscription?.plan?.toLowerCase().includes('premium') ?? false)
  const isAdmin = ['admin', 'superadmin'].includes(profile.role ?? '')
  const tabs = isAdmin ? ['Dados', 'Histórico', 'Atividade', 'Posts'] : TABS

  const paymentColumns: Column<Payment>[] = [
    { key: 'created_at', header: 'Data', sortable: true, sortValue: (p) => p.created_at, render: (p) => fmtDate(p.created_at) },
    { key: 'amount', header: 'Valor', render: (p) => fmtCurrency(p.amount_cents) },
    { key: 'status', header: 'Status', render: (p) => <Badge status={p.status} /> },
    { key: 'receipt', header: 'Recibo', render: () => <Button variant="ghost" className="text-caption py-1 px-2" disabled title="Sem recibo disponível">Baixar</Button> },
  ]

  function saveDados(e: React.FormEvent) {
    e.preventDefault()
    const { id: _id, created_at, updated_at, ...rest } = formData
    updateProfile.mutate(rest)
  }

  return (
    <div className="flex flex-col gap-3">
      <Breadcrumb items={[{ label: 'Usuários', to: '/usuarios' }, { label: fullName }]} />
      <div className="flex items-center gap-2">
        <Button variant="ghost" className="w-fit" iconLeft={<ArrowLeft size={14} />} onClick={() => navigate(-1)}>Voltar</Button>
        <Button variant="secondary" iconLeft={<Pencil size={14} />} onClick={() => navigate(`/usuarios/${id}/editar`)}>Editar</Button>
      </div>

      <div className="flex flex-col gap-4 rounded-md border border-border bg-surface p-4 shadow-xs">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            {profile.avatar_url ? (
              <img src={profile.avatar_url} className="h-16 w-16 rounded-pill object-cover" />
            ) : (
              <span className="flex h-16 w-16 items-center justify-center rounded-pill bg-accent text-h3">{(fullName || '?').slice(0, 1)}</span>
            )}
            <div>
              <h1 className="text-h2 font-display">{fullName}</h1>
              <p className="text-body text-text-secondary">{profile.email ?? '—'}</p>
              <div className="mt-1 flex gap-2">
                <Badge tone={isAdmin ? 'sage' : (isPremium ? 'sage' : 'gray')} className="w-fit">{isAdmin ? (profile.role === 'superadmin' ? 'Superadmin' : 'Admin') : (isPremium ? 'Premium' : 'Gratuito')}</Badge>
                <Badge status={profile.status ?? 'active'} />
              </div>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-md bg-background p-3">
              <div className="text-h3 font-display">{totalInteractions}</div>
              <div className="text-caption text-text-secondary">Total de interações</div>
            </div>
            <div className="rounded-md bg-background p-3">
              <div className="text-h3 font-display text-sm">{lastActivity ? fmtDateTime(lastActivity) : '—'}</div>
              <div className="text-caption text-text-secondary">Última atividade</div>
            </div>
            <div className="rounded-md bg-background p-3">
              <div className="text-h3 font-display">{fmtDate(profile.created_at)}</div>
              <div className="text-caption text-text-secondary">Cadastro</div>
            </div>
          </div>
        </div>

        <div className="flex border-b border-border">
          {tabs.map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={clsx(
                'px-4 py-2 text-small font-medium transition-colors border-b-2 -mb-[2px]',
                tab === t ? 'border-primary text-primary' : 'border-transparent text-text-secondary hover:text-text-primary',
              )}
            >
              {t}
            </button>
          ))}
        </div>

        {tab === 'Dados' && (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-md border border-border bg-background p-3">
                <div className="mb-2 flex items-center justify-between">
                  <h2 className="text-body font-medium text-text-primary">Dados pessoais</h2>
                  {!editing && <Button className="text-caption py-1 px-2" variant="secondary" onClick={() => { setFormData(profile); setEditing(true) }}>Editar</Button>}
                </div>
                {!editing ? (
                  <div className="grid grid-cols-2 gap-2 text-small text-text-secondary">
                    <p><strong className="text-text-primary">Nome:</strong> {profile.full_name ?? '—'}</p>
                    <p><strong className="text-text-primary">E-mail:</strong> {profile.email ?? '—'}</p>
                    <p><strong className="text-text-primary">Telefone:</strong> {profile.phone ?? '—'}</p>
                    <p><strong className="text-text-primary">Data de nascimento:</strong> {fmtDate(profile.birth_date)}</p>
                    <p><strong className="text-text-primary">CPF:</strong> {profile.cpf ?? '—'}</p>
                    <p><strong className="text-text-primary">Gênero:</strong> {profile.gender ?? '—'}</p>
                  </div>
                ) : (
                  <form onSubmit={saveDados} className="grid grid-cols-2 gap-2">
                    <Input label="Nome" value={formData.full_name ?? ''} onChange={(e) => setFormData({ ...formData, full_name: e.target.value })} />
                    <Input label="E-mail" value={formData.email ?? ''} onChange={(e) => setFormData({ ...formData, email: e.target.value })} />
                    <Input label="Telefone" value={formData.phone ?? ''} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} />
                    <Input label="Data de nascimento" type="date" value={formData.birth_date?.slice(0, 10) ?? ''} onChange={(e) => setFormData({ ...formData, birth_date: e.target.value })} />
                    <Input label="CPF" value={formData.cpf ?? ''} onChange={(e) => setFormData({ ...formData, cpf: e.target.value })} />
                    <Input label="Gênero" value={formData.gender ?? ''} onChange={(e) => setFormData({ ...formData, gender: e.target.value })} />
                    <div className="col-span-2 flex gap-2 pt-2">
                      <Button type="submit" loading={updateProfile.isPending}>Salvar</Button>
                      <Button type="button" variant="secondary" onClick={() => setEditing(false)}>Cancelar</Button>
                    </div>
                  </form>
                )}
              </div>

              <div className="rounded-md border border-border bg-background p-3">
                <h2 className="text-body font-medium text-text-primary mb-2">Endereço</h2>
                {!editing ? (
                  <div className="grid grid-cols-2 gap-2 text-small text-text-secondary">
                    <p className="col-span-2"><strong className="text-text-primary">Rua:</strong> {profile.address_street ?? '—'}</p>
                    <p><strong className="text-text-primary">Cidade:</strong> {profile.address_city ?? '—'}</p>
                    <p><strong className="text-text-primary">Estado:</strong> {profile.address_state ?? '—'}</p>
                    <p className="col-span-2"><strong className="text-text-primary">CEP:</strong> {profile.address_zip ?? '—'}</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <Input className="col-span-2" label="Rua" value={formData.address_street ?? ''} onChange={(e) => setFormData({ ...formData, address_street: e.target.value })} />
                    <Input label="Cidade" value={formData.address_city ?? ''} onChange={(e) => setFormData({ ...formData, address_city: e.target.value })} />
                    <Input label="Estado" value={formData.address_state ?? ''} onChange={(e) => setFormData({ ...formData, address_state: e.target.value })} />
                    <Input className="col-span-2" label="CEP" value={formData.address_zip ?? ''} onChange={(e) => setFormData({ ...formData, address_zip: e.target.value })} />
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-md border border-border bg-background p-3">
              <h2 className="text-body font-medium text-text-primary mb-2">Observações</h2>
              {!editing ? (
                <p className="text-small text-text-secondary">{profile.notes ?? 'Sem observações.'}</p>
              ) : (
                <Textarea label="Observações" value={formData.notes ?? ''} onChange={(e) => setFormData({ ...formData, notes: e.target.value })} />
              )}
            </div>
          </div>
        )}

        {tab === 'Assinatura' && (
          <div className="flex flex-col gap-3">
            <div className="rounded-md border border-border bg-background p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Crown size={24} className="text-primary" />
                  <div>
                    <h2 className="text-h3 font-display">{planName}</h2>
                    <p className="text-small text-text-secondary">{subscription ? `Status: ${subscription.status}` : 'Sem assinatura ativa'}</p>
                    {subscription?.store && <p className="text-caption text-text-secondary">Origem: {subscription.store}</p>}
                  </div>
                </div>
                <div className="flex gap-2">
                  <Badge status={subscription?.status ?? 'inactive'} />
                  <Button className="text-caption py-1 px-2" onClick={() => setChangePlan(true)} variant="secondary">{planActionLabel}</Button>
                  {subscription && !subscriptionInactive && (
                    <Button className="text-caption py-1 px-2" variant="danger" onClick={() => setDeactivateOpen(true)}>Desativar</Button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-5 gap-3">
              <div className="rounded-md border border-border bg-background p-3 text-center">
                <div className="text-h3 font-display">{subscription ? `#EV-${subscription.id.slice(0, 6).toUpperCase()}` : '—'}</div>
                <div className="text-caption text-text-secondary">Código de assinatura</div>
              </div>
              <div className="rounded-md border border-border bg-background p-3 text-center">
                <div className="text-h3 font-display">{plan ? fmtCurrency(plan.price_cents) : '—'}</div>
                <div className="text-caption text-text-secondary">Valor</div>
              </div>
              <div className="rounded-md border border-border bg-background p-3 text-center">
                <div className="text-h3 font-display">{subscription?.expires_at ? fmtDate(subscription.expires_at) : '—'}</div>
                <div className="text-caption text-text-secondary">Próxima cobrança</div>
              </div>
              <div className="rounded-md border border-border bg-background p-3 text-center">
                <div className="text-h3 font-display">{subscription ? fmtDate(subscription.created_at) : '—'}</div>
                <div className="text-caption text-text-secondary">Início</div>
              </div>
              <div className="rounded-md border border-border bg-background p-3 text-center">
                <div className="text-h3 font-display">{subscription ? (subscription.auto_renew === null ? 'Não disponível' : subscription.auto_renew ? 'Sim' : 'Não') : '—'}</div>
                <div className="text-caption text-text-secondary">Renovação automática</div>
              </div>
            </div>

            <h3 className="text-body font-medium text-text-primary">Histórico de pagamentos</h3>
            <DataTable
              columns={paymentColumns}
              rows={payments}
              rowKey={(p) => p.id}
              pageSize={5}
              emptyMessage="Nenhum pagamento encontrado"
            />

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-md border border-border bg-background p-3">
                <h3 className="text-small font-medium text-text-primary mb-1">Próximas cobranças</h3>
                <div className="flex items-center gap-2">
                  <Calendar size={16} className="text-primary" />
                  <span className="text-body">{subscription?.expires_at ? fmtDate(subscription.expires_at) : '—'}</span>
                  <Badge status={subscription?.status === 'active' ? 'active' : 'pending'} />
                </div>
              </div>
              <div className="rounded-md border border-border bg-background p-3">
                <h3 className="text-small font-medium text-text-primary mb-1">Renovação automática</h3>
                <div className="flex items-center gap-2 text-body text-text-secondary">
                  <RefreshCw size={16} className="text-primary" />
                  <span>{subscription ? (subscription.auto_renew === null ? 'Dado não disponível' : subscription.auto_renew ? 'Ativa' : 'Desativada') : '—'}</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'Histórico' && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <Select
                className="w-44"
                value={historyFilter}
                onChange={(e) => { setHistoryFilter(e.target.value); setHistoryPage(1) }}
                options={[
                  { value: '7', label: 'Últimos 7 dias' },
                  { value: '30', label: 'Últimos 30 dias' },
                  { value: '90', label: 'Últimos 90 dias' },
                  { value: '', label: 'Todo o período' },
                ]}
              />
            </div>
            <table className="w-full text-body">
              <thead>
                <tr className="border-b border-border text-left text-small text-text-secondary">
                  <th className="px-3 py-2">Data</th>
                  <th className="px-3 py-2">Tipo</th>
                  <th className="px-3 py-2">Detalhe</th>
                </tr>
              </thead>
              <tbody>
                {filteredActivity.length === 0 ? (
                  <tr><td colSpan={3} className="px-3 py-8 text-center text-text-secondary">Nenhum registro encontrado</td></tr>
                ) : filteredActivity.slice((historyPage - 1) * HISTORY_PAGE, historyPage * HISTORY_PAGE).map((a) => (
                  <tr key={a.id} className="border-b border-border last:border-0">
                    <td className="px-3 py-2">{fmtDateTime(a.date)}</td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        {(() => { const Icon = a.icon; return <Icon size={14} className="text-primary" /> })()}
                        <span>{a.label}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2 text-text-secondary">{a.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pagination page={historyPage} total={filteredActivity.length} pageSize={HISTORY_PAGE} onPageChange={setHistoryPage} />
          </div>
        )}

        {tab === 'Atividade' && (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              <div className="rounded-md border border-border bg-background p-4 text-center">
                <div className="text-h3 font-display">{posts.length}</div>
                <div className="text-caption text-text-secondary flex items-center justify-center gap-1"><FileText size={14} /> Posts</div>
              </div>
              <div className="rounded-md border border-border bg-background p-4 text-center">
                <div className="text-h3 font-display">{comments.length}</div>
                <div className="text-caption text-text-secondary flex items-center justify-center gap-1"><MessageCircle size={14} /> Comentários</div>
              </div>
              <div className="rounded-md border border-border bg-background p-4 text-center">
                <div className="text-h3 font-display">{likes.length}</div>
                <div className="text-caption text-text-secondary flex items-center justify-center gap-1"><Heart size={14} /> Curtidas</div>
              </div>
              <div className="rounded-md border border-border bg-background p-4 text-center">
                <div className="text-h3 font-display">{assessments.length}</div>
                <div className="text-caption text-text-secondary flex items-center justify-center gap-1"><Camera size={14} /> Avaliações</div>
              </div>
              <div className="rounded-md border border-border bg-background p-4 text-center">
                <div className="text-h3 font-display">{payments.length}</div>
                <div className="text-caption text-text-secondary flex items-center justify-center gap-1"><CreditCard size={14} /> Pagamentos</div>
              </div>
              <div className="rounded-md border border-border bg-background p-4 text-center">
                <div className="text-h3 font-display">{subscription ? 'Ativa' : '—'}</div>
                <div className="text-caption text-text-secondary flex items-center justify-center gap-1"><Crown size={14} /> Assinatura</div>
              </div>
            </div>
            <div className="rounded-md border border-border bg-background p-4 text-center">
              <div className="text-h3 font-display">{lastActivity ? fmtDateTime(lastActivity) : '—'}</div>
              <div className="text-caption text-text-secondary">Última atividade registrada</div>
            </div>
            <h3 className="text-body font-medium text-text-primary">Atividade no app</h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="rounded-md border border-border bg-background p-4 text-center">
                <div className="text-h3 font-display">{logins}</div>
                <div className="text-caption text-text-secondary flex items-center justify-center gap-1"><LogIn size={14} /> Logins</div>
              </div>
              <div className="rounded-md border border-border bg-background p-4 text-center">
                <div className="text-h3 font-display">{tipsRead}</div>
                <div className="text-caption text-text-secondary flex items-center justify-center gap-1"><BookOpen size={14} /> Artigos lidos</div>
              </div>
              <div className="rounded-md border border-border bg-background p-4 text-center">
                <div className="text-h3 font-display">{screensViewed}</div>
                <div className="text-caption text-text-secondary flex items-center justify-center gap-1"><Smartphone size={14} /> Telas</div>
              </div>
              <div className="rounded-md border border-border bg-background p-4 text-center">
                <div className="text-h3 font-display">{fmtDuration(sessionSeconds)}</div>
                <div className="text-caption text-text-secondary flex items-center justify-center gap-1"><Clock size={14} /> Tempo de uso</div>
              </div>
            </div>
          </div>
        )}

        {tab === 'Avaliações' && (
          <div className="flex flex-col gap-3">
            {assessments.length === 0 ? (
              <p className="text-text-secondary">Nenhuma avaliação encontrada.</p>
            ) : (
              assessments.map((a) => (
                <div key={a.id} className="rounded-md border border-border bg-background p-3">
                  <div className="mb-2 flex items-center justify-between text-small text-text-secondary">
                    <span>{fmtDate(a.created_at)}</span>
                    {a.photo_url && <a href={a.photo_url} target="_blank" rel="noreferrer" className="text-primary hover:underline">Ver foto</a>}
                  </div>
                  {a.ai_response ? formatAssessment(a.ai_response) : <p className="text-text-secondary">Sem resultado da IA.</p>}
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'Posts' && (
          <div className="flex flex-col gap-3">
            {posts.length === 0 ? (
              <p className="text-text-secondary">Nenhum post encontrado.</p>
            ) : (
              posts.map((p) => (
                <div key={p.id} className="rounded-md border border-border bg-background p-3">
                  <div className="mb-2 flex items-center justify-between text-small text-text-secondary">
                    <span>{fmtDateTime(p.created_at)}</span>
                    <Button
                      variant="ghost"
                      className="text-caption text-red-600 hover:text-red-700"
                      onClick={() => deletePost.mutate(p.id)}
                      loading={deletePost.isPending}
                    >
                      <Trash2 size={14} /> Excluir
                    </Button>
                  </div>
                  <p className="text-body text-text-primary whitespace-pre-wrap">{p.content}</p>
                  {p.image_url && <img src={p.image_url} alt="" className="mt-2 max-h-60 rounded-md object-cover" />}
                </div>
              ))
            )}
          </div>
        )}
      </div>

      <Modal open={changePlan} onClose={() => setChangePlan(false)} title={planActionLabel} width="max-w-sm">
        <div className="flex flex-col gap-3">
          {subscriptionInactive && (
            <p className="text-small text-text-secondary">
              Escolha o plano desejado. Ao confirmar, a assinatura será reativada e uma nova vigência será calculada.
            </p>
          )}
          {plans.length === 0 ? (
            <p className="text-text-secondary">Nenhum plano cadastrado.</p>
          ) : (
            <Select
              placeholder="Selecione um plano"
              value={selectedPlanId}
              onChange={(e) => setSelectedPlanId(e.target.value)}
              options={plans.map((p) => ({ value: p.id, label: `${p.name} (${fmtCurrency(p.price_cents)})` }))}
            />
          )}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setChangePlan(false)}>Cancelar</Button>
            <Button onClick={() => savePlan.mutate(selectedPlanId)} loading={savePlan.isPending} disabled={!selectedPlanId || plans.length === 0}>
              {subscriptionInactive ? 'Reativar' : 'Confirmar'}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal open={deactivateOpen} onClose={() => setDeactivateOpen(false)} title="Desativar assinatura" width="max-w-sm">
        <div className="flex flex-col gap-3">
          <p className="text-body text-text-secondary">
            A assinatura será marcada como cancelada, a renovação automática será desativada e a vigência será encerrada.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeactivateOpen(false)}>Voltar</Button>
            <Button variant="danger" onClick={() => deactivateSubscription.mutate()} loading={deactivateSubscription.isPending}>
              Desativar assinatura
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

function formatAssessment(response: Record<string, unknown>): React.ReactNode {
  return (
    <div className="space-y-1 text-small text-text-secondary">
      {Object.entries(response).map(([k, v]) => (
        <div key={k}>
          <strong className="capitalize text-text-primary">{k.replace(/_/g, ' ')}:</strong>{' '}
          {typeof v === 'string' ? v : JSON.stringify(v)}
        </div>
      ))}
    </div>
  )
}
