import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { Pencil } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { DataTable, Column } from '@/components/ui/DataTable'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { Button } from '@/components/ui/Button'
import type { Plan } from '@/types'

type FeatureRow = {
  key: string
  label: string
}

const FEATURES: FeatureRow[] = [
  { key: 'artigos', label: 'Artigos' },
  { key: 'cards', label: 'Cards (Biblioteca)' },
  { key: 'avaliacao_ia', label: 'Avaliação por IA' },
  { key: 'comunidade', label: 'Comunidade' },
  { key: 'suporte_prioritario', label: 'Suporte prioritário' },
]

export default function PlanosPermissoes() {
  const navigate = useNavigate()

  const { data: plans = [], isLoading } = useQuery<Plan[]>({
    queryKey: ['plans'],
    queryFn: async () => {
      const { data } = await supabase.from('plans').select('*')
      return (data ?? []) as Plan[]
    },
  })

  const featureRows = (() => {
    const map = new Map(FEATURES.map((feature) => [feature.key, feature.label]))
    plans.forEach((plan) => {
      if (Array.isArray(plan.features)) {
        plan.features.forEach((feature) => {
          if (feature.key) map.set(feature.key, feature.label || feature.key)
        })
      }
      Object.keys(plan.permissions ?? {}).forEach((key) => {
        if (!map.has(key)) map.set(key, key.replace(/_/g, ' '))
      })
    })
    return [...map.entries()].map(([key, label]) => ({ key, label }))
  })()

  function featureEnabled(plan: Plan, key: string) {
    const feature = Array.isArray(plan.features)
      ? plan.features.find((item) => item.key === key)
      : undefined
    return feature ? feature.enabled : !!plan.permissions?.[key]
  }

  const columns: Column<FeatureRow>[] = [
    { key: 'feature', header: 'Item', render: (row) => row.label, width: '180px' },
    ...plans.map((plan) => ({
      key: plan.id,
      header: plan.name,
      render: (row: FeatureRow) => (
        <span className={featureEnabled(plan, row.key) ? 'text-text-primary' : 'text-text-secondary'}>
          {featureEnabled(plan, row.key) ? '✓' : '—'}
        </span>
      ),
    })),
  ]

  return (
    <div className="flex flex-col gap-3">
      <Breadcrumb items={[{ label: 'Assinaturas', to: '/assinaturas' }, { label: 'Permissões dos planos' }]} />
      <div className="flex items-center justify-between">
        <h1 className="text-h2 font-display">Itens dos planos</h1>
        <Button iconLeft={<Pencil size={16} />} onClick={() => navigate('/assinaturas/planos')}>
          Editar plano
        </Button>
      </div>
      <DataTable
        columns={columns}
        rows={featureRows}
        rowKey={(row) => row.key}
        loading={isLoading}
        emptyMessage="Nenhum plano encontrado"
      />
    </div>
  )
}
