import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { format, subDays, startOfDay, endOfDay, isWithinInterval, parseISO } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import {
  Mail,
  MessageCircle,
  CheckCircle,
  XCircle,
  ArrowUpRight,
  ArrowDownRight,
  History,
  List,
  Settings,
} from 'lucide-react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RTooltip,
  Legend,
} from 'recharts'
import { supabase } from '@/lib/supabase'
import { PlanDonutChart } from '@/components/ui/Charts'
import { DataTable, Column } from '@/components/ui/DataTable'
import { Badge } from '@/components/ui/Badge'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { Button } from '@/components/ui/Button'
import { Checkbox } from '@/components/ui/Checkbox'
import type { EmailLog, WhatsappLog, AutomationRule } from '@/types'

function inPeriod(d: string | null, start: Date, end: Date) {
  if (!d) return false
  try {
    return isWithinInterval(parseISO(d), { start, end })
  } catch {
    return false
  }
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
  trend?: { value: number; label: string; isPercentage?: boolean }
}) {
  const positive = trend ? trend.value >= 0 : true
  return (
    <div className="relative w-full rounded-md border border-border bg-surface p-4 shadow-xs">
      <div className="flex items-start gap-3">
        <span className={['flex h-10 w-10 shrink-0 items-center justify-center rounded-md', iconBg, iconColor].join(' ')}>
          <Icon size={18} />
        </span>
        <div>
          <div className="text-small text-text-secondary">{label}</div>
          <div className="text-h3 font-display text-text-primary">{value}</div>
          {trend && (
            <div className={['mt-1 flex items-center gap-1 text-caption', positive ? 'text-emerald-600' : 'text-red-600'].join(' ')}>
              {positive ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
              <span>
                {positive ? '+' : ''}
                {trend.isPercentage ? `${trend.value.toFixed(1)}%` : `${trend.value.toFixed(1)}%`} {trend.label}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default function AutomacoesDashboard() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [togglingId, setTogglingId] = useState<string | null>(null)

  const now = new Date()
  const currentStart = startOfDay(subDays(now, 6))
  const currentEnd = endOfDay(now)
  const prevStart = startOfDay(subDays(now, 13))
  const prevEnd = endOfDay(subDays(now, 7))

  const { data: emails = [], isLoading: loadingEmails } = useQuery({
    queryKey: ['email_logs'],
    queryFn: async () => {
      const { data } = await supabase
        .from('email_logs')
        .select('*')
        .order('sent_at', { ascending: false })
      return (data ?? []) as EmailLog[]
    },
  })

  const { data: whats = [], isLoading: loadingWhats } = useQuery({
    queryKey: ['whatsapp_logs'],
    queryFn: async () => {
      const { data } = await supabase
        .from('whatsapp_logs')
        .select('*')
        .order('sent_at', { ascending: false })
      return (data ?? []) as WhatsappLog[]
    },
  })

  const { data: rules = [], isLoading: loadingRules } = useQuery({
    queryKey: ['automation_rules'],
    queryFn: async () => {
      const { data } = await supabase.from('automation_rules').select('*').order('name')
      return (data ?? []) as AutomationRule[]
    },
  })

  const currentEmails = emails.filter((e) => inPeriod(e.sent_at, currentStart, currentEnd))
  const prevEmails = emails.filter((e) => inPeriod(e.sent_at, prevStart, prevEnd))
  const currentWhats = whats.filter((w) => inPeriod(w.sent_at, currentStart, currentEnd))
  const prevWhats = whats.filter((w) => inPeriod(w.sent_at, prevStart, prevEnd))

  const emailTrend = prevEmails.length ? ((currentEmails.length - prevEmails.length) / prevEmails.length) * 100 : 0
  const whatsTrend = prevWhats.length ? ((currentWhats.length - prevWhats.length) / prevWhats.length) * 100 : 0

  const currentLogs = [...currentEmails, ...currentWhats]
  const prevLogs = [...prevEmails, ...prevWhats]

  const currentSuccess = currentLogs.length
    ? (currentLogs.filter((l) => l.status === 'sent').length / currentLogs.length) * 100
    : 0
  const prevSuccess = prevLogs.length
    ? (prevLogs.filter((l) => l.status === 'sent').length / prevLogs.length) * 100
    : 0

  const currentFailures = currentLogs.length
    ? (currentLogs.filter((l) => l.status === 'failed' || l.status === 'bounced').length / currentLogs.length) * 100
    : 0
  const prevFailures = prevLogs.length
    ? (prevLogs.filter((l) => l.status === 'failed' || l.status === 'bounced').length / prevLogs.length) * 100
    : 0

  const barData = useMemo(() => {
    const points: { label: string; emails: number; whatsapp: number; total: number }[] = []
    for (let i = 6; i >= 0; i--) {
      const day = startOfDay(subDays(now, i))
      const end = endOfDay(day)
      const eCount = emails.filter((e) => inPeriod(e.sent_at, day, end)).length
      const wCount = whats.filter((w) => inPeriod(w.sent_at, day, end)).length
      points.push({
        label: format(day, 'dd/MM', { locale: ptBR }),
        emails: eCount,
        whatsapp: wCount,
        total: eCount + wCount,
      })
    }
    return points
  }, [emails, whats, now])

  const donutData = useMemo(() => {
    const active = rules.filter((r) => r.active).length
    const inactive = rules.length - active
    return [
      { name: 'Ativas', value: active },
      { name: 'Inativas', value: inactive },
    ]
  }, [rules])

  async function toggleActive(rule: AutomationRule) {
    setTogglingId(rule.id)
    const { error } = await supabase
      .from('automation_rules')
      .update({ active: !rule.active })
      .eq('id', rule.id)
    if (!error) {
      queryClient.invalidateQueries({ queryKey: ['automation_rules'] })
    }
    setTogglingId(null)
  }

  const ruleColumns: Column<AutomationRule>[] = [
    { key: 'name', header: 'Nome', render: (r) => r.name },
    { key: 'trigger', header: 'Gatilho', render: (r) => r.trigger_description ?? '—' },
    {
      key: 'channel',
      header: 'Canal',
      render: (r) => <Badge tone={r.channel === 'email' ? 'sage' : 'green'}>{r.channel === 'email' ? 'E-mail' : 'WhatsApp'}</Badge>,
    },
    {
      key: 'active',
      header: 'Ativo',
      render: (r) => (
        <Checkbox
          checked={r.active}
          disabled={togglingId === r.id}
          onChange={() => toggleActive(r)}
        />
      ),
    },
  ]

  return (
    <div className="flex flex-col gap-4">
      <Breadcrumb items={[{ label: 'Automações' }]} />

      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <h1 className="text-h2 font-display text-text-primary">Automações</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" iconLeft={<Mail size={16} />} onClick={() => navigate('/automacoes/emails')}>
            E-mails
          </Button>
          <Button variant="secondary" iconLeft={<MessageCircle size={16} />} onClick={() => navigate('/automacoes/whatsapp')}>
            WhatsApp
          </Button>
          <Button variant="secondary" iconLeft={<History size={16} />} onClick={() => navigate('/automacoes/historico')}>
            Histórico
          </Button>
          <Button variant="secondary" iconLeft={<Settings size={16} />} onClick={() => navigate('/configuracoes')}>
            Configurações
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="E-mails enviados"
          value={String(currentEmails.length)}
          icon={Mail}
          iconBg="bg-blue-50"
          iconColor="text-blue-600"
          trend={{ value: emailTrend, label: 'vs. 7 dias anteriores' }}
        />
        <StatCard
          label="WhatsApp enviados"
          value={String(currentWhats.length)}
          icon={MessageCircle}
          iconBg="bg-green-50"
          iconColor="text-green-600"
          trend={{ value: whatsTrend, label: 'vs. 7 dias anteriores' }}
        />
        <StatCard
          label="Taxa de sucesso"
          value={`${currentSuccess.toFixed(1)}%`}
          icon={CheckCircle}
          iconBg="bg-emerald-50"
          iconColor="text-emerald-600"
          trend={{ value: currentSuccess - prevSuccess, label: 'vs. 7 dias anteriores' }}
        />
        <StatCard
          label="Falhas"
          value={`${currentFailures.toFixed(1)}%`}
          icon={XCircle}
          iconBg="bg-red-50"
          iconColor="text-red-600"
          trend={{ value: currentFailures - prevFailures, label: 'vs. 7 dias anteriores' }}
        />
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
          <div className="mb-3">
            <h2 className="text-h3 font-display text-text-primary">Envios nos últimos 7 dias</h2>
            <p className="text-small text-text-secondary">E-mails e WhatsApp por dia.</p>
          </div>
          <div className="h-[260px]">
            {barData.some((d) => d.total > 0) ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EAE6DF" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6B6F6B' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#6B6F6B' }} allowDecimals={false} />
                  <RTooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="emails" name="E-mail" fill="#3B82F6" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="whatsapp" name="WhatsApp" fill="#22C55E" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-text-secondary text-small">
                Sem envios nos últimos 7 dias.
              </div>
            )}
          </div>
        </div>

        <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
          <div className="mb-3">
            <h2 className="text-h3 font-display text-text-primary">Desempenho geral</h2>
            <p className="text-small text-text-secondary">Automações ativas vs inativas.</p>
          </div>
          <div className="h-[260px]">
            {donutData.some((d) => d.value > 0) ? (
              <PlanDonutChart data={donutData} />
            ) : (
              <div className="flex h-full items-center justify-center text-text-secondary text-small">
                Nenhuma automação cadastrada.
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-h3 font-display text-text-primary">Automações ativas</h2>
          <Button variant="ghost" iconLeft={<List size={16} />} onClick={() => navigate('/automacoes/historico')}>
            Ver histórico
          </Button>
        </div>
        <DataTable
          columns={ruleColumns}
          rows={rules}
          rowKey={(r) => r.id}
          loading={loadingRules}
          pageSize={10}
        />
      </div>
    </div>
  )
}
