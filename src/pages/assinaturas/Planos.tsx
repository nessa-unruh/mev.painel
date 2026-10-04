import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { fmtCurrency } from '@/lib/format'
import { DataTable, Column } from '@/components/ui/DataTable'
import { Badge } from '@/components/ui/Badge'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import type { Plan } from '@/types'

function enabledFeatureCount(plan: Plan) {
  if (Array.isArray(plan.features) && plan.features.length > 0) {
    return plan.features.filter((feature) => feature.enabled).length
  }
  return Object.values(plan.permissions ?? {}).filter(Boolean).length
}

export default function Planos() {
  const navigate = useNavigate()

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ['plans'],
    queryFn: async () => {
      const { data } = await supabase.from('plans').select('*').order('price_cents')
      return (data ?? []) as Plan[]
    },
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
      <div>
        <h1 className="text-h2 font-display">Planos</h1>
        <p className="mt-1 text-small text-text-secondary">
          Planos fixos vinculados à integração de pagamento. A criação e exclusão estão desativadas.
        </p>
      </div>
      <DataTable
        columns={columns} rows={rows} rowKey={(r) => r.id} loading={isLoading}
        actions={[
          { label: 'Editar', onClick: (r) => navigate(`/assinaturas/planos/${r.id}/editar`) },
        ]}
      />
    </div>
  )
}
