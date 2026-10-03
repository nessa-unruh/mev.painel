import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { fmtDate } from '@/lib/format'
import { logActivity } from '@/lib/activityLog'
import { DataTable, Column } from '@/components/ui/DataTable'
import { Badge } from '@/components/ui/Badge'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { SearchInput } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Button } from '@/components/ui/Button'
import { ConfirmModal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import clsx from 'clsx'
import type { Profile, Subscription, Plan, ActivityLogEntry } from '@/types'

type Row = Profile & { subscription?: Subscription | null; plan?: Plan | null; lastAccess: string | null }

type Pill = 'todos' | 'gratuitos' | 'premium' | 'ativos' | 'inativos' | 'admins'

export default function Usuarios() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { toast } = useToast()
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [subStatus, setSubStatus] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [pill, setPill] = useState<Pill | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Row | null>(null)

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ['usuarios', search, statusFilter],
    queryFn: async () => {
      let q = supabase.from('profiles').select('*').order('created_at', { ascending: false })
      if (search) q = q.or(`full_name.ilike.%${search}%,email.ilike.%${search}%`)
      if (statusFilter) q = q.eq('status', statusFilter)
      const { data: profiles } = await q
      const list = (profiles ?? []) as Profile[]
      const ids = list.map((p) => p.id)
      let subs: Subscription[] = []
      let plans: Plan[] = []
      let acts: ActivityLogEntry[] = []
      if (ids.length) {
        const { data: s } = await supabase.from('subscriptions').select('*').in('user_id', ids)
        subs = (s ?? []) as Subscription[]
        const planIds = [...new Set(subs.map((s) => s.plan_id).filter(Boolean))] as string[]
        if (planIds.length) {
          const { data: p } = await supabase.from('plans').select('*').in('id', planIds)
          plans = (p ?? []) as Plan[]
        }
        const { data: a } = await supabase.from('activity_log').select('*').in('actor_id', ids).order('created_at', { ascending: false })
        acts = (a ?? []) as ActivityLogEntry[]
      }
      const lastByUser: Record<string, string> = {}
      acts.forEach((a) => {
        if (a.actor_id && (!lastByUser[a.actor_id] || a.created_at > lastByUser[a.actor_id])) {
          lastByUser[a.actor_id] = a.created_at
        }
      })
      const planMap = new Map(plans.map((p) => [p.id, p]))
      return list.map((p) => {
        const s = subs.find((x) => x.user_id === p.id)
        return {
          ...p,
          subscription: s ?? null,
          plan: (s?.plan_id ? planMap.get(s.plan_id) : null) ?? null,
          lastAccess: lastByUser[p.id] ?? null,
        }
      }) as Row[]
    },
  })

  const visible = useMemo(() => rows.filter((r) => r.status !== 'deleted'), [rows])

  const filtered = useMemo(() => {
    let f = visible
    if (subStatus) {
      if (subStatus === 'none') f = f.filter((r) => !r.subscription)
      else f = f.filter((r) => r.subscription?.status === subStatus)
    }
    if (pill === 'gratuitos') f = f.filter((r) => r.subscription?.status === 'active' && (r.plan?.price_cents === 0 || r.plan?.name.toLowerCase().includes('gratuito')))
    if (pill === 'premium') f = f.filter((r) => r.subscription?.status === 'active' && r.plan && r.plan.price_cents > 0 && !r.plan.name.toLowerCase().includes('gratuito'))
    if (pill === 'ativos') f = f.filter((r) => r.status === 'active')
    if (pill === 'inativos') f = f.filter((r) => r.status !== 'active' && r.status !== 'deleted')
    if (pill === 'admins') f = f.filter((r) => ['admin', 'superadmin'].includes(r.role ?? ''))
    if (roleFilter === 'admin') f = f.filter((r) => ['admin', 'superadmin'].includes(r.role ?? ''))
    if (roleFilter === 'user') f = f.filter((r) => !['admin', 'superadmin'].includes(r.role ?? ''))
    return f
  }, [visible, subStatus, pill])

  const counts = useMemo(() => ({
    todos: visible.length,
    gratuitos: visible.filter((r) => r.subscription?.status === 'active' && (r.plan?.price_cents === 0 || r.plan?.name.toLowerCase().includes('gratuito'))).length,
    premium: visible.filter((r) => r.subscription?.status === 'active' && r.plan && r.plan.price_cents > 0 && !r.plan.name.toLowerCase().includes('gratuito')).length,
    ativos: visible.filter((r) => r.status === 'active').length,
    inativos: visible.filter((r) => r.status !== 'active' && r.status !== 'deleted').length,
    admins: visible.filter((r) => ['admin', 'superadmin'].includes(r.role ?? '')).length,
  }), [visible])

  const subStatusLabels: Record<string, string> = {
    active: 'Assinatura ativa',
    canceled: 'Cancelada',
    expired: 'Expirada',
    billing_issue: 'Problema de faturamento',
  }
  const subStatuses = [...new Set(rows.map((r) => r.subscription?.status).filter(Boolean))] as string[]

  const deleteUser = useMutation({
    mutationFn: async (p: Row) => {
      const { data, error } = await supabase.from('profiles').update({ status: 'deleted' }).eq('id', p.id).select()
      if (error) throw error
      if (!data || data.length === 0) throw new Error('Sem permissão para alterar este usuário. Verifique RLS/políticas no Supabase.')
      await logActivity('profiles', p.id, 'update', { status: 'deleted' })
    },
    onSuccess: () => { setDeleteTarget(null); qc.invalidateQueries({ queryKey: ['usuarios'] }); toast('success', 'Usuário removido') },
    onError: (e) => toast('error', `Erro: ${e.message}`),
  })

  const columns: Column<Row>[] = [
    {
      key: 'full_name', header: 'Nome', sortable: true, sortValue: (r) => r.full_name ?? '',
      render: (r) => (
        <div className="flex items-center gap-2">
          {r.avatar_url ? (
            <img src={r.avatar_url} className="h-8 w-8 rounded-pill object-cover" />
          ) : (
            <span className="flex h-8 w-8 items-center justify-center rounded-pill bg-accent text-caption">{(r.full_name ?? '?').slice(0, 1)}</span>
          )}
          <div className="flex flex-col">
            <div className="flex items-center gap-2">
              <span className="font-medium text-text-primary">{r.full_name ?? '—'}</span>
              {(r.role === 'admin' || r.role === 'superadmin') && <Badge tone="sage" className="w-fit">{r.role === 'superadmin' ? 'Superadmin' : 'Admin'}</Badge>}
            </div>
            <span className="text-caption text-text-secondary">{r.email ?? '—'}</span>
          </div>
        </div>
      ),
    },
    { key: 'status', header: 'Status', render: (r) => <Badge status={r.status ?? 'active'} /> },
    { key: 'plan', header: 'Plano', render: (r) => (r.plan ? <Badge tone="sage" className="w-fit">{r.plan.name}</Badge> : r.subscription?.plan ? <Badge tone="sage" className="w-fit">{r.subscription.plan}</Badge> : <span className="text-text-secondary">—</span>) },
    { key: 'lastAccess', header: 'Último acesso', render: (r) => r.lastAccess ? fmtDate(r.lastAccess) : '—' },
    { key: 'created_at', header: 'Cadastro', sortable: true, sortValue: (r) => r.created_at, render: (r) => fmtDate(r.created_at) },
  ]

  const pills: { key: Pill; label: string }[] = [
    { key: 'todos', label: 'Todos' },
    { key: 'gratuitos', label: 'Gratuitos' },
    { key: 'premium', label: 'Premium' },
    { key: 'ativos', label: 'Ativos' },
    { key: 'inativos', label: 'Inativos' },
    { key: 'admins', label: 'Admins' },
  ]

  return (
    <div className="flex flex-col gap-3">
      <Breadcrumb items={[{ label: 'Usuários' }]} />
      <div className="flex items-center justify-between">
        <h1 className="text-h2 font-display">Usuários</h1>
        <Button iconLeft={<Plus size={16} />} onClick={() => navigate('/usuarios/novo')}>Novo usuário</Button>
      </div>
      <div className="flex flex-wrap gap-2">
        {pills.map((p) => (
          <button
            key={p.key}
            onClick={() => setPill(p.key === 'todos' ? null : (pill === p.key ? null : p.key))}
            className={clsx('rounded-pill border px-3 py-1 text-small', pill === p.key ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-surface text-text-secondary hover:bg-background')}
          >
            {p.label} ({counts[p.key]})
          </button>
        ))}
      </div>
      <div className="flex gap-2">
        <SearchInput placeholder="Buscar por nome ou e-mail…" value={search} onChange={(e) => setSearch(e.target.value)} className="w-72" />
        <Select
          className="w-44" placeholder="Status do perfil" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}
          options={[{ value: 'active', label: 'Ativo' }, { value: 'blocked', label: 'Bloqueado' }]}
        />
        <Select
          className="w-44" placeholder="Tipo de usuário" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}
          options={[
            { value: '', label: 'Todos' },
            { value: 'admin', label: 'Admin' },
            { value: 'user', label: 'Usuário' },
          ]}
        />
        <Select
          className="w-44" placeholder="Status assinatura" value={subStatus} onChange={(e) => setSubStatus(e.target.value)}
          options={[
            { value: '', label: 'Todos' },
            { value: 'none', label: 'Sem assinatura' },
            ...subStatuses.map((s) => ({ value: s, label: subStatusLabels[s] ?? s })),
          ]}
        />
      </div>
      <DataTable
        columns={columns}
        rows={filtered}
        rowKey={(r) => r.id}
        loading={isLoading}
        onRowClick={(r) => navigate(`/usuarios/${r.id}`)}
        selectable
        actions={[
          { label: 'Visualizar', onClick: (r) => navigate(`/usuarios/${r.id}`) },
          { label: 'Editar', onClick: (r) => navigate(`/usuarios/${r.id}/editar`) },
          { label: 'Excluir', danger: true, onClick: (r) => setDeleteTarget(r) },
        ]}
      />
      <ConfirmModal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteUser.mutate(deleteTarget)}
        message="Tem certeza que deseja excluir este usuário? Esta ação não pode ser desfeita."
        loading={deleteUser.isPending}
      />
    </div>
  )
}
