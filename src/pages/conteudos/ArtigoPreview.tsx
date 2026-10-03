import { useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import clsx from 'clsx'
import { supabase } from '@/lib/supabase'
import { fmtDate } from '@/lib/format'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import type { Tip } from '@/types'

export default function ArtigoPreview() {
  const { id } = useParams()
  const navigate = useNavigate()

  const { data: tip } = useQuery({
    queryKey: ['tip', id],
    queryFn: async () => {
      const { data } = await supabase.from('tips').select('*').eq('id', id!).single()
      return data as Tip | null
    },
  })

  if (!tip) return <p className="text-text-secondary">Carregando…</p>

  const textColor = tip.title_color === 'light' ? 'text-white' : 'text-primary'
  const overlay = tip.title_color === 'light' ? 'bg-gradient-to-t from-black/70 via-black/20 to-transparent' : 'bg-gradient-to-t from-white/70 via-white/20 to-transparent'

  return (
    <div className="flex flex-col gap-3 max-w-3xl">
      <Breadcrumb items={[{ label: 'Conteúdos' }, { label: 'Artigos', to: '/conteudos/artigos' }, { label: 'Preview' }]} />
      <div className="flex items-center justify-between">
        <h1 className="text-h2 font-display">Preview do artigo</h1>
        <Button variant="secondary" iconLeft={<ArrowLeft size={14} />} onClick={() => navigate('/conteudos/artigos')}>
          Voltar para a lista
        </Button>
      </div>

      <div className="rounded-md border border-border bg-surface shadow-xs overflow-hidden">
        <div className="relative h-64">
          {tip.image_url ? (
            <img src={tip.image_url} alt="" className="h-full w-full object-cover" />
          ) : (
            <div className="h-full w-full bg-accent" />
          )}
          <div className={clsx('absolute inset-0 flex flex-col justify-end p-4', overlay)}>
            {tip.category && <Badge tone="sage" className="mb-2 w-fit">{tip.category}</Badge>}
            <h2 className={clsx('text-h2 font-display', textColor)}>{tip.title}</h2>
            <div className={clsx('mt-1 flex items-center gap-2 text-small', textColor === 'text-white' ? 'text-white/90' : 'text-text-secondary')}>
              <span>{tip.reading_time_minutes ? `${tip.reading_time_minutes} min de leitura` : 'Tempo de leitura não informado'}</span>
              <span>·</span>
              <span>{fmtDate(tip.created_at)}</span>
              <span>·</span>
              <span>{tip.author_name ?? '—'}</span>
            </div>
          </div>
        </div>

        <div className="p-4">
          {tip.body ? (
            <div
              className="prose prose-sm max-w-none text-body text-text-primary"
              dangerouslySetInnerHTML={{ __html: tip.body }}
            />
          ) : (
            <p className="text-text-secondary">Sem conteúdo.</p>
          )}


        </div>
      </div>
    </div>
  )
}
