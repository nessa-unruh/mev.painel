import { ReactNode, useState } from 'react'
import { LucideIcon } from 'lucide-react'
import { Button } from './Button'

export function Tooltip({ content, children }: { content: string; children: ReactNode }) {
  const [show, setShow] = useState(false)
  return (
    <span className="relative inline-flex" onMouseEnter={() => setShow(true)} onMouseLeave={() => setShow(false)}>
      {children}
      {show && (
        <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 whitespace-nowrap rounded-sm bg-text-primary px-2 py-1 text-caption text-white z-50">
          {content}
        </span>
      )}
    </span>
  )
}

export function EmptyState({ icon: Icon, title, description, actionLabel, onAction }: {
  icon?: LucideIcon
  title: string
  description?: string
  actionLabel?: string
  onAction?: () => void
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
      {Icon && <Icon size={40} className="text-accent" />}
      <h3 className="text-h4 font-display">{title}</h3>
      {description && <p className="text-body text-text-secondary max-w-sm">{description}</p>}
      {actionLabel && <Button className="mt-2" onClick={onAction}>{actionLabel}</Button>}
    </div>
  )
}

export function Checklist({ items }: { items: { label: string; checked: boolean }[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {items.map((i, idx) => (
        <li key={idx} className="flex items-center gap-2 text-body">
          <input type="checkbox" checked={i.checked} readOnly className="accent-primary" />
          <span className={i.checked ? '' : 'text-text-secondary'}>{i.label}</span>
        </li>
      ))}
    </ul>
  )
}

export function AvatarGroup({ items, max = 3 }: { items: { name: string; url?: string | null }[]; max?: number }) {
  const shown = items.slice(0, max)
  const extra = items.length - shown.length
  return (
    <div className="flex -space-x-2">
      {shown.map((p, i) =>
        p.url ? (
          <img key={i} src={p.url} alt={p.name} title={p.name} className="h-8 w-8 rounded-pill border-2 border-surface object-cover" />
        ) : (
          <span key={i} title={p.name} className="flex h-8 w-8 items-center justify-center rounded-pill border-2 border-surface bg-accent text-caption font-medium text-text-primary">
            {p.name?.slice(0, 2).toUpperCase()}
          </span>
        ),
      )}
      {extra > 0 && (
        <span className="flex h-8 w-8 items-center justify-center rounded-pill border-2 border-surface bg-border text-caption font-medium">
          +{extra}
        </span>
      )}
    </div>
  )
}
