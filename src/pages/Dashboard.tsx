import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import {
  Users, CreditCard, HeartHandshake, FileText, ArrowRight, ArrowUpRight, ArrowDownRight,
  Plus, Activity, Newspaper, Crown,
} from 'lucide-react'
import {
  format, subMonths, subDays, startOfMonth, endOfMonth, startOfDay, endOfDay,
  isWithinInterval, parseISO, isAfter, isBefore, formatDistanceToNow,
} from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { supabase } from '@/lib/supabase'
import { fmtCurrency } from '@/lib/format'
import { useAuth } from '@/hooks/useAuth'
import { RevenueAreaChart, PlanDonutChart, PerformanceChart } from '@/components/ui/Charts'
import { DateRangePicker, type DateRange } from '@/components/ui/DateRangePicker'
import { EmptyState } from '@/components/ui/Misc'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import type { Payment, Subscription, CrmLead, Profile, Tip, Plan, UserEvent, Post, Comment } from '@/types'

const PAID_STATUSES = ['paid', 'succeeded', 'approved']

function inPeriod(d: string | null, start: Date, end: Date) {
  if (!d) return false
  const date = parseISO(d)
  return isWithinInterval(date, { start, end })
}

function StatCard({
  label, value, icon: Icon, iconBg, iconColor, trend, href,
}: {
  label: string
  value: string
  icon: React.ElementType
  iconBg: string
  iconColor: string
  trend?: { value: number; label: string }
  href?: string
}) {
  const nav = useNavigate()
  const positive = trend ? trend.value >= 0 : true
  return (
    <button
      onClick={href ? () => nav(href) : undefined}
      className="relative text-left w-full rounded-md border border-border bg-surface p-4 shadow-xs transition-shadow hover:shadow-sm"
    >
      <ArrowRight size={16} className="absolute right-3 top-3 text-text-secondary" />
      <div className="flex items-start gap-3">
        <span className={clsx('flex h-10 w-10 shrink-0 items-center justify-center rounded-md', iconBg, iconColor)}>
          <Icon size={18} />
        </span>
        <div>
          <div className="text-small text-text-secondary">{label}</div>
          <div className="text-h3 font-display text-text-primary">{value}</div>
          {trend && (
            <div className={clsx('mt-1 flex items-center gap-1 text-caption', positive ? 'text-emerald-600' : 'text-red-600')}>
              {positive ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
              <span>{positive ? '+' : ''}{trend.value.toFixed(1)}% {trend.label}</span>
            </div>
          )}
        </div>
      </div>
    </button>
  )
}

export default function Dashboard() {
  const { profile } = useAuth()
  const navigate = useNavigate()
  const [period, setPeriod] = useState<DateRange>(() => {
    const end = endOfDay(new Date())
    const start = startOfDay(subMonths(new Date(), 6))
    return { start, end, label: 'Últimos 6 meses' }
  })
  const [perfWindow, setPerfWindow] = useState<'7' | '30'>('7')

  const prevStart = useMemo(() => new Date(period.start.getTime() - (period.end.getTime() - period.start.getTime())), [period])
  const prevEnd = period.start

  const { data: payments = [] } = useQuery({
    queryKey: ['dash-payments', period.start, period.end],
    queryFn: async () => {
      const { data } = await supabase.from('payments').select('*').gte('created_at', prevStart.toISOString()).lte('created_at', period.end.toISOString())
      return (data ?? []) as Payment[]
    },
  })
  const { data: subs = [] } = useQuery({
    queryKey: ['dash-subs'],
    queryFn: async () => {
      const { data } = await supabase.from('subscriptions').select('*')
      return (data ?? []) as Subscription[]
    },
  })
  const { data: profiles = [] } = useQuery({
    queryKey: ['dash-profiles'],
    queryFn: async () => {
      const { data } = await supabase.from('profiles').select('*')
      return (data ?? []) as Profile[]
    },
  })
  const { data: leads = [] } = useQuery({
    queryKey: ['dash-leads'],
    queryFn: async () => {
      const { data } = await supabase.from('crm_leads').select('*')
      return (data ?? []) as CrmLead[]
    },
  })
  const { data: tips = [] } = useQuery({
    queryKey: ['dash-tips'],
    queryFn: async () => {
      const { data } = await supabase.from('tips').select('*')
      return (data ?? []) as Tip[]
    },
  })
  const { data: plans = [] } = useQuery({
    queryKey: ['dash-plans'],
    queryFn: async () => {
      const { data } = await supabase.from('plans').select('id, name')
      return (data ?? []) as Plan[]
    },
  })
  const { data: userEvents = [] } = useQuery({
    queryKey: ['dash-user-events'],
    queryFn: async () => {
      const { data } = await supabase.from('user_events').select('*').order('created_at', { ascending: false }).limit(50)
      return (data ?? []) as UserEvent[]
    },
  })
  const { data: posts = [] } = useQuery({
    queryKey: ['dash-posts'],
    queryFn: async () => {
      const { data } = await supabase.from('posts').select('id, user_id, content, created_at').order('created_at', { ascending: false }).limit(50)
      return (data ?? []) as Post[]
    },
  })
  const { data: comments = [] } = useQuery({
    queryKey: ['dash-comments'],
    queryFn: async () => {
      const { data } = await supabase.from('comments').select('id, user_id, content, created_at').order('created_at', { ascending: false }).limit(50)
      return (data ?? []) as Comment[]
    },
  })

  // KPIs
  const totalUsers = profiles.length
  const totalUsersPrev = profiles.filter((p) => p.created_at && isBefore(parseISO(p.created_at), prevEnd)).length
  const userTrend = totalUsersPrev ? ((totalUsers - totalUsersPrev) / totalUsersPrev) * 100 : 0

  const activeSubs = subs.filter((s) => s.status === 'active').length
  const activeSubsPrev = subs.filter((s) => s.status === 'active' && s.created_at && isBefore(parseISO(s.created_at), prevEnd)).length
  const subTrend = activeSubsPrev ? ((activeSubs - activeSubsPrev) / activeSubsPrev) * 100 : 0

  const revenueCurrent = payments
    .filter((p) => inPeriod(p.paid_at ?? p.created_at, period.start, period.end) && PAID_STATUSES.includes(p.status))
    .reduce((s, p) => s + p.amount_cents, 0)
  const revenuePrev = payments
    .filter((p) => inPeriod(p.paid_at ?? p.created_at, prevStart, prevEnd) && PAID_STATUSES.includes(p.status))
    .reduce((s, p) => s + p.amount_cents, 0)
  const revenueTrend = revenuePrev ? ((revenueCurrent - revenuePrev) / revenuePrev) * 100 : 0

  const newLeads = leads.filter((l) => inPeriod(l.created_at, period.start, period.end)).length
  const newLeadsPrev = leads.filter((l) => inPeriod(l.created_at, prevStart, prevEnd)).length
  const leadTrend = newLeadsPrev ? ((newLeads - newLeadsPrev) / newLeadsPrev) * 100 : 0

  const wonLeads = leads.filter((l) => l.stage === 'assinante' && inPeriod(l.created_at, period.start, period.end)).length
  const conversionRate = newLeads ? (wonLeads / newLeads) * 100 : 0
  const wonLeadsPrev = leads.filter((l) => l.stage === 'assinante' && inPeriod(l.created_at, prevStart, prevEnd)).length
  const newLeadsPrevForConv = leads.filter((l) => inPeriod(l.created_at, prevStart, prevEnd)).length || 1
  const conversionPrev = (wonLeadsPrev / newLeadsPrevForConv) * 100
  const conversionTrend = conversionPrev ? ((conversionRate - conversionPrev) / conversionPrev) * 100 : 0

  const publishedTips = tips.filter((t) => t.status === 'published').length

  // Receita evolução
  const monthsSpan = Math.ceil((period.end.getTime() - period.start.getTime()) / (1000 * 60 * 60 * 24 * 30))
  const revenueData = useMemo(() => {
    const points: { label: string; value: number }[] = []
    const isLong = monthsSpan > 2
    const n = isLong ? monthsSpan : Math.ceil((period.end.getTime() - period.start.getTime()) / (1000 * 60 * 60 * 24)) + 1
    for (let i = 0; i < n; i++) {
      const p = isLong ? startOfMonth(subMonths(endOfMonth(period.end), n - 1 - i)) : startOfDay(subDays(period.end, n - 1 - i))
      const q = isLong ? endOfMonth(p) : endOfDay(p)
      const value = payments
        .filter((x) => inPeriod(x.paid_at ?? x.created_at, p, q) && PAID_STATUSES.includes(x.status))
        .reduce((s, x) => s + x.amount_cents, 0)
      points.push({
        label: isLong ? format(p, 'MMM', { locale: ptBR }) : format(p, 'dd/MM', { locale: ptBR }),
        value,
      })
    }
    return points
  }, [period, payments, monthsSpan])

  // Donut por plano
  const donutData = useMemo(() => {
    const map: Record<string, number> = {}
    subs.filter((s) => s.status === 'active').forEach((s) => {
      const plan = plans.find((p) => p.id === s.plan_id)
      const name = plan?.name ?? s.plan ?? s.plan_id ?? 'Outro'
      map[name] = (map[name] ?? 0) + 1
    })
    return Object.entries(map).map(([name, value]) => ({ name, value }))
  }, [subs, plans])

  // Atividades do app
  const appActivities = useMemo(() => {
    const list: { id: string; user_id: string; text: string; created_at: string }[] = [
      ...userEvents.map((e) => {
        const seconds = Number(e.metadata?.duration_seconds ?? 0)
        switch (e.event_type) {
          case 'login':
            return { id: e.id, user_id: e.user_id, text: 'Fez login no app', created_at: e.created_at }
          case 'screen_view':
            return { id: e.id, user_id: e.user_id, text: `Acessou a tela: ${(e.metadata?.screen as string) ?? '—'}`, created_at: e.created_at }
          case 'tip_read':
            return { id: e.id, user_id: e.user_id, text: `Leu o artigo: ${(e.metadata?.title as string) ?? (e.metadata?.tip_id as string) ?? '—'}`, created_at: e.created_at }
          case 'session_time':
            return { id: e.id, user_id: e.user_id, text: `Usou o app por ${seconds}s`, created_at: e.created_at }
          default:
            return { id: e.id, user_id: e.user_id, text: 'Atividade no app', created_at: e.created_at }
        }
      }),
      ...posts.map((p) => ({ id: p.id, user_id: p.user_id, text: 'Publicou um post na comunidade', created_at: p.created_at })),
      ...comments.map((c) => ({ id: c.id, user_id: c.user_id, text: 'Comentou em um post', created_at: c.created_at })),
    ].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    return list
  }, [userEvents, posts, comments])

  // Usuários mais ativos
  const lastActivityByUser: Record<string, string> = {}
  const activityCountByUser: Record<string, number> = {}
  appActivities.forEach((a) => {
    if (!a.user_id || !a.created_at) return
    activityCountByUser[a.user_id] = (activityCountByUser[a.user_id] ?? 0) + 1
    if (!lastActivityByUser[a.user_id] || isAfter(parseISO(a.created_at), parseISO(lastActivityByUser[a.user_id]))) {
      lastActivityByUser[a.user_id] = a.created_at
    }
  })
  const activeUsers = useMemo(() => {
    return [...profiles]
      .map((p) => ({
        ...p,
        lastAccess: lastActivityByUser[p.id] ?? p.updated_at ?? p.created_at,
        activityCount: activityCountByUser[p.id] ?? 0,
        plan: subs.find((s) => s.user_id === p.id && s.status === 'active'),
      }))
      .sort((a, b) => {
        const timeDiff = new Date(b.lastAccess ?? '').getTime() - new Date(a.lastAccess ?? '').getTime()
        if (timeDiff !== 0) return timeDiff
        return b.activityCount - a.activityCount
      })
      .slice(0, 5)
  }, [profiles, lastActivityByUser, activityCountByUser, subs])

  // Atividades recentes
  const recentActivities = appActivities.slice(0, 5)

  // Performance
  const performanceData = useMemo(() => {
    const days = Number(perfWindow)
    const points: { label: string; users: number; subscriptions: number; revenue: number }[] = []
    for (let i = days - 1; i >= 0; i--) {
      const day = startOfDay(subDays(new Date(), i))
      const next = endOfDay(day)
      const users = profiles.filter((p) => p.created_at && isBefore(parseISO(p.created_at), next)).length
      const subscriptions = subs.filter((s) => s.created_at && isBefore(parseISO(s.created_at), next) && s.status === 'active').length
      const revenue = payments
        .filter((p) => inPeriod(p.paid_at ?? p.created_at, day, next) && PAID_STATUSES.includes(p.status))
        .reduce((s, p) => s + p.amount_cents, 0)
      points.push({
        label: format(day, 'dd/MM', { locale: ptBR }),
        users,
        subscriptions,
        revenue,
      })
    }
    return points
  }, [perfWindow, profiles, subs, payments])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-h2 font-display text-text-primary">Olá, {(profile?.full_name ?? 'Admin').split(' ')[0]}!</h1>
            <p className="text-body text-text-secondary">Aqui está um resumo da sua plataforma hoje.</p>
          </div>
          <DateRangePicker value={period} onChange={setPeriod} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard
          label="Total de usuários" value={String(totalUsers)} icon={Users} iconBg="bg-blue-50" iconColor="text-blue-600"
          trend={{ value: userTrend, label: 'vs. período anterior' }} href="/usuarios"
        />
        <StatCard
          label="Assinaturas ativas" value={String(activeSubs)} icon={Crown} iconBg="bg-emerald-50" iconColor="text-emerald-600"
          trend={{ value: subTrend, label: 'vs. período anterior' }} href="/assinaturas"
        />
        <StatCard
          label="Receita recorrente" value={fmtCurrency(revenueCurrent)} icon={CreditCard} iconBg="bg-violet-50" iconColor="text-violet-600"
          trend={{ value: revenueTrend, label: 'vs. período anterior' }} href="/financeiro"
        />
        <StatCard
          label="Novos leads" value={String(newLeads)} icon={HeartHandshake} iconBg="bg-amber-50" iconColor="text-amber-600"
          trend={{ value: leadTrend, label: 'vs. período anterior' }} href="/crm"
        />
        <StatCard
          label="Taxa de conversão" value={`${conversionRate.toFixed(1)}%`} icon={Activity} iconBg="bg-teal-50" iconColor="text-teal-600"
          trend={{ value: conversionTrend, label: 'vs. período anterior' }} href="/crm"
        />
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
          <div className="mb-1 flex items-center justify-between">
            <div>
              <h2 className="text-h3 font-display text-text-primary">Evolução da receita</h2>
              <p className="text-small text-text-secondary">Receita recorrente do período.</p>
            </div>
          </div>
          {revenueData.some((d) => d.value > 0) ? (
            <RevenueAreaChart data={revenueData} />
          ) : (
            <div className="h-[260px]">
              <EmptyState icon={CreditCard} title="Sem dados de receita" description="Nenhum pagamento registrado no período selecionado." />
            </div>
          )}
        </div>
        <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
          <div className="mb-1">
            <h2 className="text-h3 font-display text-text-primary">Distribuição de assinaturas</h2>
            <p className="text-small text-text-secondary">Planos ativos na plataforma.</p>
          </div>
          {donutData.length > 0 ? (
            <PlanDonutChart data={donutData} />
          ) : (
            <div className="h-[260px]">
              <EmptyState icon={CreditCard} title="Sem assinaturas ativas" description="Ainda não há assinaturas ativas para exibir." />
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-h4 font-display text-text-primary">Usuários mais ativos</h2>
            <button onClick={() => navigate('/usuarios')} className="text-small text-primary hover:underline flex items-center gap-1">
              Ver todos <ArrowRight size={12} />
            </button>
          </div>
          {activeUsers.length === 0 ? (
            <EmptyState icon={Users} title="Nenhum usuário ativo" description="Dados de acesso ainda não disponíveis." />
          ) : (
            <table className="w-full text-body">
              <thead className="text-small text-text-secondary text-left">
                <tr><th className="pb-2 font-medium">#</th><th className="pb-2 font-medium">Usuário</th><th className="pb-2 font-medium">Plano</th><th className="pb-2 font-medium text-right">Último acesso</th></tr>
              </thead>
              <tbody className="divide-y divide-border">
                {activeUsers.map((u, i) => (
                  <tr key={u.id} className="py-2">
                    <td className="py-2 text-text-secondary">{i + 1}</td>
                    <td className="py-2">
                      <div className="flex items-center gap-2">
                        {u.avatar_url ? (
                          <img src={u.avatar_url} className="h-6 w-6 rounded-pill object-cover" />
                        ) : (
                          <span className="flex h-6 w-6 items-center justify-center rounded-pill bg-accent text-caption">{(u.full_name ?? '?').slice(0, 1).toUpperCase()}</span>
                        )}
                        <span className="truncate">{u.full_name ?? u.email}</span>
                      </div>
                    </td>
                    <td className="py-2">{u.plan ? <Badge tone="sage">{u.plan.plan ?? 'Ativo'}</Badge> : <Badge>—</Badge>}</td>
                    <td className="py-2 text-right text-caption text-text-secondary">{u.lastAccess ? formatDistanceToNow(parseISO(u.lastAccess), { locale: ptBR, addSuffix: true }) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-h4 font-display text-text-primary">Atividades recentes</h2>
            <span className="text-small text-text-secondary">Últimas ações</span>
          </div>
          {recentActivities.length === 0 ? (
            <EmptyState icon={Newspaper} title="Sem atividades recentes" />
          ) : (
            <div className="flex flex-col gap-3">
              {recentActivities.map((a) => {
                const user = profiles.find((p) => p.id === a.user_id)
                return (
                  <div key={a.id} className="flex items-start gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-pill bg-primary/10 text-primary">
                      <Activity size={14} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-body text-text-primary truncate">
                        {user?.full_name || user?.email || 'Usuário'} · {a.text}
                      </p>
                      <p className="text-caption text-text-secondary">
                        {formatDistanceToNow(parseISO(a.created_at), { locale: ptBR, addSuffix: true })}
                      </p>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-h4 font-display text-text-primary">Performance da plataforma</h2>
            <select
              value={perfWindow} onChange={(e) => setPerfWindow(e.target.value as '7' | '30')}
              className="rounded-md border border-border bg-background px-2 py-1 text-small text-text-primary focus:outline-none focus:border-primary"
            >
              <option value="7">Últimos 7 dias</option>
              <option value="30">Últimos 30 dias</option>
            </select>
          </div>
          <PerformanceChart data={performanceData} />
        </div>
      </div>

      <div className="relative overflow-hidden rounded-2xl border border-border bg-gradient-to-r from-primary/10 to-emerald-900/10 p-6 shadow-xs">
        <div className="relative z-10 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-h4 font-display text-text-primary">Mais pessoas. Mais bem-estar.</h2>
            <p className="mt-1 text-body text-text-secondary max-w-lg">
              Continue criando, conectando e transformando vidas através do Método Energia Vital.
            </p>
          </div>
          <Button iconLeft={<Plus size={16} />} onClick={() => navigate('/conteudos/artigos/novo')}>
            Criar novo conteúdo
          </Button>
        </div>
        <svg className="absolute -right-8 -top-8 h-40 w-40 text-primary/10" viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15c-2.33 0-4.31-1.46-5.11-3.5h10.22c-.8 2.04-2.78 3.5-5.11 3.5zm2-10c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1z" />
        </svg>
      </div>
    </div>
  )
}
