import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Download, TrendingUp, TrendingDown, ChevronRight } from 'lucide-react'
import {
  format,
  subMonths,
  startOfMonth,
  endOfMonth,
  isWithinInterval,
  parseISO,
} from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { supabase } from '@/lib/supabase'
import { fmtCurrency, fmtDateTime } from '@/lib/format'
import { DataTable, Column } from '@/components/ui/DataTable'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { Select } from '@/components/ui/Select'
import { RevenueLineChart } from '@/components/ui/Charts'
import type { Payment, Subscription, Profile } from '@/types'

const PAID = ['paid', 'succeeded', 'approved']

function parseDate(d?: string | null) {
  if (!d) return null
  try {
    return parseISO(d)
  } catch {
    return null
  }
}

function amountInPeriod(
  payments: Payment[],
  from: Date,
  to: Date,
  opts?: { recurring?: boolean; nonRecurring?: boolean },
) {
  return payments.reduce((sum, p) => {
    if (!PAID.includes(p.status)) return sum
    const d = parseDate(p.paid_at) ?? parseDate(p.created_at)
    if (!d || !isWithinInterval(d, { start: from, end: to })) return sum
    const isRec = !!p.subscription_id
    if (opts?.recurring && !isRec) return sum
    if (opts?.nonRecurring && isRec) return sum
    return sum + p.amount_cents
  }, 0)
}

function trend(current: number, previous: number) {
  if (!previous) return { delta: 0, percent: current ? 100 : 0, up: current > 0 }
  const delta = current - previous
  const percent = (delta / previous) * 100
  return { delta, percent, up: delta >= 0 }
}

