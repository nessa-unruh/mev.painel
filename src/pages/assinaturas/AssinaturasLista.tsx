import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { fmtDate, fmtCurrency } from '@/lib/format'
import { logActivity } from '@/lib/activityLog'
import { DataTable, Column } from '@/components/ui/DataTable'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { SearchInput } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Checkbox } from '@/components/ui/Checkbox'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { addMonths, addYears } from 'date-fns'
import type { Subscription, Profile, Plan } from '@/types'

type Status = 'active' | 'canceled' | 'expired'

type Row = Subscription & {
  profile: Pick<Profile, 'id' | 'full_name' | 'email'> | null
  planObj: Plan | null
}

const STATUS_OPTIONS: { value: string; label: string }[] = [
  { value: 'active', label: 'Ativa' },
  { value: 'canceled', label: 'Cancelada' },
  { value: 'expired', label: 'Expirada' },
]

const PILL_OPTIONS = [
  { value: 'all', label: 'Todos' },
  { value: 'active', label: 'Ativas' },
  { value: 'expired', label: 'Expiradas' },
  { value: 'canceled', label: 'Canceladas' },
] as const

function computeExpiresAt(status: Status, plan: Plan | null) {
  const now = new Date()
  if (status === 'canceled' || !plan) return null
  if (status === 'expired') return now.toISOString()

  let d = now
  switch (plan.billing_period) {
    case 'monthly':
      d = addMonths(now, 1)
      break
    case 'quarterly':
      d = addMonths(now, 3)
      break
    case 'semiannual':
      d = addMonths(now, 6)
      break
    case 'annual':
      d = addYears(now, 1)
      break
    default:
      d = addMonths(now, 1)
  }
  return d.toISOString()
}

