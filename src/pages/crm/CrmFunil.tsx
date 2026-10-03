import { useMemo, useState, DragEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { Select } from '@/components/ui/Select'
import { SearchInput } from '@/components/ui/Input'
import { useToast } from '@/components/ui/Toast'
import { supabase } from '@/lib/supabase'
import { logActivity } from '@/lib/activityLog'
import { parseISO, formatDistanceToNow } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import clsx from 'clsx'
import type { CrmLead, CrmActivity, LeadStage } from '@/types'

const STAGES: { key: LeadStage; label: string; summaryLabel: string }[] = [
  { key: 'lead', label: 'Lead', summaryLabel: 'Leads' },
  { key: 'interesse', label: 'Interesse', summaryLabel: 'Interesse' },
  { key: 'assinante', label: 'Assinante', summaryLabel: 'Assinantes' },
  { key: 'reativacao', label: 'Reativação', summaryLabel: 'Reativação' },
]

const SHOW_LIMIT = 5

type CrmRow = CrmLead & { avatar_url?: string | null }

function timeSince(d: string | null | undefined) {
  if (!d) return '—'
  return formatDistanceToNow(parseISO(d), { addSuffix: false, locale: ptBR })
}

function Avatar({ url, name }: { url: string | null | undefined; name: string }) {
  if (url) return <img src={url} alt="" className="h-8 w-8 rounded-pill object-cover" />
  return <span className="flex h-8 w-8 items-center justify-center rounded-pill bg-accent text-caption font-medium">{(name ?? '?').slice(0, 1)}</span>
}

export default function CrmFunil() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { toast } = useToast()
  const [query, setQuery] = useState('')
  const [period, setPeriod] = useState('30')
  const [dragOver, setDragOver] = useState<LeadStage | null>(null)
  const [expanded, setExpanded] = useState<Record<LeadStage, boolean>>({
    lead: false,
    interesse: false,
    assinante: false,
    reativacao: false,
  })

  const { data: leads = [], isLoading } = useQuery<CrmRow[]>({
    queryKey: ['leads'],
    queryFn: async () => {
      const { data: crm } = await supabase.from('crm_leads').select('*').order('created_at', { ascending: false })
      const { data: prs } = await supabase.from('profiles').select('id, full_name, email, avatar_url')
      const proMap = new Map((prs ?? [] as { id: string; full_name: string | null; email: string | null; avatar_url: string | null }[]).map((p) => [p.id, p]))
      const leadList = (crm ?? []) as CrmLead[]
      return leadList.map((l) => {
        const p = l.user_id ? proMap.get(l.user_id) : undefined
        return {
          ...l,
          name: (p?.full_name || p?.email || l.name || '—'),
          email: (p?.email || l.email),
          source: (l.source && l.source !== '—' ? l.source : (l.user_id ? 'App' : '—')),
          avatar_url: p?.avatar_url,
        }
      })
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

  const filtered = leads.filter((l) => {
    const q = query.toLowerCase()
    const matches =
      (l.name || '').toLowerCase().includes(q) ||
      (l.email || '').toLowerCase().includes(q)
    if (!matches) return false
    if (!period) return true
    const days = Number(period)
    const created = new Date(l.created_at).getTime()
    return Date.now() - created <= days * 24 * 60 * 60 * 1000
  })

  const move = useMutation({
    mutationFn: async ({ id, stage }: { id: string; stage: LeadStage }) => {
      const { error } = await supabase
        .from('crm_leads')
        .update({ stage, updated_at: new Date().toISOString() })
        .eq('id', id)
      if (error) throw error
      await logActivity('crm_leads', id, 'update', { stage })
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['leads'] }),
    onError: (e) => toast('error', `Erro: ${e.message}`),
  })

  function onDrop(e: DragEvent, stage: LeadStage) {
    e.preventDefault()
    setDragOver(null)
    const id = e.dataTransfer.getData('text/lead-id')
    if (id) move.mutate({ id, stage })
  }

  return (
    <div className="flex flex-col gap-3">
      <Breadcrumb
        items={[
          { label: 'CRM', to: '/crm' },
          { label: 'Funil de vendas' },
        ]}
      />
      <h1 className="text-h2 font-display">Funil de vendas</h1>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <SearchInput
          placeholder="Buscar por nome ou e-mail"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="flex-1"
        />
        <Select
          label="Período"
          value={period}
          onChange={(e) => setPeriod(e.target.value)}
          options={[
            { value: '', label: 'Todo o período' },
            { value: '7', label: 'Últimos 7 dias' },
            { value: '30', label: 'Últimos 30 dias' },
            { value: '90', label: 'Últimos 90 dias' },
          ]}
          className="w-44"
        />
      </div>

      <div className="flex gap-2 overflow-x-auto pb-2">
        {STAGES.map((s) => {
          const items = filtered.filter((l) => l.stage === s.key)
          const showAll = expanded[s.key]
          const visible = showAll ? items : items.slice(0, SHOW_LIMIT)
          const hasMore = items.length > SHOW_LIMIT
          return (
            <div
              key={s.key}
              onDragOver={(e) => {
                e.preventDefault()
                setDragOver(s.key)
              }}
              onDragLeave={() => setDragOver(null)}
              onDrop={(e) => onDrop(e, s.key)}
              className={clsx(
                'w-56 shrink-0 rounded-md border border-border bg-surface p-2 min-h-[200px]',
                dragOver === s.key && 'ring-2 ring-primary/40',
              )}
            >
              <div className="flex items-center justify-between px-1 pb-2">
                <span className="text-small font-medium">{s.label}</span>
                <span className="text-caption text-text-secondary">{items.length}</span>
              </div>
              <div className="flex flex-col gap-2">
                {visible.map((l) => (
                  <div
                    key={l.id}
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData('text/lead-id', l.id)}
                    onClick={() => navigate(`/crm/${l.id}`)}
                    className="cursor-grab rounded-sm border border-border bg-background p-2 hover:shadow-xs"
                  >
                    <div className="flex items-start gap-2">
                      <Avatar url={l.avatar_url} name={l.name} />
                      <div className="min-w-0 flex-1">
                        <div className="text-body font-medium truncate">{l.name}</div>
                        <div className="text-caption text-text-secondary truncate">{l.email ?? '—'}</div>
                        <div className="text-caption text-text-secondary truncate">{timeSince(lastByLead[l.id] ?? l.created_at)}</div>
                      </div>
                    </div>
                  </div>
                ))}
                {hasMore && (
                  <button
                    onClick={() => setExpanded((prev) => ({ ...prev, [s.key]: !prev[s.key] }))}
                    className="text-left text-caption text-primary hover:underline px-1"
                  >
                    {showAll ? 'Ver menos' : `+${items.length - SHOW_LIMIT} mais`}
                  </button>
                )}
                {isLoading && <p className="text-caption text-text-secondary px-1">Carregando…</p>}
              </div>
            </div>
          )
        })}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {STAGES.map((s) => {
          const total = filtered.filter((l) => l.stage === s.key).length
          return (
            <div
              key={s.key}
              className="rounded-md border border-border bg-surface p-4 shadow-xs"
            >
              <div className="text-small text-text-secondary">{s.summaryLabel}</div>
              <div className="text-h3 font-display">{total}</div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
