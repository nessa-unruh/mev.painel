import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Download, Users, CreditCard, XCircle, AlertCircle, ArrowUpRight, ArrowDownRight } from 'lucide-react'
import {
  format, subDays, startOfDay, endOfDay, parseISO, isWithinInterval,
  startOfWeek, subWeeks,
} from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { ResponsiveContainer, LineChart as RLineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RTooltip, Legend } from 'recharts'
import clsx from 'clsx'
import { supabase } from '@/lib/supabase'
import { fmtCurrency, fmtDate } from '@/lib/format'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Select'
import { DateRangePicker, DateRange } from '@/components/ui/DateRangePicker'
import { DataTable, Column } from '@/components/ui/DataTable'
import { Badge } from '@/components/ui/Badge'
import { PlanDonutChart } from '@/components/ui/Charts'
import { EmptyState } from '@/components/ui/Misc'
import type { Subscription, Plan, Profile } from '@/types'

type Row = Subscription & {
  profile: Pick<Profile, 'id' | 'full_name' | 'email'> | null
  planObj: Plan | null
}

const STATUS_OPTIONS = [
  { value: '', label: 'Todos os status' },
  { value: 'active', label: 'Ativa' },
  { value: 'canceled', label: 'Cancelada' },
  { value: 'expired', label: 'Expirada' },
]

const PERIOD_OPTIONS = [
  { value: '7', label: 'Últimos 7 dias' },
  { value: '30', label: 'Últimos 30 dias' },
  { value: '90', label: 'Últimos 90 dias' },
  { value: '', label: 'Todo o período' },
]

function calcTrend(current: number, previous: number) {
  return previous > 0 ? ((current - previous) / previous) * 100 : 0
}

