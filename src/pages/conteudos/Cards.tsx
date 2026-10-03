import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, Pencil, Trash2, Leaf, Image } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { logActivity } from '@/lib/activityLog'
import { Button } from '@/components/ui/Button'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { SearchInput } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/Misc'
import { ConfirmModal } from '@/components/ui/Modal'
import { Pagination } from '@/components/ui/Pagination'
import { useToast } from '@/components/ui/Toast'
import type { Asset } from '@/types'

const PAGE_SIZE = 12
const STATUS_OPTIONS = [
  { value: 'published', label: 'Publicado' },
  { value: 'draft', label: 'Rascunho' },
  { value: 'inactive', label: 'Inativo' },
]

export default function Cards() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { toast } = useToast()
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [toDelete, setToDelete] = useState<Asset | null>(null)

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ['cards', search, category, status],
    queryFn: async () => {
      let q = supabase.from('assets').select('*').order('sort_order', { ascending: true })
      if (search) q = q.ilike('name', `%${search}%`)
      if (category) q = q.eq('category', category)
      if (status) q = q.eq('status', status)
      const { data } = await q
      return (data ?? []) as Asset[]
    },
  })

  const categories = [...new Set(rows.map((r) => r.category).filter(Boolean))] as string[]
  const filtered = rows
  const total = filtered.length
  const pageRows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const del = useMutation({
    mutationFn: async (a: Asset) => {
      const { error } = await supabase.from('assets').delete().eq('id', a.id)
      if (error) throw error
      await logActivity('assets', a.id, 'delete', { name: a.name })
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['cards'] }); toast('success', 'Card excluído') },
    onError: (e) => toast('error', `Erro: ${e.message}`),
  })

  const hasFilters = search || category || status
  function clearFilters() { setSearch(''); setCategory(''); setStatus(''); setPage(1) }

  if (isLoading) return <p className="text-text-secondary">Carregando…</p>

  return (
    <div className="flex flex-col gap-3">
      <Breadcrumb items={[{ label: 'Conteúdos' }, { label: 'Cards' }]} />
      <div className="flex items-center justify-between">
        <h1 className="text-h2 font-display">Cards</h1>
        <Button iconLeft={<Plus size={16} />} onClick={() => navigate('/conteudos/cards/novo')}>Novo card</Button>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <SearchInput placeholder="Buscar por nome…" value={search} onChange={(e) => setSearch(e.target.value)} className="w-64" />
        <Select
          className="w-44" placeholder="Todas as categorias" value={category} onChange={(e) => setCategory(e.target.value)}
          options={categories.map((c) => ({ value: c, label: c }))}
        />
        <Select
          className="w-44" placeholder="Todos os status" value={status} onChange={(e) => setStatus(e.target.value)}
          options={STATUS_OPTIONS}
        />
        {hasFilters && <Button variant="ghost" onClick={clearFilters} className="text-text-secondary">Limpar</Button>}
      </div>

      {rows.length === 0 ? (
        <EmptyState icon={Leaf} title="Nenhum card encontrado" description="Ainda não existem cards cadastrados." actionLabel="Novo card" onAction={() => navigate('/conteudos/cards/novo')} />
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {pageRows.map((c) => (
              <div key={c.id} className="group relative rounded-md border border-border bg-surface shadow-xs overflow-hidden">
                <div className="relative aspect-[3/4] bg-background">
                  {c.image_url ? (
                    <img src={c.image_url} alt={c.name} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-accent">
                      <Image size={32} />
                    </div>
                  )}
                  <div className="absolute bottom-2 left-2">
                    <Badge status={c.status ?? 'inactive'} />
                  </div>
                </div>
                <div className="p-3">
                  <h3 className="text-body font-medium text-text-primary truncate" title={c.name}>{c.name}</h3>
                  {c.category && <span className="text-caption text-text-secondary">{c.category}</span>}
                </div>
                <div className="absolute right-2 top-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button onClick={() => navigate(`/conteudos/cards/${c.id}`)} className="rounded-md bg-surface p-1.5 text-text-secondary shadow-sm hover:text-primary" title="Editar"><Pencil size={14} /></button>
                  <button onClick={() => setToDelete(c)} className="rounded-md bg-surface p-1.5 text-text-secondary shadow-sm hover:text-red-600" title="Excluir"><Trash2 size={14} /></button>
                </div>
              </div>
            ))}
          </div>
          <Pagination total={total} page={page} pageSize={PAGE_SIZE} onPageChange={setPage} />
        </>
      )}

      <ConfirmModal
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        onConfirm={() => { if (toDelete) del.mutate(toDelete); setToDelete(null) }}
        message={`Excluir o card "${toDelete?.name}"?`}
        loading={del.isPending}
      />
    </div>
  )
}
