import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { logActivity } from '@/lib/activityLog'
import { fmtDate } from '@/lib/format'
import { DataTable, Column } from '@/components/ui/DataTable'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { SearchInput } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { ConfirmModal } from '@/components/ui/Modal'
import { EmptyState } from '@/components/ui/Misc'
import { useToast } from '@/components/ui/Toast'
import type { Product } from '@/types'

const POSITIONS: { value: string; label: string }[] = [
  { value: 'hero_banners_inferiores', label: 'Banner hero + banners inferiores' },
  { value: 'banners_inferiores', label: 'Banners inferiores' },
]

export default function Produtos() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { toast } = useToast()
  const [search, setSearch] = useState('')
  const [position, setPosition] = useState('')
  const [status, setStatus] = useState('')
  const [toDelete, setToDelete] = useState<Product | null>(null)

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ['products', search, position, status],
    queryFn: async () => {
      let q = supabase.from('products').select('*').order('sort_order', { ascending: true })
      if (search) q = q.ilike('name', `%${search}%`)
      if (position) q = q.eq('position', position)
      if (status) q = q.eq('active', status === 'active')
      const { data } = await q
      return (data ?? []) as Product[]
    },
  })

  const del = useMutation({
    mutationFn: async (p: Product) => {
      const { error } = await supabase.from('products').delete().eq('id', p.id)
      if (error) throw error
      await logActivity('products', p.id, 'delete', { name: p.name })
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['products'] }); toast('success', 'Produto excluído') },
    onError: (e) => toast('error', `Erro: ${e.message}`),
  })

  const hasFilters = search || position || status
  function clearFilters() { setSearch(''); setPosition(''); setStatus('') }

  const columns: Column<Product>[] = [
    { key: 'image', header: 'Imagem', width: '80px',
      render: (p) => p.banner_url
        ? <img src={p.banner_url} className="h-10 w-16 rounded-sm object-cover" />
        : <span className="flex h-10 w-16 items-center justify-center rounded-sm bg-accent text-caption text-text-secondary">—</span>,
    },
    { key: 'name', header: 'Título', sortable: true, sortValue: (p) => p.name },
    { key: 'position', header: 'Posição', render: (p) => POSITIONS.find((o) => o.value === p.position)?.label ?? p.position ?? '—' },
    { key: 'period', header: 'Período',
      render: (p) => {
        const start = fmtDate(p.starts_at)
        const end = fmtDate(p.ends_at)
        return start && end && start !== '—' ? `${start} → ${end}` : start !== '—' ? start : end !== '—' ? end : '—'
      },
    },
    { key: 'status', header: 'Status', render: (p) => <Badge status={p.active ? 'active' : 'inactive'} /> },
  ]

  const empty = <EmptyState title="Nenhum produto encontrado" description="Ainda não existem produtos cadastrados." actionLabel="Novo produto" onAction={() => navigate('/conteudos/produtos/novo')} />

  return (
    <div className="flex flex-col gap-3">
      <Breadcrumb items={[{ label: 'Conteúdos' }, { label: 'Produtos' }]} />
      <div className="flex items-center justify-between">
        <h1 className="text-h2 font-display">Produtos</h1>
        <Button iconLeft={<Plus size={16} />} onClick={() => navigate('/conteudos/produtos/novo')}>Novo produto</Button>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <SearchInput placeholder="Buscar por título…" value={search} onChange={(e) => setSearch(e.target.value)} className="w-64" />
        <Select
          className="w-44" placeholder="Todas as posições" value={position} onChange={(e) => setPosition(e.target.value)}
          options={POSITIONS.map((p) => ({ value: p.value, label: p.label }))}
        />
        <Select
          className="w-44" placeholder="Todos os status" value={status} onChange={(e) => setStatus(e.target.value)}
          options={[{ value: 'active', label: 'Ativo' }, { value: 'inactive', label: 'Inativo' }]}
        />
        {hasFilters && <Button variant="ghost" onClick={clearFilters} className="text-text-secondary" iconLeft={<X size={14} />}>Limpar</Button>}
      </div>
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        loading={isLoading}
        emptyComponent={empty}
        actions={[
          { label: 'Editar', onClick: (r) => navigate(`/conteudos/produtos/${r.id}`) },
          { label: 'Excluir', danger: true, onClick: (r) => setToDelete(r) },
        ]}
      />

      <ConfirmModal
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        onConfirm={() => { if (toDelete) del.mutate(toDelete); setToDelete(null) }}
        message={`Excluir o produto "${toDelete?.name}"?`}
        loading={del.isPending}
      />
    </div>
  )
}
