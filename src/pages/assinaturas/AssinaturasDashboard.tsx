import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { CreditCard, Users, XCircle, AlertCircle, ArrowRight, ArrowUpRight, ArrowDownRight, List, Layers, Shield } from 'lucide-react'
import { format, subMonths, subDays, startOfMonth, endOfMonth, startOfDay, endOfDay, startOfWeek, endOfWeek, isWithinInterval, parseISO } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { supabase } from '@/lib/supabase'
import { fmtCurrency, fmtDate } from '@/lib/format'
import { RevenueAreaChart, PlanDonutChart } from '@/components/ui/Charts'
import { DataTable, Column } from '@/components/ui/DataTable'
import { Badge } from '@/components/ui/Badge'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/Misc'
import type { Payment, Subscription, Plan, Profile } from '@/types'

type SubscriptionRow = Subscription & { profile?: Pick<Profile, 'full_name' | 'email'> | null; planName?: string | null; priceCents?: number | null }

type Period = '7' | '30' | '90' | ''

function inPeriod(d: string | null, start: Date, end: Date) {
  if (!d) return false
  const date = parseISO(d)
  return isWithinInterval(date, { start, end })
}

function StatCard({
  label, value, icon: Icon, iconBg, iconColor, trend,
}: {
  label: string
  value: string
  icon: React.ElementType
  iconBg: string
  iconColor: string
  trend?: { value: number; label: string }
}) {
  const positive = trend ? trend.value >= 0 : true
  return (
    <div className="relative w-full rounded-md border border-border bg-surface p-4 shadow-xs">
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
    </div>
  )
}

