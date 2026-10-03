import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  format, subDays, startOfDay, endOfDay, startOfWeek, parseISO,
} from 'date-fns'
import { ptBR } from 'date-fns/locale'
import {
  ResponsiveContainer, LineChart as RLineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RTooltip,
  Legend,
} from 'recharts'
import clsx from 'clsx'
import {
  Users, TrendingUp, CreditCard, Receipt, ArrowUpRight, ArrowDownRight,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { fmtCurrency } from '@/lib/format'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { Select } from '@/components/ui/Select'
import { PlanDonutChart } from '@/components/ui/Charts'
import { EmptyState } from '@/components/ui/Misc'
import type { CrmLead, Payment } from '@/types'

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
  label,
  value,
  icon: Icon,
  iconBg,
  iconColor,
  trend,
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

function EvolutionChart({ data }: { data: { label: string; leads: number; subscribers: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <RLineChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#EAE6DF" />
        <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6B6F6B' }} />
        <YAxis tick={{ fontSize: 11, fill: '#6B6F6B' }} />
        <RTooltip />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Line type="monotone" dataKey="leads" name="Leads" stroke="#455B54" strokeWidth={2} dot={{ r: 2 }} />
        <Line type="monotone" dataKey="subscribers" name="Assinantes" stroke="#8B5CF6" strokeWidth={2} dot={{ r: 2 }} />
      </RLineChart>
    </ResponsiveContainer>
  )
}

export default function CrmRelatorios() {
  const [period, setPeriod] = useState<string>('30')

  const { start, end, prevStart, prevEnd } = useMemo(() => {
    const end = endOfDay(new Date())
    let start: Date
    if (period === '') {
      start = new Date('1970-01-01T00:00:00.000Z')
    } else {
      start = startOfDay(subDays(new Date(), Number(period) - 1))
    }
    const duration = end.getTime() - start.getTime()
    const prevEnd = start
    const prevStart = new Date(prevEnd.getTime() - duration)
    return { start, end, prevStart, prevEnd }
  }, [period])

  const { data: leads = [] } = useQuery({
    queryKey: ['crm-relatorios-leads', start.toISOString(), end.toISOString()],
    queryFn: async () => {
      const from = start.toISOString()
      const to = end.toISOString()
      const { data } = await supabase
        .from('crm_leads')
        .select('*')
        .gte('created_at', from)
        .lte('created_at', to)
      return (data ?? []) as CrmLead[]
    },
  })

  const { data: prevLeads = [] } = useQuery({
    queryKey: ['crm-relatorios-leads-prev', prevStart.toISOString(), prevEnd.toISOString()],
    queryFn: async () => {
      const { data } = await supabase
        .from('crm_leads')
        .select('*')
        .gte('created_at', prevStart.toISOString())
        .lte('created_at', prevEnd.toISOString())
      return (data ?? []) as CrmLead[]
    },
  })

  const { data: payments = [] } = useQuery({
    queryKey: ['crm-relatorios-payments', start.toISOString(), end.toISOString()],
    queryFn: async () => {
      const { data } = await supabase
        .from('payments')
        .select('*')
        .gte('created_at', start.toISOString())
        .lte('created_at', end.toISOString())
      return (data ?? []) as Payment[]
    },
  })

  const { data: prevPayments = [] } = useQuery({
    queryKey: ['crm-relatorios-payments-prev', prevStart.toISOString(), prevEnd.toISOString()],
    queryFn: async () => {
      const { data } = await supabase
        .from('payments')
        .select('*')
        .gte('created_at', prevStart.toISOString())
        .lte('created_at', prevEnd.toISOString())
      return (data ?? []) as Payment[]
    },
  })

  const newLeads = leads.length
  const newLeadsPrev = prevLeads.length
  const leadsTrend = calcTrend(newLeads, newLeadsPrev)

  const subscribers = leads.filter((l) => l.stage === 'assinante').length
  const conversionRate = newLeads ? (subscribers / newLeads) * 100 : 0

  const subscribersPrev = prevLeads.filter((l) => l.stage === 'assinante').length
  const newLeadsPrevForConv = newLeadsPrev || 1
  const conversionPrev = (subscribersPrev / newLeadsPrevForConv) * 100
  const conversionTrend = calcTrend(conversionRate, conversionPrev)

  const revenue = payments.reduce((s, p) => s + p.amount_cents, 0)
  const revenuePrev = prevPayments.reduce((s, p) => s + p.amount_cents, 0)
  const revenueTrend = calcTrend(revenue, revenuePrev)

  const ticketMedio = newLeads ? revenue / newLeads : 0
  const ticketMedioPrev = newLeadsPrev ? revenuePrev / newLeadsPrev : 0
  const ticketTrend = calcTrend(ticketMedio, ticketMedioPrev)

  const evolutionData = useMemo(() => {
    const buckets: Record<string, { label: string; leads: number; subscribers: number }> = {}
    for (let d = startOfWeek(start); d.getTime() <= end.getTime(); d = new Date(d.getTime() + 7 * 24 * 60 * 60 * 1000)) {
      const key = format(d, "yyyy-'W'ww", { locale: ptBR })
      buckets[key] = { label: format(d, 'dd/MM', { locale: ptBR }), leads: 0, subscribers: 0 }
    }
    leads.forEach((l) => {
      if (!l.created_at) return
      const w = startOfWeek(parseISO(l.created_at))
      const key = format(w, "yyyy-'W'ww", { locale: ptBR })
      if (!buckets[key]) {
        buckets[key] = { label: format(w, 'dd/MM', { locale: ptBR }), leads: 0, subscribers: 0 }
      }
      buckets[key].leads += 1
      if (l.stage === 'assinante') buckets[key].subscribers += 1
    })
    return Object.values(buckets).sort((a, b) => a.label.localeCompare(b.label))
  }, [leads, start, end])

  const sourceData = useMemo(() => {
    const map: Record<string, number> = {}
    leads.forEach((l) => {
      const source = l.source || 'Sem origem'
      map[source] = (map[source] ?? 0) + 1
    })
    return Object.entries(map).map(([name, value]) => ({ name, value }))
  }, [leads])

  const insightText = useMemo(() => {
    if (conversionPrev === 0 && conversionRate === 0) {
      return 'Sem dados suficientes para comparar a taxa de conversão entre períodos.'
    }
    const diff = conversionRate - conversionPrev
    const abs = Math.abs(diff).toFixed(1)
    if (diff >= 0) {
      return `Sua taxa de conversão aumentou ${abs}% em relação ao período anterior.`
    }
    return `Sua taxa de conversão diminuiu ${abs}% em relação ao período anterior.`
  }, [conversionRate, conversionPrev])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Breadcrumb items={[{ label: 'CRM', to: '/crm' }, { label: 'Relatórios' }]} />
        <h1 className="text-h2 font-display text-text-primary">Relatórios</h1>
      </div>

      <div className="flex items-center justify-end">
        <Select
          value={period}
          onChange={(e) => setPeriod(e.target.value)}
          options={PERIOD_OPTIONS}
          className="w-48"
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Novos leads"
          value={String(newLeads)}
          icon={Users}
          iconBg="bg-amber-50"
          iconColor="text-amber-600"
          trend={{ value: leadsTrend, label: 'vs. período anterior' }}
        />
        <StatCard
          label="Conversão"
          value={`${conversionRate.toFixed(1)}%`}
          icon={TrendingUp}
          iconBg="bg-emerald-50"
          iconColor="text-emerald-600"
          trend={{ value: conversionTrend, label: 'vs. período anterior' }}
        />
        <StatCard
          label="Receita gerada"
          value={fmtCurrency(revenue / 100)}
          icon={CreditCard}
          iconBg="bg-violet-50"
          iconColor="text-violet-600"
          trend={{ value: revenueTrend, label: 'vs. período anterior' }}
        />
        <StatCard
          label="Ticket médio"
          value={fmtCurrency(ticketMedio / 100)}
          icon={Receipt}
          iconBg="bg-blue-50"
          iconColor="text-blue-600"
          trend={{ value: ticketTrend, label: 'vs. período anterior' }}
        />
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
          <div className="mb-1">
            <h2 className="text-h3 font-display text-text-primary">Evolução de clientes</h2>
            <p className="text-small text-text-secondary">Leads e assinantes por semana.</p>
          </div>
          {evolutionData.some((d) => d.leads > 0 || d.subscribers > 0) ? (
            <EvolutionChart data={evolutionData} />
          ) : (
            <div className="h-[240px]">
              <EmptyState icon={Users} title="Sem dados de evolução" description="Nenhum lead registrado no período selecionado." />
            </div>
          )}
        </div>

        <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
          <div className="mb-1">
            <h2 className="text-h3 font-display text-text-primary">Origem dos leads</h2>
            <p className="text-small text-text-secondary">Distribuição por canal de origem.</p>
          </div>
          {sourceData.length > 0 ? (
            <PlanDonutChart data={sourceData} />
          ) : (
            <div className="h-[260px]">
              <EmptyState icon={TrendingUp} title="Sem dados de origem" description="Nenhum lead com origem registrada no período." />
            </div>
          )}
        </div>
      </div>

      <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
        <h2 className="text-h3 font-display text-text-primary">Insights</h2>
        <p className="mt-2 text-body text-text-secondary">{insightText}</p>
      </div>
    </div>
  )
}