function StatCard({
  label, value, icon: Icon, iconBg, iconColor, trend,
}: {
  label: string
  value: string
  icon: React.ElementType
  iconBg: string
  iconColor: string
  trend: { value: number; label: string }
}) {
  const positive = trend.value >= 0
  return (
    <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
      <div className="flex items-start gap-3">
        <span className={clsx('flex h-10 w-10 shrink-0 items-center justify-center rounded-md', iconBg, iconColor)}>
          <Icon size={18} />
        </span>
        <div>
          <div className="text-small text-text-secondary">{label}</div>
          <div className="text-h3 font-display text-text-primary">{value}</div>
          <div className={clsx('mt-1 flex items-center gap-1 text-caption', positive ? 'text-emerald-600' : 'text-red-600')}>
            {positive ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
            <span>{positive ? '+' : ''}{trend.value.toFixed(1)}% {trend.label}</span>
          </div>
        </div>
      </div>
    </div>
  )
}

function EvolutionChart({ data }: { data: { label: string; ativas: number; novas: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <RLineChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#EAE6DF" />
        <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6B6F6B' }} />
        <YAxis tick={{ fontSize: 11, fill: '#6B6F6B' }} />
        <RTooltip />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Line type="monotone" dataKey="ativas" name="Ativas" stroke="#455B54" strokeWidth={2} dot={{ r: 2 }} />
        <Line type="monotone" dataKey="novas" name="Novas" stroke="#8B5CF6" strokeWidth={2} dot={{ r: 2 }} />
      </RLineChart>
    </ResponsiveContainer>
  )
}

function inPeriod(d: string | null, start: Date, end: Date) {
  if (!d) return false
  return isWithinInterval(parseISO(d), { start, end })
}

export default function RelatorioAssinaturas() {
  const [period, setPeriod] = useState<string>('30')
  const [range, setRange] = useState<DateRange>({
    start: startOfDay(subDays(new Date(), 29)),
    end: endOfDay(new Date()),
    label: 'Últimos 30 dias',
  })
  const [planFilter, setPlanFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')

  const { start, end, prevStart, prevEnd } = useMemo(() => {
    let s = range.start
    let e = range.end
    if (period) {
      e = endOfDay(new Date())
      s = startOfDay(subDays(e, Number(period) - 1))
    }
    const duration = e.getTime() - s.getTime()
    const prevEnd = new Date(s.getTime())
    const prevStart = new Date(s.getTime() - duration)
    return { start: s, end: e, prevStart, prevEnd }
  }, [period, range])

  const { data: rows = [], isLoading } = useQuery<Row[]>({
    queryKey: ['relatorio-assinaturas', start.toISOString(), end.toISOString()],
    queryFn: async () => {
      const { data: subs } = await supabase
        .from('subscriptions')
        .select('*')
        .gte('created_at', prevStart.toISOString())
        .lte('created_at', end.toISOString())
        .order('created_at', { ascending: false })

      const list = (subs ?? []) as Subscription[]
      const { data: plansData } = await supabase.from('plans').select('*')
      const plans = (plansData ?? []) as Plan[]
      const planMap = new Map(plans.map((p) => [p.id, p]))

      const ids = [...new Set(list.map((s) => s.user_id))]
      let profiles: Pick<Profile, 'id' | 'full_name' | 'email'>[] = []
      if (ids.length) {
        const { data } = await supabase.from('profiles').select('id, full_name, email').in('id', ids)
        profiles = (data ?? []) as typeof profiles
      }

      return list.map((s) => ({
        ...s,
        profile: profiles.find((p) => p.id === s.user_id) ?? null,
        planObj: planMap.get(s.plan_id ?? '') ?? null,
      })) as Row[]
    },
  })

  const { data: plans = [] } = useQuery<Plan[]>({
    queryKey: ['relatorio-assinaturas-plans'],
    queryFn: async () => {
      const { data } = await supabase.from('plans').select('*').order('price_cents')
      return (data ?? []) as Plan[]
    },
  })

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      const matchesPlan = !planFilter || r.plan_id === planFilter || r.plan === planFilter
      const matchesStatus = !statusFilter || r.status === statusFilter
      return matchesPlan && matchesStatus
    })
  }, [rows, planFilter, statusFilter])

  const currentRows = useMemo(() => filtered.filter((r) => inPeriod(r.created_at, start, end)), [filtered, start, end])
  const prevRows = useMemo(() => rows.filter((r) => inPeriod(r.created_at, prevStart, prevEnd)), [rows, prevStart, prevEnd])

  const totalCurrent = currentRows.length
  const totalPrev = prevRows.length
  const activeCurrent = currentRows.filter((r) => r.status === 'active').length
  const activePrev = prevRows.filter((r) => r.status === 'active').length
  const canceledCurrent = currentRows.filter((r) => r.status === 'canceled').length
  const canceledPrev = prevRows.filter((r) => r.status === 'canceled').length
  const expiredCurrent = currentRows.filter((r) => r.status === 'expired').length
  const expiredPrev = prevRows.filter((r) => r.status === 'expired').length

  const evolutionData = useMemo(() => {
    const points: { label: string; ativas: number; novas: number }[] = []
    const endDate = endOfDay(new Date())
    for (let i = 11; i >= 0; i--) {
      const s = startOfWeek(subWeeks(endDate, i))
      const e = endOfDay(subDays(s, -6))
      const ativas = filtered.filter((r) => r.status === 'active' && inPeriod(r.created_at, s, e)).length
      const novas = filtered.filter((r) => inPeriod(r.created_at, s, e)).length
      points.push({ label: format(s, 'dd/MM', { locale: ptBR }), ativas, novas })
    }
    return points
  }, [filtered])

  const donutData = useMemo(() => {
    const map: Record<string, number> = {}
    currentRows.forEach((r) => {
      const name = r.planObj?.name ?? r.plan ?? 'Desconhecido'
      map[name] = (map[name] ?? 0) + 1
    })
    return Object.entries(map).map(([name, value]) => ({ name, value }))
  }, [currentRows])

  function exportCsv() {
    const header = 'id;usuario;plano;valor;status;data'
    const lines = currentRows.map((r) =>
      [
        r.id,
        r.profile?.full_name ?? r.profile?.email ?? r.user_id,
        r.planObj?.name ?? r.plan ?? '—',
        String((r.planObj?.price_cents ?? 0) / 100).replace('.', ','),
        r.status,
        fmtDate(r.created_at),
      ].join(';'),
    )
    const blob = new Blob(['\uFEFF' + header + '\n' + lines.join('\n')], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'relatorio-assinaturas.csv'
    a.click()
  }

  const planOptions = [{ value: '', label: 'Todos os planos' }, ...plans.map((p) => ({ value: p.id, label: p.name }))]

  const tableColumns: Column<Row>[] = [
    {
      key: 'user',
      header: 'Usuário',
      render: (r) => r.profile?.full_name ?? r.profile?.email ?? r.user_id.slice(0, 8),
    },
    {
      key: 'plan',
      header: 'Plano',
      render: (r) => r.planObj?.name ?? r.plan ?? '—',
    },
    {
      key: 'price',
      header: 'Valor',
      render: (r) => fmtCurrency(r.planObj?.price_cents),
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
      <Breadcrumb items={[{ label: 'Financeiro', to: '/financeiro' }, { label: 'Relatório de assinaturas' }]} />
      <h1 className="text-h2 font-display text-text-primary">Relatório de assinaturas</h1>

      <div className="flex flex-wrap items-end gap-3">
        <Select
          className="w-44"
          label="Período"
          value={period}
          onChange={(e) => {
            const v = e.target.value
            setPeriod(v)
            if (v) {
              const days = Number(v)
              setRange({
                start: startOfDay(subDays(new Date(), days - 1)),
                end: endOfDay(new Date()),
                label: PERIOD_OPTIONS.find((o) => o.value === v)?.label ?? 'Personalizado',
              })
            }
          }}
          options={PERIOD_OPTIONS}
        />
        <DateRangePicker value={range} onChange={setRange} />
        <Select
          className="w-48"
          label="Plano"
          value={planFilter}
          onChange={(e) => setPlanFilter(e.target.value)}
          options={planOptions}
        />
        <Select
          className="w-44"
          label="Status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          options={STATUS_OPTIONS}
        />
        <Button variant="secondary" iconLeft={<Download size={16} />} onClick={exportCsv}>
          Exportar relatório
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total de assinaturas"
          value={String(totalCurrent)}
          icon={Users}
          iconBg="bg-blue-50"
          iconColor="text-blue-600"
          trend={{ value: calcTrend(totalCurrent, totalPrev), label: 'vs. período anterior' }}
        />
        <StatCard
          label="Assinaturas ativas"
          value={String(activeCurrent)}
          icon={CreditCard}
          iconBg="bg-emerald-50"
          iconColor="text-emerald-600"
          trend={{ value: calcTrend(activeCurrent, activePrev), label: 'vs. período anterior' }}
        />
        <StatCard
          label="Cancelamentos"
          value={String(canceledCurrent)}
          icon={XCircle}
          iconBg="bg-red-50"
          iconColor="text-red-600"
          trend={{ value: calcTrend(canceledCurrent, canceledPrev), label: 'vs. período anterior' }}
        />
        <StatCard
          label="Expiradas"
          value={String(expiredCurrent)}
          icon={AlertCircle}
          iconBg="bg-amber-50"
          iconColor="text-amber-600"
          trend={{ value: calcTrend(expiredCurrent, expiredPrev), label: 'vs. período anterior' }}
        />
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
          <div className="mb-3">
            <h2 className="text-h3 font-display text-text-primary">Evolução das assinaturas</h2>
            <p className="text-small text-text-secondary">Ativas vs. novas nas últimas 12 semanas.</p>
          </div>
          {evolutionData.some((d) => d.ativas > 0 || d.novas > 0) ? (
            <EvolutionChart data={evolutionData} />
          ) : (
            <div className="h-[240px]">
              <EmptyState icon={Users} title="Sem dados" description="Nenhuma assinatura no período selecionado." />
            </div>
          )}
        </div>

        <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
          <div className="mb-3">
            <h2 className="text-h3 font-display text-text-primary">Distribuição por plano</h2>
            <p className="text-small text-text-secondary">Proporção de assinaturas por plano.</p>
          </div>
          {donutData.length > 0 ? (
            <PlanDonutChart data={donutData} />
          ) : (
            <div className="h-[260px]">
              <EmptyState icon={CreditCard} title="Sem dados" description="Nenhuma assinatura para exibir." />
            </div>
          )}
        </div>
      </div>

      <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
        <div className="mb-3">
          <h2 className="text-h3 font-display text-text-primary">Assinaturas recentes</h2>
          <p className="text-small text-text-secondary">Últimas assinaturas filtradas no período.</p>
        </div>
        <DataTable
          columns={tableColumns}
          rows={currentRows.slice(0, 20)}
          rowKey={(r) => r.id}
          loading={isLoading}
        />
      </div>
    </div>
  )
}
