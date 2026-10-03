import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import {
  format, subMonths, startOfMonth, endOfMonth, startOfWeek, endOfWeek,
  isWithinInterval, parseISO, eachWeekOfInterval, eachMonthOfInterval,
} from 'date-fns'
import { ptBR } from 'date-fns/locale'
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RTooltip,
  PieChart, Pie, Cell, Legend,
} from 'recharts'
import { supabase } from '@/lib/supabase'
import { fmtCurrency } from '@/lib/format'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Select'
import { DataTable, Column } from '@/components/ui/DataTable'
import { DateRangePicker, DateRange } from '@/components/ui/DateRangePicker'
import type { Payment, Subscription, Plan } from '@/types'

const PAID = ['paid', 'succeeded', 'approved']
const REFUNDED = ['refunded', 'refund']

const CHART_COLORS = ['#455B54', '#8A9A92', '#C0BDB1']

function useDateRange() {
  const today = new Date()
  return useState<DateRange>({
    start: startOfMonth(subMonths(today, 5)),
    end: endOfMonth(today),
    label: 'Últimos 6 meses',
  })
}

export default function IndicadoresFaturamento() {
  const [dateRange, setDateRange] = useDateRange()
  const [granularity, setGranularity] = useState<'monthly' | 'weekly'>('monthly')

  const { data: payments = [], isLoading: loadingPayments } = useQuery({
    queryKey: ['payments', 'indicadores'],
    queryFn: async () => {
      const { data } = await supabase.from('payments').select('*').order('paid_at', { ascending: false })
      return (data ?? []) as Payment[]
    },
  })
  const { data: subs = [] } = useQuery({
    queryKey: ['subscriptions', 'indicadores'],
    queryFn: async () => {
      const { data } = await supabase.from('subscriptions').select('*')
      return (data ?? []) as Subscription[]
    },
  })
  const { data: plans = [] } = useQuery({
    queryKey: ['plans', 'indicadores'],
    queryFn: async () => {
      const { data } = await supabase.from('plans').select('*')
      return (data ?? []) as Plan[]
    },
  })

  const inRange = useMemo(() => {
    return payments.filter((p) => {
      const d = p.paid_at ? parseISO(p.paid_at) : null
      if (!d) return false
      return isWithinInterval(d, { start: dateRange.start, end: dateRange.end })
    })
  }, [payments, dateRange])

  const grossPayments = inRange.filter((p) => PAID.includes(p.status) || REFUNDED.includes(p.status))
  const paidPayments = inRange.filter((p) => PAID.includes(p.status))
  const refundedPayments = inRange.filter((p) => REFUNDED.includes(p.status))
  const recurringPaid = paidPayments.filter((p) => !!p.subscription_id)

  const gross = grossPayments.reduce((s, p) => s + p.amount_cents, 0)
  const net = paidPayments.reduce((s, p) => s + p.amount_cents, 0) - refundedPayments.reduce((s, p) => s + p.amount_cents, 0)
  const ticket = paidPayments.length ? paidPayments.reduce((s, p) => s + p.amount_cents, 0) / paidPayments.length : 0
  const recurring = recurringPaid.reduce((s, p) => s + p.amount_cents, 0)

  const intervals = useMemo(() => {
    if (granularity === 'monthly') {
      return eachMonthOfInterval({ start: dateRange.start, end: dateRange.end })
        .map((m) => ({ start: startOfMonth(m), end: endOfMonth(m), label: format(m, 'MMM/yy', { locale: ptBR }) }))
    }
    const weeks = eachWeekOfInterval({ start: dateRange.start, end: dateRange.end }, { weekStartsOn: 1 })
    return weeks.map((w, i) => ({
      start: startOfWeek(w, { weekStartsOn: 1 }),
      end: endOfWeek(w, { weekStartsOn: 1 }),
      label: `S${i + 1}`,
    }))
  }, [dateRange, granularity])

  const barData = useMemo(() => {
    return intervals.map((int) => {
      const intPaid = paidPayments.filter((p) => {
        const d = p.paid_at ? parseISO(p.paid_at) : null
        return d && isWithinInterval(d, { start: int.start, end: int.end })
      })
      const rec = intPaid.filter((p) => !!p.subscription_id).reduce((s, p) => s + p.amount_cents, 0)
      const nonRec = intPaid.filter((p) => !p.subscription_id).reduce((s, p) => s + p.amount_cents, 0)
      return { label: int.label, Recorrente: rec, 'Não recorrente': nonRec }
    })
  }, [intervals, paidPayments])

  const totalRevenue = paidPayments.reduce((s, p) => s + p.amount_cents, 0)
  const donutData = useMemo(() => {
    const rec = recurringPaid.reduce((s, p) => s + p.amount_cents, 0)
    const nonRec = totalRevenue - rec
    return [
      { name: 'Recorrente', value: rec },
      { name: 'Não recorrente', value: nonRec },
      { name: 'Outros', value: 0 },
    ]
  }, [recurringPaid, totalRevenue])

  const planRows = useMemo(() => {
    const planMap = new Map<string, { plan: Plan; subs: Subscription[]; payments: Payment[] }>()
    for (const plan of plans) {
      const planSubs = subs.filter((s) => s.plan_id === plan.id)
      const planPayments = paidPayments.filter((p) => p.subscription_id && planSubs.some((s) => s.id === p.subscription_id))
      planMap.set(plan.id, { plan, subs: planSubs, payments: planPayments })
    }
    const rows = [...planMap.values()].map(({ plan, subs: ps, payments: pp }) => ({
      id: plan.id,
      plan,
      subscriptions: ps.length,
      revenue: pp.reduce((s, p) => s + p.amount_cents, 0),
      share: 0,
    }))
    const totalPlanRevenue = rows.reduce((s, r) => s + r.revenue, 0)
    return rows.map((r) => ({ ...r, share: totalPlanRevenue ? (r.revenue / totalPlanRevenue) * 100 : 0 }))
  }, [plans, subs, paidPayments])

  const methodData = useMemo(() => {
    const map = new Map<string, number>()
    for (const p of paidPayments) {
      const m = p.payment_method || 'Outros'
      map.set(m, (map.get(m) || 0) + p.amount_cents)
    }
    const total = [...map.values()].reduce((s, v) => s + v, 0)
    return [...map.entries()]
      .map(([name, value]) => ({ name, value, percent: total ? (value / total) * 100 : 0 }))
      .sort((a, b) => b.value - a.value)
  }, [paidPayments])

  function exportReport() {
    const rows = planRows.map((r) => `${r.plan.name};${r.subscriptions};${(r.revenue / 100).toFixed(2).replace('.', ',')};${r.share.toFixed(1)}%`)
    const header = 'Plano;Assinaturas;Receita;Participação %'
    const blob = new Blob(['\uFEFF' + header + '\n' + rows.join('\n')], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `indicadores-faturamento-${format(new Date(), 'yyyyMMdd')}.csv`
    a.click()
  }

  const columns: Column<{ id: string; plan: Plan; subscriptions: number; revenue: number; share: number }>[] = [
    { key: 'plan', header: 'Plano', render: (r) => r.plan.name },
    { key: 'subscriptions', header: 'Assinaturas', sortValue: (r) => r.subscriptions, sortable: true, render: (r) => r.subscriptions },
    { key: 'revenue', header: 'Receita', sortValue: (r) => r.revenue, sortable: true, render: (r) => fmtCurrency(r.revenue) },
    { key: 'share', header: 'Participação %', sortValue: (r) => r.share, sortable: true, render: (r) => `${r.share.toFixed(1)}%` },
  ]

  return (
    <div className="flex flex-col gap-3">
      <Breadcrumb items={[{ label: 'Financeiro', to: '/financeiro' }, { label: 'Indicadores de faturamento' }]} />

      <div className="flex items-center justify-between">
        <h1 className="text-h2 font-display">Indicadores de faturamento</h1>
        <Button variant="secondary" iconLeft={<Download size={14} />} onClick={exportReport}>
          Exportar relatório
        </Button>
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <DateRangePicker value={dateRange} onChange={setDateRange} />
        <Select
          className="w-44"
          label="Granularidade"
          value={granularity}
          onChange={(e) => setGranularity(e.target.value as 'monthly' | 'weekly')}
          options={[
            { value: 'monthly', label: 'Mensal' },
            { value: 'weekly', label: 'Semanal' },
          ]}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
          <div className="text-small text-text-secondary">Faturamento bruto</div>
          <div className="text-h3 font-display">{fmtCurrency(gross)}</div>
        </div>
        <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
          <div className="text-small text-text-secondary">Faturamento líquido</div>
          <div className="text-h3 font-display">{fmtCurrency(net)}</div>
        </div>
        <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
          <div className="text-small text-text-secondary">Ticket médio</div>
          <div className="text-h3 font-display">{fmtCurrency(Math.round(ticket))}</div>
        </div>
        <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
          <div className="text-small text-text-secondary">Receita recorrente</div>
          <div className="text-h3 font-display">{fmtCurrency(recurring)}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
          <h2 className="text-h4 font-display mb-3">Faturamento por {granularity === 'monthly' ? 'mês' : 'intervalo'}</h2>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={barData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#EAE6DF" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6B6F6B' }} />
              <YAxis tick={{ fontSize: 11, fill: '#6B6F6B' }} tickFormatter={(v) => `R$${(v / 1000).toFixed(0)}k`} />
              <RTooltip formatter={(v: number) => fmtCurrency(v)} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="Recorrente" stackId="a" fill={CHART_COLORS[0]} />
              <Bar dataKey="Não recorrente" stackId="a" fill={CHART_COLORS[1]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
          <h2 className="text-h4 font-display mb-3">Crescimento da receita</h2>
          <ResponsiveContainer width="100%" height={260}>
            <PieChart>
              <Pie data={donutData} dataKey="value" nameKey="name" innerRadius={60} outerRadius={90} paddingAngle={2}>
                {donutData.map((_, i) => (
                  <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                ))}
              </Pie>
              <RTooltip formatter={(v: number) => fmtCurrency(v)} />
              <Legend
                layout="vertical"
                verticalAlign="middle"
                align="right"
                iconSize={10}
                formatter={(value: string, entry: any) => {
                  const percent = totalRevenue ? ((entry?.payload?.value / totalRevenue) * 100).toFixed(0) : '0'
                  return <span className="text-body">{value} ({percent}%)</span>
                }}
                wrapperStyle={{ fontSize: 12, paddingLeft: 12 }}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
        <h2 className="text-h4 font-display mb-3">Faturamento por plano</h2>
        <DataTable
          columns={columns}
          rows={planRows}
          rowKey={(r) => r.id}
          loading={loadingPayments}
          emptyMessage="Nenhum dado de plano encontrado"
        />
      </div>

      <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
        <h2 className="text-h4 font-display mb-3">Receita por método de pagamento</h2>
        <div className="flex flex-col gap-3">
          {methodData.map((m) => (
            <div key={m.name}>
              <div className="flex items-center justify-between text-small text-text-primary mb-1">
                <span className="font-medium">{m.name}</span>
                <span>{fmtCurrency(m.value)} ({m.percent.toFixed(1)}%)</span>
              </div>
              <div className="h-2 w-full rounded-full bg-background overflow-hidden">
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${Math.min(m.percent, 100)}%` }}
                />
              </div>
            </div>
          ))}
          {methodData.length === 0 && <span className="text-text-secondary">Nenhum dado encontrado</span>}
        </div>
      </div>
    </div>
  )
}
