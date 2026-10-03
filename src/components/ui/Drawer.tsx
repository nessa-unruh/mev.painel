import { ReactNode } from 'react'
import { X } from 'lucide-react'

export function Drawer({ open, onClose, title, children, width = 'w-[420px]' }: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  width?: string
}) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={onClose}>
      <div className={`h-full ${width} max-w-full bg-surface shadow-md flex flex-col`} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h3 className="text-h4 font-display">{title}</h3>
          <button onClick={onClose} className="p-1 rounded-sm hover:bg-border/60"><X size={18} /></button>
        </div>
        <div className="flex-1 overflow-y-auto p-4">{children}</div>
      </div>
    </div>
  )
}
