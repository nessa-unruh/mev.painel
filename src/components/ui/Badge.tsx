import clsx from 'clsx'
import { ReactNode } from 'react'

type Tone = 'green' | 'amber' | 'red' | 'gray' | 'sage'

const tones: Record<Tone, string> = {
  green: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  amber: 'bg-amber-50 text-amber-700 border-amber-200',
  red: 'bg-red-50 text-red-700 border-red-200',
  gray: 'bg-border/60 text-text-secondary border-border',
  sage: 'bg-primary/10 text-primary border-primary/20',
}

const statusMap: Record<string, { tone: Tone; label: string }> = {
  published: { tone: 'green', label: 'Publicado' },
  draft: { tone: 'amber', label: 'Rascunho' },
  inactive: { tone: 'gray', label: 'Inativo' },
  active: { tone: 'green', label: 'Ativo' },
  expired: { tone: 'amber', label: 'Expirado' },
  canceled: { tone: 'red', label: 'Cancelado' },
  premium: { tone: 'sage', label: 'Premium' },
  free: { tone: 'gray', label: 'Gratuito' },
  novo: { tone: 'sage', label: 'Novo' },
  featured: { tone: 'amber', label: 'Em destaque' },
  pending: { tone: 'amber', label: 'Pendente' },
  paid: { tone: 'green', label: 'Pago' },
  succeeded: { tone: 'green', label: 'Pago' },
  failed: { tone: 'red', label: 'Falhou' },
  sent: { tone: 'green', label: 'Enviado' },
  delivered: { tone: 'green', label: 'Entregue' },
  error: { tone: 'red', label: 'Erro' },
  blocked: { tone: 'red', label: 'Bloqueado' },
}

export function Badge({ status, children, tone, className }: { status?: string; children?: ReactNode; tone?: Tone; className?: string }) {
  const mapped = status ? statusMap[status.toLowerCase()] : undefined
  const t = tone ?? mapped?.tone ?? 'gray'
  return (
    <span className={clsx('inline-flex items-center rounded-pill border px-2 py-0.5 text-caption font-medium', tones[t], className)}>
      {children ?? mapped?.label ?? status}
    </span>
  )
}