export default function Financeiro() {
  const navigate = useNavigate()
  const [period, setPeriod] = useState('12')
  const [statusFilter, setStatusFilter] = useState('')
  const [methodFilter, setMethodFilter] = useState('')

  const { data: payments = [], isLoading } = useQuery({
    queryKey: ['payments'],
    queryFn: async () => {
      const { data } = await supabase
        .from('payments')
        .select('*')
        .order('created_at', { ascending: false })
      return (data ?? []) as Payment[]
    },
  })

  const { data: subs = [] } = useQuery({
    queryKey: ['fin-subs'],
    queryFn: async () => {
      const { data } = await supabase.from('subscriptions').select('*')
      return (data ?? []) as Subscription[]
    },
  })

  const { data: profiles = [] } = useQuery({
    queryKey: ['fin-profiles'],
    queryFn: async () => {
      const { data } = await supabase.from('profiles').select('id, full_name, email')
      return (data ?? []) as Pick<Profile, 'id' | 'full_name' | 'email'>[]
    },
  })

  const profileMap = useMemo(() => {
    return new Map(profiles.map((p) => [p.id, p.full_name || p.email || p.id]))
  }, [profiles])

  const now = new Date()
  const currentMonthStart = startOfMonth(now)
  const previousMonthStart = startOfMonth(subMonths(now, 1))
  const previousMonthEnd = endOfMonth(subMonths(now, 1))

  const months = useMemo(() => {
    const n = Number(period)
    return Array.from({ length: n }, (_, i) =>
      startOfMonth(subMonths(now, n - 1 - i)),
    )
  }, [period, now])

  const periodStart = months[0]
  const periodEnd = endOfMonth(now)

  // KPIs
  const currentTotalRevenue = amountInPeriod(payments, currentMonthStart, now)
  const previousTotalRevenue = amountInPeriod(
    payments,
    previousMonthStart,
    previousMonthEnd,
  )
  const totalTrend = trend(currentTotalRevenue, previousTotalRevenue)

  const currentRecRevenue = amountInPeriod(payments, currentMonthStart, now, {
    recurring: true,
  })
  const previousRecRevenue = amountInPeriod(
    payments,
    previousMonthStart,
    previousMonthEnd,
    { recurring: true },
  )
  const recTrend = trend(currentRecRevenue, previousRecRevenue)

  const activeNow = subs.filter((s) => s.status === 'active').length
  const activeLastMonth = subs.filter(
    (s) =>
      s.status === 'active' &&
      parseDate(s.created_at) &&
      isWithinInterval(parseDate(s.created_at)!, {
        start: previousMonthStart,
        end: previousMonthEnd,
      }),
  ).length
  const activeTrend = trend(activeNow, activeLastMonth)

  const canceledNow = subs.filter(
    (s) =>
      s.status === 'canceled' &&
      parseDate(s.created_at) &&
      isWithinInterval(parseDate(s.created_at)!, {
        start: currentMonthStart,
        end: now,
      }),
  ).length
  const canceledLastMonth = subs.filter(
    (s) =>
      s.status === 'canceled' &&
      parseDate(s.created_at) &&
      isWithinInterval(parseDate(s.created_at)!, {
        start: previousMonthStart,
        end: previousMonthEnd,
      }),
  ).length
  const cancelTrend = trend(canceledNow, canceledLastMonth)

  // Chart
  const lineData = months.map((m) => {
    const end = endOfMonth(m)
    const value = amountInPeriod(payments, m, end)
    return { label: format(m, 'MMM/yy', { locale: ptBR }), value }
  })

  // Resumo financeiro
  const recurringRevenue = amountInPeriod(payments, periodStart, periodEnd, {
    recurring: true,
  })
  const nonRecurringRevenue = amountInPeriod(payments, periodStart, periodEnd, {
    nonRecurring: true,
  })
  const totalPeriodRevenue = amountInPeriod(payments, periodStart, periodEnd)

  // Métodos de pagamento
  const methodTotals = useMemo(() => {
    const map = new Map<string, number>()
    payments.forEach((p) => {
      const method = p.payment_method || 'Desconhecido'
      map.set(method, (map.get(method) || 0) + 1)
    })
    const total = payments.length || 1
    return [...map.entries()]
      .map(([method, count]) => ({
        method,
        count,
        percent: (count / total) * 100,
      }))
      .sort((a, b) => b.count - a.count)
  }, [payments])

  // Transações recentes
  const filtered = useMemo(() => {
    return payments.filter(
      (p) =>
        (!statusFilter || p.status === statusFilter) &&
        (!methodFilter || p.payment_method === methodFilter),
    )
  }, [payments, statusFilter, methodFilter])

  const recent = filtered.slice(0, 15)

  const statuses = useMemo(
    () => [...new Set(payments.map((p) => p.status))],
    [payments],
  )
  const methods = useMemo(
    () => [...new Set(payments.map((p) => p.payment_method).filter(Boolean))] as string[],
    [payments],
  )

  function exportCsv() {
    const header = 'data;descricao;usuario;valor;status;metodo'
    const lines = filtered.slice(0, 15).map((p) => {
      const user = p.user_id ? profileMap.get(p.user_id) || p.user_id : '—'
      return [
        p.created_at,
        p.external_reference || '—',
        user,
        (p.amount_cents / 100).toFixed(2).replace('.', ','),
        p.status,
        p.payment_method || '—',
      ].join(';')
    })
    const blob = new Blob(
      ['\uFEFF' + header + '\n' + lines.join('\n')],
      { type: 'text/csv;charset=utf-8' },
    )
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'transacoes.csv'
    a.click()
  }

  const columns: Column<Payment>[] = [
    {
      key: 'created_at',
      header: 'Data',
      sortable: true,
      sortValue: (r) => r.created_at,
      render: (r) => fmtDateTime(r.created_at),
    },
    {
      key: 'description',
      header: 'Descrição',
      render: (r) => r.external_reference || '—',
    },
    {
      key: 'user',
      header: 'Usuário',
      render: (r) => (r.user_id ? profileMap.get(r.user_id) || r.user_id : '—'),
    },
    {
      key: 'amount',
      header: 'Valor',
      sortable: true,
      sortValue: (r) => r.amount_cents,
      render: (r) => fmtCurrency(r.amount_cents, r.currency),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <Badge status={r.status}>{r.status}</Badge>,
    },
  ]

  return (
    <div className="flex flex-col gap-4">
      <Breadcrumb items={[{ label: 'Financeiro' }]} />
      <div className="flex items-center justify-between">
        <h1 className="text-h2 font-display text-text-primary">Financeiro</h1>
        <Button
          variant="secondary"
          iconLeft={<Download size={14} />}
          onClick={exportCsv}
        >
          Exportar CSV
        </Button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          label="Receita total"
          value={currentTotalRevenue}
          trend={totalTrend}
        />
        <KpiCard
          label="Receita recorrente"
          value={currentRecRevenue}
          trend={recTrend}
        />
        <KpiCountCard
          label="Assinaturas (ativas)"
          value={activeNow}
          trend={activeTrend}
        />
        <KpiCountCard
          label="Cancelamentos"
          value={canceledNow}
          trend={cancelTrend}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Gráfico */}
        <div className="lg:col-span-2 rounded-md border border-border bg-surface p-4 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-h4 font-display text-text-primary">Receita</h2>
            <Select
              className="w-40"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              options={[
                { value: '3', label: '3 meses' },
                { value: '6', label: '6 meses' },
                { value: '12', label: '12 meses' },
              ]}
            />
          </div>
          <RevenueLineChart data={lineData} />
        </div>

        {/* Resumo financeiro */}
        <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
          <h2 className="text-h4 font-display text-text-primary mb-3">
            Resumo financeiro
          </h2>
          <div className="flex flex-col gap-3">
            <SummaryRow label="Receita recorrente (MRR)" value={recurringRevenue} />
            <SummaryRow label="Receita não recorrente" value={nonRecurringRevenue} />
            <div className="border-t border-border pt-2">
              <SummaryRow label="Total do período" value={totalPeriodRevenue} bold />
            </div>
          </div>
          <Button
            className="w-full mt-4"
            variant="primary"
            onClick={() => navigate('/financeiro/indicadores')}
          >
            Ver relatório completo
          </Button>
        </div>
      </div>

      {/* Métodos de pagamento */}
      <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
        <h2 className="text-h4 font-display text-text-primary mb-3">
          Métodos de pagamento
        </h2>
        <div className="flex flex-col gap-3">
          {methodTotals.map(({ method, count, percent }) => (
            <div key={method} className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-body text-text-primary">
                <span className="capitalize">{method}</span>
                <span className="text-text-secondary">{count} ({percent.toFixed(0)}%)</span>
              </div>
              <div className="h-2 w-full rounded-full bg-border">
                <div
                  className="h-2 rounded-full bg-primary"
                  style={{ width: `${Math.min(percent, 100)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Transações recentes */}
      <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
          <h2 className="text-h4 font-display text-text-primary">
            Transações recentes
          </h2>
          <div className="flex items-center gap-2">
            <Select
              className="w-44"
              placeholder="Todos os status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              options={statuses.map((s) => ({ value: s, label: s }))}
            />
            <Select
              className="w-44"
              placeholder="Todos os métodos"
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value)}
              options={methods.map((m) => ({ value: m, label: m }))}
            />
          </div>
        </div>
        <DataTable
          columns={columns}
          rows={recent}
          rowKey={(r) => r.id}
          loading={isLoading}
          pageSize={10}
        />
        <div className="mt-2 flex items-center justify-end">
          <Link
            to="/financeiro/indicadores"
            className="inline-flex items-center gap-1 text-body text-primary hover:underline"
          >
            Ver todas <ChevronRight size={14} />
          </Link>
        </div>
      </div>
    </div>
  )
}

function KpiCard({
  label,
  value,
  trend: t,
}: {
  label: string
  value: number
  trend: { percent: number; up: boolean }
}) {
  return (
    <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
      <div className="text-small text-text-secondary">{label}</div>
      <div className="text-h3 font-display text-text-primary mt-1">
        {fmtCurrency(value)}
      </div>
      <div
        className={`mt-1 inline-flex items-center gap-1 text-caption font-medium ${
          t.up ? 'text-emerald-600' : 'text-red-600'
        }`}
      >
        {t.up ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
        {Math.abs(t.percent).toFixed(1)}%
      </div>
    </div>
  )
}

function KpiCountCard({
  label,
  value,
  trend: t,
}: {
  label: string
  value: number
  trend: { percent: number; up: boolean }
}) {
  return (
    <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
      <div className="text-small text-text-secondary">{label}</div>
      <div className="text-h3 font-display text-text-primary mt-1">{value}</div>
      <div
        className={`mt-1 inline-flex items-center gap-1 text-caption font-medium ${
          t.up ? 'text-emerald-600' : 'text-red-600'
        }`}
      >
        {t.up ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
        {Math.abs(t.percent).toFixed(1)}%
      </div>
    </div>
  )
}

function SummaryRow({
  label,
  value,
  bold,
}: {
  label: string
  value: number
  bold?: boolean
}) {
  return (
    <div className="flex items-center justify-between">
      <span
        className={`text-body text-text-secondary ${
          bold ? 'font-medium text-text-primary' : ''
        }`}
      >
        {label}
      </span>
      <span
        className={`text-body text-text-primary ${
          bold ? 'font-semibold' : ''
        }`}
      >
        {fmtCurrency(value)}
      </span>
    </div>
  )
}
