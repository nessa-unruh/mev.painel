import { useEffect, useRef, useState } from 'react'
import { ChevronDown, X } from 'lucide-react'
import clsx from 'clsx'

interface Option {
  value: string
  label: string
}

interface Props {
  options: Option[]
  value?: string | string[]
  onChange: (v: string | string[]) => void
  placeholder?: string
  multi?: boolean
  label?: string
  className?: string
}

export function Dropdown({ options, value, onChange, placeholder = 'Selecione', multi, label, className }: Props) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  const values = multi ? (Array.isArray(value) ? value : []) : []
  const display = multi
    ? values.length
      ? values.map((v) => options.find((o) => o.value === v)?.label ?? v).join(', ')
      : placeholder
    : options.find((o) => o.value === value)?.label ?? placeholder

  return (
    <div className={clsx('flex flex-col gap-1', className)} ref={ref}>
      {label && <span className="text-small font-medium text-text-primary">{label}</span>}
      <div className="relative">
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="flex w-full items-center justify-between rounded-md border border-border bg-surface px-3 py-2 text-body text-text-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
        >
          <span className={clsx(!value || (Array.isArray(value) && value.length === 0) ? 'text-text-secondary' : '')}>{display}</span>
          <ChevronDown size={16} className="text-text-secondary" />
        </button>
        {open && (
          <div className="absolute z-30 mt-1 w-full rounded-md border border-border bg-surface shadow-md py-1 max-h-56 overflow-auto">
            {options.map((o) => {
              const checked = multi ? values.includes(o.value) : value === o.value
              return (
                <button
                  key={o.value}
                  type="button"
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-body hover:bg-background"
                  onClick={() => {
                    if (multi) {
                      const next = checked ? values.filter((v) => v !== o.value) : [...values, o.value]
                      onChange(next)
                    } else {
                      onChange(o.value)
                      setOpen(false)
                    }
                  }}
                >
                  {multi && (
                    <span className={clsx('flex h-4 w-4 items-center justify-center rounded-sm border', checked ? 'bg-primary border-primary text-white' : 'border-border')}>
                      {checked && <X size={10} />}
                    </span>
                  )}
                  {o.label}
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