export default function AssinaturasDashboard() {
  const navigate = useNavigate()
  const [chartPeriod, setChartPeriod] = useState<Period>('30')

  const now = new Date()
  const currentMonthStart = startOfMonth(now)
  const currentMonthEnd = endOfMonth(now)
  const prevMonthStart = startOfMonth(subMonths(now, 1))
  const prevMonthEnd = endOfMonth(prevMonthStart)

  const chartWindow = useMemo(() => {
    if (chartPeriod === '') return { days: 365, start: subDays(now, 365) }
    return { days: Number(chartPeriod), start: subDays(now, Number(chartPeriod) - 1) }
  }, [chartPeriod, now])

  const { data: subscriptions = [] } = useQuery({
    queryKey: ['assinaturas-dashboard-subs'],
    queryFn: async () => {
      const { data } = await supabase.from('subscriptions').select('*').gte('created_at', prevMonthStart.toISOString()).order('created_at', { ascending: false })
      return (data ?? []) as Subscription[]
    },
  })

  const { data: payments = [] } = useQuery({
    queryKey: ['assinaturas-dashboard-payments', chartWindow.start],
    queryFn: async () => {
      const { data } = await supabase.from('payments').select('*').gte('created_at', chartWindow.start.toISOString())
      return (data ?? []) as Payment[]
    },
  })

  const { data: plans = [] } = useQuery({
    queryKey: ['assinaturas-dashboard-plans'],
    queryFn: async () => {
      const { data } = await supabase.from('plans').select('*')
      return (data ?? []) as Plan[]
    },
  })

  const { data: profiles = [] } = useQuery({
    queryKey: ['assinaturas-dashboard-profiles'],
    queryFn: async () => {
      const { data } = await supabase.from('profiles').select('id, full_name, email')
      return (data ?? []) as Pick<Profile, 'id' | 'full_name' | 'email'>[]
    },
  })

  const allSubscriptions = subscriptions

  const mrrCurrent = payments
    .filter((p) => inPeriod(p.paid_at ?? p.created_at, currentMonthStart, currentMonthEnd) && p.status === 'paid')
    .reduce((s, p) => s + p.amount_cents, 0)
  const mrrPrev = payments
    .filter((p) => inPeriod(p.paid_at ?? p.created_at, prevMonthStart, prevMonthEnd) && p.status === 'paid')
    .reduce((s, p) => s + p.amount_cents, 0)
  const mrrTrend = mrrPrev ? ((mrrCurrent - mrrPrev) / mrrPrev) * 100 : 0

  const activeCurrent = allSubscriptions.filter((s) => s.status === 'active' && s.created_at && inPeriod(s.created_at, currentMonthStart, currentMonthEnd)).length
  const activePrev = allSubscriptions.filter((s) => s.status === 'active' && s.created_at && inPeriod(s.created_at, prevMonthStart, prevMonthEnd)).length
  const activeTrend = activePrev ? ((activeCurrent - activePrev) / activePrev) * 100 : 0

  const canceledCurrent = allSubscriptions.filter((s) => s.status === 'canceled' && s.created_at && inPeriod(s.created_at, currentMonthStart, currentMonthEnd)).length
  const canceledPrev = allSubscriptions.filter((s) => s.status === 'canceled' && s.created_at && inPeriod(s.created_at, prevMonthStart, prevMonthEnd)).length
  const canceledTrend = canceledPrev ? ((canceledCurrent - canceledPrev) / canceledPrev) * 100 : 0

  const expiredCurrent = allSubscriptions.filter((s) => s.status === 'expired' && s.created_at && inPeriod(s.created_at, currentMonthStart, currentMonthEnd)).length
  const expiredPrev = allSubscriptions.filter((s) => s.status === 'expired' && s.created_at && inPeriod(s.created_at, prevMonthStart, prevMonthEnd)).length
  const expiredTrend = expiredPrev ? ((expiredCurrent - expiredPrev) / expiredPrev) * 100 : 0

  const chartData = useMemo(() => {
    const points: { label: string; value: number }[] = []
    const days = chartWindow.days
    const isLong = days > 30
    const end = endOfDay(now)
    const count = isLong ? Math.ceil(days / 7) : days
    for (let i = count - 1; i >= 0; i--) {
      let p: Date
      let q: Date
      if (isLong) {
        p = startOfWeek(subDays(end, i * 7))
        q = endOfWeek(p)
      } else {
        p = startOfDay(subDays(end, i))
        q = endOfDay(p)
      }
      const value = payments
        .filter((x) => inPeriod(x.paid_at ?? x.created_at, p, q) && x.status === 'paid')
        .reduce((s, x) => s + x.amount_cents, 0)
      points.push({
        label: isLong ? format(p, "dd/MM", { locale: ptBR }) : format(p, "dd/MM", { locale: ptBR }),
        value,
      })
    }
    return points
  }, [payments, chartWindow, now])

  const donutData = useMemo(() => {
    const active = allSubscriptions.filter((s) => s.status === 'active').length
    const expired = allSubscriptions.filter((s) => s.status === 'expired').length
    const canceled = allSubscriptions.filter((s) => s.status === 'canceled').length
    return [
      { name: 'Ativas', value: active },
      { name: 'Expiradas', value: expired },
      { name: 'Canceladas', value: canceled },
    ]
  }, [allSubscriptions])

  const recentRows: SubscriptionRow[] = useMemo(() => {
    return [...allSubscriptions]
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, 10)
      .map((s) => {
        const profile = profiles.find((p) => p.id === s.user_id) ?? null
        const plan = plans.find((p) => p.id === s.plan_id)
        return { ...s, profile, planName: plan?.name ?? s.plan ?? s.plan_id ?? '—', priceCents: plan?.price_cents ?? null }
      })
  }, [allSubscriptions, profiles, plans])

  const columns: Column<SubscriptionRow>[] = [
    {
      key: 'user',
      header: 'Usuário',
      render: (r) => r.profile?.full_name ?? r.profile?.email ?? r.user_id.slice(0, 8),
    },
    {
      key: 'plan',
      header: 'Plano',
      render: (r) => r.planName,
    },
    {
      key: 'price',
      header: 'Valor',
      render: (r) => fmtCurrency(r.priceCents ?? 0),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <Badge status={r.status}>{r.status}</Badge>,
    },
    {
      key: 'created_at',
      header: 'Data',
      sortable: true,
      sortValue: (r) => r.created_at,
      render: (r) => fmtDate(r.created_at),
    },
  ]

  return (
    <div className="flex flex-col gap-4">
      <Breadcrumb items={[{ label: 'Assinaturas' }]} />
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <h1 className="text-h2 font-display text-text-primary">Assinaturas</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" iconLeft={<List size={16} />} onClick={() => navigate('/assinaturas/lista')}>
            Lista
          </Button>
          <Button variant="secondary" iconLeft={<Layers size={16} />} onClick={() => navigate('/assinaturas/planos')}>
            Planos
          </Button>
          <Button variant="secondary" iconLeft={<Shield size={16} />} onClick={() => navigate('/assinaturas/permissoes')}>
            Permissões
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Receita recorrente" value={fmtCurrency(mrrCurrent)} icon={CreditCard} iconBg="bg-violet-50" iconColor="text-violet-600"
          trend={{ value: mrrTrend, label: 'vs. mês anterior' }}
        />
        <StatCard
          label="Assinantes ativos" value={String(activeCurrent)} icon={Users} iconBg="bg-emerald-50" iconColor="text-emerald-600"
          trend={{ value: activeTrend, label: 'vs. mês anterior' }}
        />
        <StatCard
          label="Cancelamentos" value={String(canceledCurrent)} icon={XCircle} iconBg="bg-red-50" iconColor="text-red-600"
          trend={{ value: canceledTrend, label: 'vs. mês anterior' }}
        />
        <StatCard
          label="Expirados" value={String(expiredCurrent)} icon={AlertCircle} iconBg="bg-amber-50" iconColor="text-amber-600"
          trend={{ value: expiredTrend, label: 'vs. mês anterior' }}
        />
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
          <div className="mb-1 flex items-center justify-between">
            <div>
              <h2 className="text-h3 font-display text-text-primary">Receita recorrente</h2>
              <p className="text-small text-text-secondary">Evolução da receita no período.</p>
            </div>
            <select
              value={chartPeriod}
              onChange={(e) => setChartPeriod(e.target.value as Period)}
              className="rounded-md border border-border bg-background px-2 py-1 text-small text-text-primary focus:outline-none focus:border-primary"
            >
              <option value="7">Últimos 7 dias</option>
              <option value="30">Últimos 30 dias</option>
              <option value="90">Últimos 90 dias</option>
              <option value="">Todo o período</option>
            </select>
          </div>
          {chartData.some((d) => d.value > 0) ? (
            <RevenueAreaChart data={chartData} />
          ) : (
            <div className="h-[260px]">
              <EmptyState icon={CreditCard} title="Sem dados de receita" description="Nenhum pagamento registrado no período selecionado." />
            </div>
          )}
        </div>

        <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
          <div className="mb-1">
            <h2 className="text-h3 font-display text-text-primary">Status das assinaturas</h2>
            <p className="text-small text-text-secondary">Distribuição entre ativas, expiradas e canceladas.</p>
          </div>
          {donutData.some((d) => d.value > 0) ? (
            <PlanDonutChart data={donutData} />
          ) : (
            <div className="h-[260px]">
              <EmptyState icon={Users} title="Sem assinaturas" description="Ainda não há assinaturas para exibir." />
            </div>
          )}
        </div>
      </div>

      <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-h3 font-display text-text-primary">Assinaturas recentes</h2>
          <button onClick={() => navigate('/assinaturas/lista')} className="text-small text-primary hover:underline flex items-center gap-1">
            Ver todas <ArrowRight size={12} />
          </button>
        </div>
        <DataTable
          columns={columns}
          rows={recentRows}
          rowKey={(r) => r.id}
          pageSize={10}
        />
      </div>
    </div>
  )
}
