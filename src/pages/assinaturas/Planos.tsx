import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { fmtCurrency } from '@/lib/format'
import { logActivity } from '@/lib/activityLog'
import { DataTable, Column } from '@/components/ui/DataTable'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { ConfirmModal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import type { Plan } from '@/types'

function enabledFeatureCount(plan: Plan) {
  if (Array.isArray(plan.features) && plan.features.length > 0) {
    return plan.features.filter((feature) => feature.enabled).length
  }
  return Object.values(plan.permissions ?? {}).filter(Boolean).length
}

export default function Planos() {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const { toast } = useToast()
  const [toDelete, setToDelete] = useState<Plan | null>(null)

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ['plans'],
    queryFn: async () => {
      const { data } = await supabase.from('plans').select('*').order('price_cents')
      return (data ?? []) as Plan[]
    },
  })

  const del = useMutation({
    mutationFn: async (p: Plan) => {
      const { error } = await supabase.from('plans').delete().eq('id', p.id)
      if (error) throw error
      await logActivity('plans', p.id, 'delete', { name: p.name })
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['plans'] }); toast('success', 'Plano excluído') },
    onError: (e) => toast('error', `Erro: ${e.message}`),
  })

  const columns: Column<Plan>[] = [
    {
      key: 'image_url',
      header: 'Imagem',
      width: '72px',
      render: (r) => r.image_url
        ? <img src={r.image_url} alt={r.name} className="h-12 w-12 rounded-md object-cover" />
        : <span className="flex h-12 w-12 items-center justify-center rounded-md bg-background text-caption text-text-secondary">—</span>,
    },
    { key: 'name', header: 'Nome', sortable: true, sortValue: (r) => r.name },
    { key: 'price', header: 'Preço', render: (r) => fmtCurrency(r.price_cents) },
    {
      key: 'annual_price',
      header: 'Assinatura anual',
      render: (r) => r.annual_enabled && r.annual_price_cents != null ? (
        <div className="flex flex-col">
          <span>{fmtCurrency(r.annual_price_cents)} / ano</span>
          <span className="text-caption text-text-secondary">
            12x {fmtCurrency(Math.round(r.annual_price_cents / 12))}
            {r.annual_discount_percent != null ? ` · ${String(r.annual_discount_percent).replace('.', ',')}% desc.` : ''}
          </span>
        </div>
      ) : '—',
    },
    { key: 'billing_period', header: 'Periodicidade', render: (r) => r.billing_period },
    { key: 'active', header: 'Status', render: (r) => <Badge status={r.active ? 'active' : 'inactive'} /> },
    { key: 'features', header: 'Itens', render: (r) => `${enabledFeatureCount(r)} item${enabledFeatureCount(r) === 1 ? '' : 's'}` },
  ]

  return (
    <div className="flex flex-col gap-3">
      <Breadcrumb items={[{ label: 'Assinaturas', to: '/assinaturas' }, { label: 'Planos' }]} />
      <div className="flex items-center justify-between">
        <h1 className="text-h2 font-display">Planos</h1>
        <Button iconLeft={<Plus size={16} />} onClick={() => navigate('/assinaturas/planos/novo')}>Novo plano</Button>
      </div>
      <DataTable
        columns={columns} rows={rows} rowKey={(r) => r.id} loading={isLoading}
        actions={[
          { label: 'Editar', onClick: (r) => navigate(`/assinaturas/planos/${r.id}/editar`) },
          { label: 'Excluir', danger: true, onClick: (r) => setToDelete(r) },
        ]}
      />

      <ConfirmModal
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        onConfirm={() => { if (toDelete) del.mutate(toDelete); setToDelete(null) }}
        message={`Excluir o plano "${toDelete?.name}"?`}
        loading={del.isPending}
      />
    </div>
  )
}
