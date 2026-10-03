import { ChevronLeft, ChevronRight } from 'lucide-react'
import clsx from 'clsx'

interface Props {
  total: number
  pageSize?: number
  page: number
  onPageChange: (p: number) => void
}

export function Pagination({ total, pageSize = 12, page, onPageChange }: Props) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const current = Math.min(page, totalPages)
  const from = total === 0 ? 0 : (current - 1) * pageSize + 1
  const to = Math.min(current * pageSize, total)

  return (
    <div className="flex items-center justify-between border-t border-border px-3 py-2 text-small text-text-secondary">
      <span>Mostrando {from}–{to} de {total}</span>
      <div className="flex items-center gap-1">
        <button className="p-1 rounded-sm hover:bg-border/60 disabled:opacity-40" disabled={current <= 1} onClick={() => onPageChange(current - 1)}>
          <ChevronLeft size={16} />
        </button>
        {Array.from({ length: totalPages }).slice(0, 7).map((_, i) => (
          <button
            key={i}
            onClick={() => onPageChange(i + 1)}
            className={clsx('h-7 w-7 rounded-sm text-small', current === i + 1 ? 'bg-primary text-white' : 'hover:bg-border/60')}
          >
            {i + 1}
          </button>
        ))}
        <button className="p-1 rounded-sm hover:bg-border/60 disabled:opacity-40" disabled={current >= totalPages} onClick={() => onPageChange(current + 1)}>
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  )
}