export default function AssinaturasLista() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { toast } = useToast()

  const [statusFilter, setStatusFilter] = useState<'all' | Status>('all')
  const [store, setStore] = useState('')
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({ userId: '', planId: '', status: 'active' as Status, auto_renew: true })

  const { data: rows = [], isLoading } = useQuery<Row[]>({
    queryKey: ['subscriptions'],
    queryFn: async () => {
      const [subsRes, plansRes] = await Promise.all([
        supabase.from('subscriptions').select('*').order('created_at', { ascending: false }),
        supabase.from('plans').select('*').order('price_cents'),
      ])

      const list = (subsRes.data ?? []) as Subscription[]
      const plans = (plansRes.data ?? []) as Plan[]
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
    queryKey: ['plans'],
    queryFn: async () => {
      const { data } = await supabase.from('plans').select('*').order('price_cents')
      return (data ?? []) as Plan[]
    },
  })

  const { data: users = [] } = useQuery<Pick<Profile, 'id' | 'full_name' | 'email'>[]>({
    queryKey: ['profiles', 'user'],
    queryFn: async () => {
      const { data } = await supabase.from('profiles').select('id, full_name, email').eq('role', 'user')
      return (data ?? []) as Pick<Profile, 'id' | 'full_name' | 'email'>[]
    },
    enabled: open,
  })

  const stores = [...new Set(rows.map((r) => r.store).filter(Boolean))] as string[]

  const filtered = rows.filter((r) => {
    const matchesStatus = statusFilter === 'all' || r.status === statusFilter
    const matchesStore = !store || r.store === store
    const term = search.trim().toLowerCase()
    const matchesSearch =
      !term ||
      (r.profile?.full_name ?? '').toLowerCase().includes(term) ||
      (r.profile?.email ?? '').toLowerCase().includes(term)
    return matchesStatus && matchesStore && matchesSearch
  })

  const selectedPlan = plans.find((p) => p.id === form.planId) ?? null

  async function save() {
    if (!form.userId || !form.planId || !selectedPlan) return

    setSaving(true)
    const payload = {
      user_id: form.userId,
      plan_id: form.planId,
      plan: selectedPlan.name,
      status: form.status,
      auto_renew: form.auto_renew,
      store: 'manual',
      expires_at: computeExpiresAt(form.status, selectedPlan),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }

    try {
      const { data, error } = await supabase.from('subscriptions').insert(payload as any).select().single()
      if (error) throw error

      const id = (data as any)?.id as string | undefined
      if (id) {
        await logActivity('subscriptions', id, 'create', {
          user_id: form.userId,
          plan_id: form.planId,
          plan: selectedPlan.name,
          status: form.status,
          auto_renew: form.auto_renew,
        })
      }

      toast('success', 'Assinatura criada')
      setOpen(false)
      setForm({ userId: '', planId: '', status: 'active', auto_renew: true })
      qc.invalidateQueries({ queryKey: ['subscriptions'] })
    } catch (e: any) {
      toast('error', `Erro: ${e?.message || 'Não foi possível criar a assinatura'}`)
    } finally {
      setSaving(false)
    }
  }

  const columns: Column<Row>[] = [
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
      key: 'expires_at',
      header: 'Próxima cobrança',
      sortable: true,
      sortValue: (r) => r.expires_at ?? '',
      render: (r) => fmtDate(r.expires_at),
    },
    {
      key: 'created_at',
      header: 'Início',
      sortable: true,
      sortValue: (r) => r.created_at,
      render: (r) => fmtDate(r.created_at),
    },
  ]

  const userOptions = users.map((u) => ({
    value: u.id,
    label: u.full_name ?? u.email ?? u.id.slice(0, 8),
  }))

  const planOptions = plans.map((p) => ({
    value: p.id,
    label: `${p.name} — ${fmtCurrency(p.price_cents)}`,
  }))

  return (
    <div className="flex flex-col gap-3">
      <Breadcrumb items={[{ label: 'Assinaturas', to: '/assinaturas' }, { label: 'Lista' }]} />

      <div className="flex items-center justify-between">
        <h1 className="text-h2 font-display">Lista de assinaturas</h1>
        <Button iconLeft={<Plus size={16} />} onClick={() => setOpen(true)}>Nova assinatura</Button>
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <Select
          className="w-48"
          placeholder="Todas as lojas"
          value={store}
          onChange={(e) => setStore(e.target.value)}
          options={stores.map((s) => ({ value: s, label: s }))}
        />
        <SearchInput
          className="w-64"
          placeholder="Buscar por nome ou e-mail"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="flex gap-2">
          {PILL_OPTIONS.map((p) => (
            <Button
              key={p.value}
              variant={statusFilter === p.value ? 'primary' : 'secondary'}
              onClick={() => setStatusFilter(p.value as 'all' | Status)}
            >
              {p.label}
            </Button>
          ))}
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={filtered}
        rowKey={(r) => r.id}
        loading={isLoading}
        onRowClick={(r) => navigate(`/usuarios/${r.user_id}?tab=assinatura`)}
      />

      <Modal open={open} onClose={() => { setOpen(false); setForm({ userId: '', planId: '', status: 'active', auto_renew: true }) }} title="Nova assinatura" width="max-w-lg">
        <div className="flex flex-col gap-3">
          <Select
            label="Usuário"
            placeholder="Selecione um usuário"
            value={form.userId}
            onChange={(e) => setForm({ ...form, userId: e.target.value })}
            options={userOptions}
          />
          <Select
            label="Plano"
            placeholder="Selecione um plano"
            value={form.planId}
            onChange={(e) => setForm({ ...form, planId: e.target.value })}
            options={planOptions}
          />
          <Select
            label="Status inicial"
            value={form.status}
            onChange={(e) => setForm({ ...form, status: e.target.value as Status })}
            options={STATUS_OPTIONS}
          />
          <Checkbox
            label="Renovação automática"
            checked={form.auto_renew}
            onChange={(e) => setForm({ ...form, auto_renew: e.target.checked })}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => { setOpen(false); setForm({ userId: '', planId: '', status: 'active', auto_renew: true }) }}
              disabled={saving}
            >
              Cancelar
            </Button>
            <Button onClick={save} loading={saving} disabled={!form.userId || !form.planId}>
              Salvar
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
