import { useState, useMemo, DragEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { LayoutGrid, List, ArrowRight, ArrowUpRight, ArrowDownRight, Users, HeartHandshake, Crown, Activity } from 'lucide-react'
import clsx from 'clsx'
import { supabase } from '@/lib/supabase'
import { fmtDate, fmtDateTime } from '@/lib/format'
import { logActivity } from '@/lib/activityLog'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Select'
import { SearchInput } from '@/components/ui/Input'
import { DataTable, Column } from '@/components/ui/DataTable'
import { Badge } from '@/components/ui/Badge'
import { useToast } from '@/components/ui/Toast'
import { parseISO, subDays, startOfDay, endOfDay, isWithinInterval, formatDistanceToNow } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import type { CrmLead, CrmActivity, LeadStage, Profile } from '@/types'

type CrmRow = CrmLead & { isProfile?: boolean; avatar_url?: string | null }

export const STAGES: { key: LeadStage; label: string }[] = [
  { key: 'lead', label: 'Lead' },
  { key: 'interesse', label: 'Interesse' },
  { key: 'assinante', label: 'Assinante' },
  { key: 'reativacao', label: 'Reativação' },
]

const SHOW_LIMIT = 5

function timeSince(d: string | null | undefined) {
  if (!d) return '—'
  return formatDistanceToNow(parseISO(d), { addSuffix: false, locale: ptBR })
}

function Avatar({ url, name }: { url: string | null | undefined; name: string }) {
  if (url) return <img src={url} alt="" className="h-8 w-8 rounded-pill object-cover" />
  return <span className="flex h-8 w-8 items-center justify-center rounded-pill bg-accent text-caption font-medium">{(name ?? '?').slice(0, 1)}</span>
}

function inPeriod(d: string, start: Date, end: Date) {
  return isWithinInterval(parseISO(d), { start, end })
}

function StatCard({ label, value, icon: Icon, iconBg, iconColor, trend }: {
  label: string
  value: string
  icon: React.ElementType
  iconBg: string
  iconColor: string
  trend?: { value: number; label: string }
}) {
  const positive = trend ? trend.value >= 0 : true
  return (
    <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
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

export default function Crm() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { toast } = useToast()
  const [view, setView] = useState<'kanban' | 'lista'>('kanban')
  const [source, setSource] = useState('')
  const [search, setSearch] = useState('')
  const [period, setPeriod] = useState('30')
  const [stagePill, setStagePill] = useState<LeadStage | null>(null)
  const [dragOver, setDragOver] = useState<LeadStage | null>(null)

  const { data: leads = [], isLoading } = useQuery<CrmRow[]>({
    queryKey: ['leads'],
    queryFn: async () => {
      const { data: crm } = await supabase.from('crm_leads').select('*').order('created_at', { ascending: false })
      const { data: prs } = await supabase.from('profiles').select('*').not('role', 'in', '("admin","superadmin")')
      const leadList = (crm ?? []) as CrmLead[]
      const proList = (prs ?? []) as Profile[]
      const proMap = new Map(proList.map((p) => [p.id, p]))
      const leadUserIds = new Set(leadList.map((l) => l.user_id).filter(Boolean))
      const leadsWithAvatar = leadList.map((l) => {
        const p = l.user_id ? proMap.get(l.user_id) : undefined
        return {
          ...l,
          name: (p?.full_name || p?.email || l.name || '—'),
          email: (p?.email || l.email),
          source: (l.source && l.source !== '—' ? l.source : (l.user_id ? 'App' : '—')),
          avatar_url: p?.avatar_url,
        }
      })
      const virtual = proList
        .filter((p) => !leadUserIds.has(p.id))
        .map((p) => ({
          id: p.id,
          name: p.full_name || p.email || '—',
          email: p.email,
          phone: p.phone,
          source: 'App',
          stage: 'assinante' as LeadStage,
          user_id: p.id,
          owner_id: null,
          notes: p.notes,
          created_at: p.created_at,
          updated_at: p.updated_at,
          isProfile: true,
          avatar_url: p.avatar_url,
        }))
      return [...leadsWithAvatar, ...virtual]
    },
  })

  const { data: activities = [] } = useQuery({
    queryKey: ['crm-activities-all'],
    queryFn: async () => {
      const { data } = await supabase.from('crm_activities').select('*').order('created_at', { ascending: false })
      return (data ?? []) as CrmActivity[]
    },
  })

  const lastByLead = useMemo(() => {
    const map: Record<string, string> = {}
    activities.forEach((a) => {
      if (a.lead_id && (!map[a.lead_id] || a.created_at > map[a.lead_id])) map[a.lead_id] = a.created_at
    })
    return map
  }, [activities])

  const days = period ? Number(period) : 90
  const end = endOfDay(new Date())
  const start = startOfDay(subDays(end, days))
  const prevEnd = endOfDay(subDays(start, 1))
  const prevStart = startOfDay(subDays(prevEnd, days))

  const kpi = useMemo(() => {
    const current = leads.filter((l) => inPeriod(l.created_at, start, end))
    const previous = leads.filter((l) => inPeriod(l.created_at, prevStart, prevEnd))

    const total = current.length
    const totalPrev = previous.length
    const totalTrend = totalPrev ? ((total - totalPrev) / totalPrev) * 100 : 0

    const potential = current.filter((l) => ['lead', 'interesse'].includes(l.stage)).length
    const potentialPrev = previous.filter((l) => ['lead', 'interesse'].includes(l.stage)).length
    const potentialTrend = potentialPrev ? ((potential - potentialPrev) / potentialPrev) * 100 : 0

    const subscribers = current.filter((l) => l.stage === 'assinante').length
    const subscribersPrev = previous.filter((l) => l.stage === 'assinante').length
    const subscribersTrend = subscribersPrev ? ((subscribers - subscribersPrev) / subscribersPrev) * 100 : 0

    const rate = total ? (subscribers / total) * 100 : 0
    const ratePrev = totalPrev ? (previous.filter((l) => l.stage === 'assinante').length / totalPrev) * 100 : 0
    const rateTrend = ratePrev ? ((rate - ratePrev) / ratePrev) * 100 : 0

    return { total, totalTrend, potential, potentialTrend, subscribers, subscribersTrend, rate, rateTrend }
  }, [leads, start, end, prevStart, prevEnd])

  const moveStage = useMutation({
    mutationFn: async ({ row, stage }: { row: CrmRow; stage: LeadStage }) => {
      if (row.isProfile) {
        const { data, error } = await supabase.from('crm_leads').insert({
          name: row.name,
          email: row.email,
          phone: row.phone,
          source: row.source ?? 'App',
          user_id: row.user_id,
          stage,
        }).select('id').single()
        if (error) throw error
        await logActivity('crm_leads', data.id, 'create', { user_id: row.user_id, stage })
      } else {
        const { error } = await supabase.from('crm_leads').update({ stage, updated_at: new Date().toISOString() }).eq('id', row.id)
        if (error) throw error
        await logActivity('crm_leads', row.id, 'update', { stage })
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['leads'] }),
    onError: (e) => toast('error', `Erro: ${e.message}`),
  })

  function onDrop(e: DragEvent, stage: LeadStage) {
    e.preventDefault()
    setDragOver(null)
    const id = e.dataTransfer.getData('text/lead-id')
    const item = leads.find((l) => l.id === id)
    if (item) moveStage.mutate({ row: item, stage })
  }

  const sources = [...new Set(leads.map((l) => l.source).filter(Boolean))] as string[]

  const filtered = useMemo(() => {
    let f = leads
    if (source) f = f.filter((l) => l.source === source)
    if (search) {
      const q = search.toLowerCase()
      f = f.filter((l) => (l.name ?? '').toLowerCase().includes(q) || (l.email ?? '').toLowerCase().includes(q))
    }
    if (stagePill) f = f.filter((l) => l.stage === stagePill)
    return f
  }, [leads, source, search, stagePill])

  const columns: Column<CrmRow>[] = [
    { key: 'name', header: 'Nome', sortable: true, sortValue: (r) => r.name, render: (r) => (
      <div className="flex items-center gap-2">
        <Avatar url={r.avatar_url} name={r.name} />
        <div className="flex flex-col">
          <span className="font-medium text-text-primary">{r.name ?? '—'}</span>
          <span className="text-caption text-text-secondary">{r.email ?? '—'}</span>
        </div>
      </div>
    ) },
    { key: 'stage', header: 'Status', render: (r) => <Badge tone="sage">{STAGES.find((s) => s.key === r.stage)?.label ?? r.stage}</Badge> },
    { key: 'source', header: 'Origem', render: (r) => r.source ?? '—' },
    { key: 'lastContact', header: 'Último contato', render: (r) => lastByLead[r.id] ? fmtDateTime(lastByLead[r.id]) : '—' },
    { key: 'created_at', header: 'Criado em', sortable: true, sortValue: (r) => r.created_at, render: (r) => fmtDate(r.created_at) },
  ]

  return (
    <div className="flex flex-col gap-3">
      <Breadcrumb items={[{ label: 'CRM' }]} />
      <div className="flex items-center justify-between">
        <h1 className="text-h2 font-display">CRM</h1>
        <div className="flex gap-2">
          <Button variant={view === 'kanban' ? 'primary' : 'secondary'} iconLeft={<LayoutGrid size={14} />} onClick={() => setView('kanban')}>Kanban</Button>
          <Button variant={view === 'lista' ? 'primary' : 'secondary'} iconLeft={<List size={14} />} onClick={() => setView('lista')}>Lista</Button>
          <Button variant="secondary" onClick={() => navigate('/crm/relatorios')}>Relatórios</Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total de leads" value={String(kpi.total)} icon={Users} iconBg="bg-amber-50" iconColor="text-amber-600" trend={{ value: kpi.totalTrend, label: 'vs. período anterior' }} />
        <StatCard label="Clientes em potencial" value={String(kpi.potential)} icon={HeartHandshake} iconBg="bg-blue-50" iconColor="text-blue-600" trend={{ value: kpi.potentialTrend, label: 'vs. período anterior' }} />
        <StatCard label="Assinantes" value={String(kpi.subscribers)} icon={Crown} iconBg="bg-emerald-50" iconColor="text-emerald-600" trend={{ value: kpi.subscribersTrend, label: 'vs. período anterior' }} />
        <StatCard label="Taxa de conversão" value={`${kpi.rate.toFixed(1)}%`} icon={Activity} iconBg="bg-teal-50" iconColor="text-teal-600" trend={{ value: kpi.rateTrend, label: 'vs. período anterior' }} />
      </div>

      <div className="flex gap-2">
        <SearchInput placeholder="Buscar por nome ou e-mail…" value={search} onChange={(e) => setSearch(e.target.value)} className="w-72" />
        <Select className="w-44" placeholder="Todas as origens" value={source} onChange={(e) => setSource(e.target.value)} options={sources.map((s) => ({ value: s, label: s }))} />
        <Select className="w-44" placeholder="Período" value={period} onChange={(e) => setPeriod(e.target.value)} options={[
          { value: '7', label: 'Últimos 7 dias' },
          { value: '30', label: 'Últimos 30 dias' },
          { value: '90', label: 'Últimos 90 dias' },
        ]} />
      </div>

      {view === 'kanban' && (
        <div className="flex flex-col gap-3">
          <div className="flex gap-2 overflow-x-auto pb-2">
            {STAGES.map((s) => {
              const items = filtered.filter((l) => l.stage === s.key)
              return (
                <div
                  key={s.key}
                  onDragOver={(e) => { e.preventDefault(); setDragOver(s.key) }}
                  onDragLeave={() => setDragOver(null)}
                  onDrop={(e) => onDrop(e, s.key)}
                  className={clsx('w-56 shrink-0 rounded-md border border-border bg-surface p-2 min-h-[200px]', dragOver === s.key && 'ring-2 ring-primary/40')}
                >
                  <div className="flex items-center justify-between px-1 pb-2">
                    <span className="text-small font-medium">{s.label}</span>
                    <span className="text-caption text-text-secondary">{items.length}</span>
                  </div>
                  <div className="flex flex-col gap-2">
                    {items.slice(0, SHOW_LIMIT).map((l) => (
                      <div
                        key={l.id}
                        draggable
                        onDragStart={(e) => e.dataTransfer.setData('text/lead-id', l.id)}
                        onClick={() => l.isProfile ? navigate(`/usuarios/${l.user_id}`) : navigate(`/crm/${l.id}`)}
                        className="cursor-grab rounded-sm border border-border bg-background p-2 hover:shadow-xs"
                      >
                        <div className="flex items-start gap-2">
                          <Avatar url={l.avatar_url} name={l.name} />
                          <div className="min-w-0 flex-1">
                            <div className="text-body font-medium truncate">{l.name}</div>
                            <div className="text-caption text-text-secondary truncate">{timeSince(lastByLead[l.id] ?? l.created_at)}</div>
                          </div>
                        </div>
                      </div>
                    ))}
                    {items.length > SHOW_LIMIT && (
                      <button
                        onClick={() => { setStagePill(s.key); setView('lista') }}
                        className="text-left text-caption text-primary hover:underline px-1"
                      >
                        +{items.length - SHOW_LIMIT} mais
                      </button>
                    )}
                    {isLoading && <p className="text-caption text-text-secondary px-1">Carregando…</p>}
                  </div>
                </div>
              )
            })}
          </div>
          <div className="flex items-center gap-2 text-caption text-text-secondary">
            <ArrowRight size={14} />
            <button className="hover:underline" onClick={() => navigate('/crm/funil')}>Ver funil completo</button>
          </div>
        </div>
      )}

      {view === 'lista' && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            {[{ k: null, l: 'Todos' }, ...STAGES.map((s) => ({ k: s.key as LeadStage | null, l: s.label }))].map((p) => (
              <button
                key={p.l}
                onClick={() => setStagePill(p.k)}
                className={clsx('rounded-pill border px-3 py-1 text-small', stagePill === p.k ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-surface text-text-secondary hover:bg-background')}
              >
                {p.l}
              </button>
            ))}
          </div>
          <DataTable
            columns={columns}
            rows={filtered}
            rowKey={(r) => r.id}
            loading={isLoading}
            onRowClick={(r) => r.isProfile ? navigate(`/usuarios/${r.user_id}`) : navigate(`/crm/${r.id}`)}
            actions={[{ label: 'Ver detalhes', onClick: (r) => r.isProfile ? navigate(`/usuarios/${r.user_id}`) : navigate(`/crm/${r.id}`) }]}
          />
        </div>
      )}


    </div>
  )
}
