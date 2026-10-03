import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { fmtDate } from '@/lib/format'
import { DataTable, Column } from '@/components/ui/DataTable'
import { Badge } from '@/components/ui/Badge'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { Select } from '@/components/ui/Select'
import type { Subscription, Profile } from '@/types'

type Row = Subscription & { profile?: Pick<Profile, 'full_name' | 'email'> | null }

export default function Assinaturas() {
  const [status, setStatus] = useState('')
  const [store, setStore] = useState('')

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ['subscriptions'],
    queryFn: async () => {
      const { data: subs } = await supabase.from('subscriptions').select('*').order('created_at', { ascending: false })
      const list = (subs ?? []) as Subscription[]
      const ids = [...new Set(list.map((s) => s.user_id))]
      let profiles: Pick<Profile, 'id' | 'full_name' | 'email'>[] = []
      if (ids.length) {
        const { data } = await supabase.from('profiles').select('id, full_name, email').in('id', ids)
        profiles = (data ?? []) as typeof profiles
      }
      return list.map((s) => ({ ...s, profile: profiles.find((p) => p.id === s.user_id) ?? null })) as Row[]
    },
  })

  const statuses = [...new Set(rows.map((r) => r.status))].filter(Boolean)
  const stores = [...new Set(rows.map((r) => r.store).filter(Boolean))] as string[]
  const filtered = rows.filter((r) => (!status || r.status === status) && (!store || r.store === store))

  const columns: Column<Row>[] = [
    { key: 'user', header: 'Usuário', render: (r) => r.profile?.full_name ?? r.profile?.email ?? r.user_id.slice(0, 8) },
    { key: 'plan', header: 'Plano', render: (r) => r.plan ?? r.plan_id ?? '—' },
    { key: 'status', header: 'Status', render: (r) => <Badge status={r.status}>{r.status}</Badge> },
    { key: 'store', header: 'Loja', render: (r) => r.store ?? '—' },
    { key: 'expires_at', header: 'Expira em', sortable: true, sortValue: (r) => r.expires_at ?? '', render: (r) => fmtDate(r.expires_at) },
    { key: 'created_at', header: 'Criada em', sortable: true, sortValue: (r) => r.created_at, render: (r) => fmtDate(r.created_at) },
  ]

  return (
    <div className="flex flex-col gap-3">
      <Breadcrumb items={[{ label: 'Assinaturas' }]} />
      <h1 className="text-h2 font-display">Assinaturas</h1>
      <div className="flex gap-2">
        <Select className="w-48" placeholder="Todos os status" value={status} onChange={(e) => setStatus(e.target.value)}
          options={statuses.map((s) => ({ value: s, label: s }))} />
        <Select className="w-48" placeholder="Todas as lojas" value={store} onChange={(e) => setStore(e.target.value)}
          options={stores.map((s) => ({ value: s, label: s }))} />
      </div>
      <DataTable columns={columns} rows={filtered} rowKey={(r) => r.id} loading={isLoading} />
    </div>
  )
}
