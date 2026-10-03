import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { subDays, startOfDay, endOfDay, isWithinInterval, parseISO } from 'date-fns'
import { supabase } from '@/lib/supabase'
import { fmtDateTime } from '@/lib/format'
import { DataTable, Column } from '@/components/ui/DataTable'
import { Badge } from '@/components/ui/Badge'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { SearchInput } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import type { EmailLog, WhatsappLog, AutomationRule, Profile } from '@/types'

type Period = '7' | '30' | '90' | ''

type HistoryRow = {
  id: string
  sent_at: string | null
  event: string
  user: string
  channel: 'E-mail' | 'WhatsApp'
  status: string | null
  user_id: string | null
  recipient: string | null
  phone: string | null
}

function inPeriod(d: string | null, start: Date, end: Date) {
  if (!d) return false
  try {
    return isWithinInterval(parseISO(d), { start, end })
  } catch {
    return false
  }
}

const PERIOD_OPTIONS = [
  { value: '7', label: 'Últimos 7 dias' },
  { value: '30', label: 'Últimos 30 dias' },
  { value: '90', label: 'Últimos 90 dias' },
  { value: '', label: 'Todo o período' },
]

export default function AutomacoesHistorico() {
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [period, setPeriod] = useState<Period>('30')

  const { data: emails = [], isLoading: loadingEmails } = useQuery({
    queryKey: ['email_logs'],
    queryFn: async () => {
      const { data } = await supabase.from('email_logs').select('*').order('sent_at', { ascending: false })
      return (data ?? []) as EmailLog[]
    },
  })

  const { data: whats = [], isLoading: loadingWhats } = useQuery({
    queryKey: ['whatsapp_logs'],
    queryFn: async () => {
      const { data } = await supabase.from('whatsapp_logs').select('*').order('sent_at', { ascending: false })
      return (data ?? []) as WhatsappLog[]
    },
  })

  const { data: rules = [], isLoading: loadingRules } = useQuery({
    queryKey: ['automation_rules'],
    queryFn: async () => {
      const { data } = await supabase.from('automation_rules').select('*')
      return (data ?? []) as AutomationRule[]
    },
  })

  const { data: profiles = [], isLoading: loadingProfiles } = useQuery({
    queryKey: ['profiles', 'automacoes-historico'],
    queryFn: async () => {
      const { data } = await supabase.from('profiles').select('id, full_name, email')
      return (data ?? []) as Pick<Profile, 'id' | 'full_name' | 'email'>[]
    },
  })

  const ruleMap = useMemo(() => {
    const map = new Map<string, string>()
    rules.forEach((r) => {
      if (r.automation_key) map.set(r.automation_key, r.name)
    })
    return map
  }, [rules])

  const profileMap = useMemo(() => {
    const map = new Map<string, Pick<Profile, 'id' | 'full_name' | 'email'>>()
    profiles.forEach((p) => map.set(p.id, p))
    return map
  }, [profiles])

  const now = new Date()
  const rangeStart = period ? startOfDay(subDays(now, Number(period) - 1)) : new Date('2000-01-01')
  const rangeEnd = endOfDay(now)

  const allStatuses = useMemo(() => {
    const set = new Set<string>()
    emails.forEach((e) => e.status && set.add(e.status))
    whats.forEach((w) => w.status && set.add(w.status))
    return [...set].sort()
  }, [emails, whats])

  const filteredRows = useMemo(() => {
    const eRows: HistoryRow[] = emails.map((e) => ({
      id: `email-${e.id}`,
      sent_at: e.sent_at,
      event: ruleMap.get(e.type ?? '') ?? e.type ?? '—',
      user: profileMap.get(e.user_id ?? '')?.full_name ?? profileMap.get(e.user_id ?? '')?.email ?? e.recipient ?? e.user_id ?? '—',
      channel: 'E-mail',
      status: e.status,
      user_id: e.user_id,
      recipient: e.recipient,
      phone: null,
    }))

    const wRows: HistoryRow[] = whats.map((w) => ({
      id: `whatsapp-${w.id}`,
      sent_at: w.sent_at,
      event: ruleMap.get(w.type ?? '') ?? w.type ?? '—',
      user: profileMap.get(w.user_id ?? '')?.full_name ?? profileMap.get(w.user_id ?? '')?.email ?? w.phone ?? w.user_id ?? '—',
      channel: 'WhatsApp',
      status: w.status,
      user_id: w.user_id,
      recipient: null,
      phone: w.phone,
    }))

    const rows = [...eRows, ...wRows]
      .filter((r) => inPeriod(r.sent_at, rangeStart, rangeEnd))
      .sort((a, b) => new Date(b.sent_at ?? '').getTime() - new Date(a.sent_at ?? '').getTime())

    const term = search.trim().toLowerCase()
    return rows.filter((r) => {
      const matchesStatus = !statusFilter || r.status === statusFilter
      const matchesSearch =
        !term ||
        r.event.toLowerCase().includes(term) ||
        r.user.toLowerCase().includes(term) ||
        (r.phone ?? '').toLowerCase().includes(term) ||
        (r.recipient ?? '').toLowerCase().includes(term)
      return matchesStatus && matchesSearch
    })
  }, [emails, whats, ruleMap, profileMap, rangeStart, rangeEnd, statusFilter, search])

  const columns: Column<HistoryRow>[] = [
    {
      key: 'sent_at',
      header: 'Data',
      sortable: true,
      sortValue: (r) => r.sent_at ?? '',
      render: (r) => fmtDateTime(r.sent_at),
    },
    { key: 'event', header: 'Evento', render: (r) => r.event },
    { key: 'user', header: 'Usuário', render: (r) => r.user },
    {
      key: 'channel',
      header: 'Canal',
      render: (r) => <Badge tone={r.channel === 'E-mail' ? 'sage' : 'green'}>{r.channel}</Badge>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <Badge status={r.status ?? 'pending'}>{r.status ?? '—'}</Badge>,
    },
  ]

  const statusOptions = [{ value: '', label: 'Todos os status' }, ...allStatuses.map((s) => ({ value: s, label: s }))]

  return (
    <div className="flex flex-col gap-3">
      <Breadcrumb items={[{ label: 'Automações', to: '/automacoes' }, { label: 'Histórico' }]} />

      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <h1 className="text-h2 font-display text-text-primary">Histórico de envios</h1>
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <SearchInput
          className="w-64"
          placeholder="Buscar por usuário, evento ou telefone"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Select
          className="w-44"
          placeholder="Todos os status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          options={statusOptions}
        />
        <Select
          className="w-44"
          value={period}
          onChange={(e) => setPeriod(e.target.value as Period)}
          options={PERIOD_OPTIONS}
        />
      </div>

      <DataTable
        columns={columns}
        rows={filteredRows}
        rowKey={(r) => r.id}
        loading={loadingEmails || loadingWhats || loadingRules || loadingProfiles}
        pageSize={15}
      />
    </div>
  )
}
