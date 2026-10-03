import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, X, Leaf } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { fmtDate } from '@/lib/format'
import { logActivity } from '@/lib/activityLog'
import { DataTable, Column } from '@/components/ui/DataTable'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { SearchInput } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { ConfirmModal } from '@/components/ui/Modal'
import { EmptyState } from '@/components/ui/Misc'
import { useToast } from '@/components/ui/Toast'
import type { Tip } from '@/types'

export default function Artigos() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { toast } = useToast()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [category, setCategory] = useState('')
  const [toDelete, setToDelete] = useState<Tip | null>(null)

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ['tips', search, status, category],
    queryFn: async () => {
      let q = supabase.from('tips').select('*').order('created_at', { ascending: false })
      if (search) q = q.ilike('title', `%${search}%`)
      if (status) q = q.eq('status', status)
      if (category) q = q.eq('category', category)
      const { data } = await q
      return (data ?? []) as Tip[]
    },
  })

  const categories = [...new Set(rows.map((r) => r.category).filter(Boolean))] as string[]

  const del = useMutation({
    mutationFn: async (tip: Tip) => {
      const { error } = await supabase.from('tips').delete().eq('id', tip.id)
      if (error) throw error
      await logActivity('tips', tip.id, 'delete', { title: tip.title })
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['tips'] }); toast('success', 'Artigo excluído') },
    onError: (e) => toast('error', `Erro ao excluir: ${e.message}`),
  })

  const unpublish = useMutation({
    mutationFn: async (tip: Tip) => {
      const { error } = await supabase.from('tips').update({ status: 'inactive', published: false }).eq('id', tip.id)
      if (error) throw error
      await logActivity('tips', tip.id, 'update', { action: 'unpublish' })
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['tips'] }); toast('success', 'Artigo despublicado') },
    onError: (e) => toast('error', `Erro: ${e.message}`),
  })

  const empty = (
    <EmptyState
      icon={Leaf}
      title="Nenhum artigo encontrado"
      description="Ainda não existem artigos cadastrados na plataforma. Que tal criar o primeiro?"
      actionLabel="Novo artigo"
      onAction={() => navigate('/conteudos/artigos/novo')}
    />
  )

  const columns: Column<Tip>[] = [
    {
      key: 'image_url', header: 'Capa', width: '64px',
      render: (r) => r.image_url
        ? <img src={r.image_url} alt="" className="h-10 w-10 rounded-md object-cover" />
        : <span className="flex h-10 w-10 items-center justify-center rounded-md bg-accent text-text-secondary text-caption">—</span>,
    },
    { key: 'title', header: 'Título', sortable: true, sortValue: (r) => r.title },
    { key: 'category', header: 'Categoria', render: (r) => r.category ?? '—' },
    { key: 'author_name', header: 'Autor', render: (r) => r.author_name ?? '—' },
    { key: 'status', header: 'Status', render: (r) => <Badge status={r.status} /> },
    { key: 'featured', header: 'Destaque', render: (r) => (r.featured ? <Badge status="featured" /> : '—') },
    { key: 'created_at', header: 'Criado em', sortable: true, sortValue: (r) => r.created_at, render: (r) => fmtDate(r.created_at) },
  ]

  const hasFilters = search || status || category
  function clearFilters() {
    setSearch('')
    setStatus('')
    setCategory('')
  }

  return (
    <div className="flex flex-col gap-3">
      <Breadcrumb items={[{ label: 'Conteúdos' }, { label: 'Artigos' }]} />
      <div className="flex items-center justify-between">
        <h1 className="text-h2 font-display">Artigos</h1>
        <Button iconLeft={<Plus size={16} />} onClick={() => navigate('/conteudos/artigos/novo')}>Novo artigo</Button>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <SearchInput placeholder="Buscar por título…" value={search} onChange={(e) => setSearch(e.target.value)} className="w-64" />
        <Select
          className="w-44"
          placeholder="Todos os status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          options={[
            { value: 'published', label: 'Publicado' },
            { value: 'draft', label: 'Rascunho' },
            { value: 'inactive', label: 'Inativo' },
          ]}
        />
        <Select
          className="w-44"
          placeholder="Todas as categorias"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          options={categories.map((c) => ({ value: c, label: c }))}
        />
        {hasFilters && (
          <Button variant="ghost" onClick={clearFilters} className="text-text-secondary" iconLeft={<X size={14} />}>Limpar</Button>
        )}
      </div>
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        loading={isLoading}
        emptyComponent={empty}
        actions={[
          { label: 'Visualizar', onClick: (r) => navigate(`/conteudos/artigos/${r.id}/preview`) },
          { label: 'Editar', onClick: (r) => navigate(`/conteudos/artigos/${r.id}`) },
          { label: 'Despublicar', onClick: (r) => unpublish.mutate(r) },
          { label: 'Excluir', danger: true, onClick: (r) => setToDelete(r) },
        ]}
      />
      <ConfirmModal
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        onConfirm={() => { if (toDelete) del.mutate(toDelete); setToDelete(null) }}
        message={`Tem certeza que deseja excluir "${toDelete?.title}"? Esta ação não pode ser desfeita.`}
        loading={del.isPending}
      />
    </div>
  )
}
