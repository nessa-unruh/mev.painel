import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { format, subMonths, startOfMonth, endOfMonth, startOfDay, endOfDay, parseISO, differenceInYears } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { Download, Users, Wallet, Gift, TrendingUp } from 'lucide-react'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RTooltip,
  Legend,
} from 'recharts'
import { supabase } from '@/lib/supabase'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Select'
import { DataTable, Column } from '@/components/ui/DataTable'
import { DateRangePicker, DateRange } from '@/components/ui/DateRangePicker'
import { PlanDonutChart } from '@/components/ui/Charts'
import { Badge } from '@/components/ui/Badge'
import type { Profile, Subscription, Plan } from '@/types'

type OriginRow = { store: string; count: number; percent: number }

type AgeRow = { label: string; count: number; percent: number }

const AGE_GROUPS = ['18-24', '25-34', '35-44', '45-54', '55+'] as const

function UsersLineChart({ data }: { data: { label: string; pagantes: number; gratuitos: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#EAE6DF" />
        <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6B6F6B' }} />
        <YAxis tick={{ fontSize: 11, fill: '#6B6F6B' }} allowDecimals={false} />
        <RTooltip />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Line
          type="monotone"
          dataKey="pagantes"
          name="Pagantes"
          stroke="#455B54"
          strokeWidth={2}
          dot={{ r: 3 }}
        />
        <Line
          type="monotone"
          dataKey="gratuitos"
          name="Gratuitos"
          stroke="#C0BDB1"
          strokeWidth={2}
          dot={{ r: 3 }}
        />
      </LineChart>
    </ResponsiveContainer>
  )
}

export default function RelatorioUsuarios() {
  const [range, setRange] = useState<DateRange>({
    start: startOfDay(subMonths(new Date(), 12)),
    end: endOfDay(new Date()),
    label: 'Últimos 12 meses',
  })
  const [planFilter, setPlanFilter] = useState('')

  const { data: profiles = [], isLoading: loadingProfiles } = useQuery({
    queryKey: ['relatorio-profiles'],
    queryFn: async () => {
      const { data } = await supabase.from('profiles').select('id, birth_date, created_at')
      return (data ?? []) as Pick<Profile, 'id' | 'birth_date' | 'created_at'>[]
    },
  })

  const { data: subscriptions = [], isLoading: loadingSubs } = useQuery({
    queryKey: ['relatorio-subscriptions'],
    queryFn: async () => {
      const { data } = await supabase.from('subscriptions').select('*')
      return (data ?? []) as Subscription[]
    },
  })

  const { data: plans = [], isLoading: loadingPlans } = useQuery({
    queryKey: ['relatorio-plans'],
    queryFn: async () => {
      const { data } = await supabase.from('plans').select('*')
      return (data ?? []) as Plan[]
    },
  })

  const planMap = useMemo(() => new Map(plans.map((p) => [p.id, p])), [plans])
  const getPlan = (s: Subscription) => (s.plan_id ? planMap.get(s.plan_id) : undefined)

  const filtered = useMemo(() => {
    const start = startOfDay(range.start)
    const end = endOfDay(range.end)
    return subscriptions.filter((s) => {
      if (s.status !== 'active') return false
      if (!s.created_at) return false
      const created = parseISO(s.created_at)
      const inDate = created >= start && created <= end
      const inPlan = !planFilter || s.plan_id === planFilter
      return inDate && inPlan
    })
  }, [subscriptions, range, planFilter])

  const total = filtered.length
  const pagantes = filtered.filter((s) => (getPlan(s)?.price_cents ?? 0) > 0).length
  const gratuitos = filtered.filter((s) => (getPlan(s)?.price_cents ?? 0) === 0).length
  const taxa = total ? (pagantes / total) * 100 : 0

  const endMonth = endOfMonth(endOfDay(range.end))
  const months = useMemo(() => {
    return Array.from({ length: 12 }, (_, i) => {
      const date = startOfMonth(subMonths(endMonth, 11 - i))
      return { date, label: format(date, 'MMM/yy', { locale: ptBR }) }
    })
  }, [endMonth])

  const evolutionData = useMemo(
    () =>
      months.map(({ date, label }) => {
        const monthEnd = endOfMonth(date)
        const isInMonth = (s: Subscription) => {
          const created = parseISO(s.created_at)
          return created >= date && created <= monthEnd
        }
        const p = filtered.filter((s) => isInMonth(s) && (getPlan(s)?.price_cents ?? 0) > 0).length
        const g = filtered.filter((s) => isInMonth(s) && (getPlan(s)?.price_cents ?? 0) === 0).length
        return { label, pagantes: p, gratuitos: g }
      }),
    [filtered, months, planMap],
  )

  const planDistribution = useMemo(() => {
    const counts: Record<string, number> = {}
    filtered.forEach((s) => {
      const name = getPlan(s)?.name ?? s.plan ?? '—'
      counts[name] = (counts[name] ?? 0) + 1
    })
    return Object.entries(counts).map(([name, value]) => ({ name, value }))
  }, [filtered])

  const originRows: OriginRow[] = useMemo(() => {
    const counts: Record<string, number> = {}
    filtered.forEach((s) => {
      const store = s.store ?? '—'
      counts[store] = (counts[store] ?? 0) + 1
    })
    return Object.entries(counts)
      .map(([store, count]) => ({
        store,
        count,
        percent: total ? (count / total) * 100 : 0,
      }))
      .sort((a, b) => b.count - a.count)
  }, [filtered, total])

  const ageGroups: AgeRow[] = useMemo(() => {
    const groups: Record<string, number> = {
      '18-24': 0,
      '25-34': 0,
      '35-44': 0,
      '45-54': 0,
      '55+': 0,
    }
    const seen = new Set<string>()
    filtered.forEach((s) => {
      const profile = profiles.find((p) => p.id === s.user_id)
      if (!profile?.birth_date || seen.has(s.user_id)) return
      seen.add(s.user_id)
      const age = differenceInYears(new Date(), parseISO(profile.birth_date))
      if (age >= 18 && age <= 24) groups['18-24']++
      else if (age >= 25 && age <= 34) groups['25-34']++
      else if (age >= 35 && age <= 44) groups['35-44']++
      else if (age >= 45 && age <= 54) groups['45-54']++
      else if (age >= 55) groups['55+']++
    })
    const totalWithAge = Object.values(groups).reduce((a, b) => a + b, 0)
    return AGE_GROUPS.map((label) => ({
      label,
      count: groups[label],
      percent: totalWithAge ? (groups[label] / totalWithAge) * 100 : 0,
    }))
  }, [filtered, profiles])

  const originColumns: Column<OriginRow>[] = [
    {
      key: 'store',
      header: 'Loja',
      render: (r) => <Badge tone="gray">{r.store}</Badge>,
    },
    {
      key: 'count',
      header: 'Usuários',
      sortable: true,
      sortValue: (r) => r.count,
      render: (r) => r.count,
    },
    {
      key: 'percent',
      header: '%',
      sortable: true,
      sortValue: (r) => r.percent,
      render: (r) => `${r.percent.toFixed(1)}%`,
    },
  ]

  function exportReport() {
    const rows = [
      ['Total de usuários', total],
      ['Usuários pagantes', pagantes],
      ['Usuários gratuitos', gratuitos],
      ['Taxa de conversão', `${taxa.toFixed(2)}%`],
      [],
      ['Evolução de usuários - Mês', 'Pagantes', 'Gratuitos'],
      ...evolutionData.map((d) => [d.label, d.pagantes, d.gratuitos]),
      [],
      ['Distribuição por plano', 'Quantidade'],
      ...planDistribution.map((d) => [d.name, d.value]),
      [],
      ['Usuários por origem', 'Quantidade', '%'],
      ...originRows.map((r) => [r.store, r.count, r.percent.toFixed(2)]),
      [],
      ['Faixa etária', 'Quantidade', '%'],
      ...ageGroups.map((g) => [g.label, g.count, g.percent.toFixed(2)]),
    ]
    const csv = rows.map((r) => r.join(';')).join('\n')
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `relatorio-usuarios-${format(new Date(), 'yyyyMMdd')}.csv`
    a.click()
  }

  const loading = loadingProfiles || loadingSubs || loadingPlans

  return (
    <div className="flex flex-col gap-4">
      <Breadcrumb
        items={[
          { label: 'Financeiro', to: '/financeiro' },
          { label: 'Relatório de usuários' },
        ]}
      />

      <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <h1 className="text-h2 font-display text-text-primary">Relatório de usuários</h1>
        <Button
          variant="secondary"
          iconLeft={<Download size={16} />}
          onClick={exportReport}
          disabled={loading || total === 0}
        >
          Exportar relatório
        </Button>
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <DateRangePicker value={range} onChange={setRange} />
        <Select
          className="w-56"
          placeholder="Todos os planos"
          value={planFilter}
          onChange={(e) => setPlanFilter(e.target.value)}
          options={plans.map((p) => ({ value: p.id, label: p.name }))}
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
          <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-md bg-primary/10 text-primary">
            <Users size={20} />
          </div>
          <div className="text-small text-text-secondary">Total de usuários</div>
          <div className="text-h3 font-display text-text-primary">{total}</div>
        </div>
        <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
          <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-md bg-emerald-50 text-emerald-600">
            <Wallet size={20} />
          </div>
          <div className="text-small text-text-secondary">Usuários pagantes</div>
          <div className="text-h3 font-display text-text-primary">{pagantes}</div>
        </div>
        <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
          <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-md bg-amber-50 text-amber-600">
            <Gift size={20} />
          </div>
          <div className="text-small text-text-secondary">Usuários gratuitos</div>
          <div className="text-h3 font-display text-text-primary">{gratuitos}</div>
        </div>
        <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
          <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-md bg-violet-50 text-violet-600">
            <TrendingUp size={20} />
          </div>
          <div className="text-small text-text-secondary">Taxa de conversão</div>
          <div className="text-h3 font-display text-text-primary">{taxa.toFixed(1)}%</div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
          <h2 className="mb-3 text-h4 font-display text-text-primary">Evolução de usuários</h2>
          {evolutionData.some((d) => d.pagantes || d.gratuitos) ? (
            <UsersLineChart data={evolutionData} />
          ) : (
            <div className="flex h-[240px] items-center justify-center text-small text-text-secondary">
              Sem dados no período selecionado
            </div>
          )}
        </div>

        <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
          <h2 className="mb-3 text-h4 font-display text-text-primary">Distribuição por plano</h2>
          {planDistribution.some((d) => d.value > 0) ? (
            <PlanDonutChart data={planDistribution} />
          ) : (
            <div className="flex h-[260px] items-center justify-center text-small text-text-secondary">
              Sem dados no período selecionado
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
          <h2 className="mb-3 text-h4 font-display text-text-primary">Usuários por origem</h2>
          <DataTable
            columns={originColumns}
            rows={originRows}
            rowKey={(r) => r.store}
            loading={loading}
            pageSize={10}
          />
        </div>

        <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
          <h2 className="mb-3 text-h4 font-display text-text-primary">Perfil dos usuários — Faixa etária</h2>
          <div className="flex flex-col gap-3">
            {ageGroups.map((g) => (
              <div key={g.label} className="flex items-center gap-3">
                <div className="w-16 text-small font-medium text-text-primary">{g.label}</div>
                <div className="flex-1">
                  <div className="h-2 w-full rounded-full bg-border/60">
                    <div
                      className="h-2 rounded-full bg-primary"
                      style={{ width: `${g.percent}%` }}
                    />
                  </div>
                </div>
                <div className="w-16 text-right text-small text-text-secondary">{g.count}</div>
                <div className="w-14 text-right text-small font-medium text-text-primary">
                  {g.percent.toFixed(1)}%
                </div>
              </div>
            ))}
            {ageGroups.every((g) => g.count === 0) && (
              <div className="text-small text-text-secondary">Nenhuma idade disponível para os usuários ativos.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
