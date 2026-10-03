import { useState, useRef, useEffect } from 'react'
import { Calendar, ChevronDown } from 'lucide-react'
import { format, subDays, subMonths, startOfDay, endOfDay } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import clsx from 'clsx'

export interface DateRange {
  start: Date
  end: Date
  label: string
}

interface Props {
  value: DateRange
  onChange: (range: DateRange) => void
}

const PRESETS: { label: string; value: string; get: () => DateRange }[] = [
  { label: 'Hoje', value: 'today', get: () => ({ start: startOfDay(new Date()), end: endOfDay(new Date()), label: 'Hoje' }) },
  { label: 'Últimos 7 dias', value: '7d', get: () => ({ start: startOfDay(subDays(new Date(), 6)), end: endOfDay(new Date()), label: 'Últimos 7 dias' }) },
  { label: 'Últimos 30 dias', value: '30d', get: () => ({ start: startOfDay(subDays(new Date(), 29)), end: endOfDay(new Date()), label: 'Últimos 30 dias' }) },
  { label: 'Últimos 6 meses', value: '6m', get: () => ({ start: startOfDay(subMonths(new Date(), 6)), end: endOfDay(new Date()), label: 'Últimos 6 meses' }) },
  { label: 'Últimos 12 meses', value: '12m', get: () => ({ start: startOfDay(subMonths(new Date(), 12)), end: endOfDay(new Date()), label: 'Últimos 12 meses' }) },
]

function useOutside(ref: React.RefObject<HTMLElement>, onClick: () => void) {
  useEffect(() => {
    function handle(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onClick()
    }
    document.addEventListener('mousedown', handle)
    return () => document.removeEventListener('mousedown', handle)
  }, [ref, onClick])
}

export function DateRangePicker({ value, onChange }: Props) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const [start, setStart] = useState(format(value.start, 'yyyy-MM-dd'))
  const [end, setEnd] = useState(format(value.end, 'yyyy-MM-dd'))
  useOutside(ref, () => setOpen(false))

  function apply() {
    onChange({ start: startOfDay(new Date(start)), end: endOfDay(new Date(end)), label: 'Personalizado' })
    setOpen(false)
  }

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 rounded-md border border-border bg-surface px-3 py-2 text-body text-text-primary hover:bg-background"
      >
        <Calendar size={16} className="text-text-secondary" />
        <span>
          {format(value.start, 'dd/MM/yyyy', { locale: ptBR })} — {format(value.end, 'dd/MM/yyyy', { locale: ptBR })}
        </span>
        <ChevronDown size={14} className={clsx('text-text-secondary transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-1 w-72 rounded-md border border-border bg-surface shadow-md p-3">
          <div className="grid grid-cols-2 gap-2 mb-3">
            <div>
              <label className="text-caption text-text-secondary">De</label>
              <input
                type="date" value={start} onChange={(e) => setStart(e.target.value)}
                className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-body text-text-primary"
              />
            </div>
            <div>
              <label className="text-caption text-text-secondary">Até</label>
              <input
                type="date" value={end} onChange={(e) => setEnd(e.target.value)}
                className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-body text-text-primary"
              />
            </div>
          </div>
          <div className="mb-2 text-caption text-text-secondary">Presets</div>
          <div className="grid grid-cols-2 gap-2">
            {PRESETS.map((p) => (
              <button
                key={p.value}
                onClick={() => { onChange(p.get()); setStart(format(p.get().start, 'yyyy-MM-dd')); setEnd(format(p.get().end, 'yyyy-MM-dd')); setOpen(false) }}
                className="rounded-md border border-border bg-background px-2 py-1.5 text-small text-text-primary hover:border-primary"
              >
                {p.label}
              </button>
            ))}
          </div>
          <button onClick={apply} className="mt-3 w-full rounded-md bg-primary px-3 py-2 text-body text-white hover:bg-secondary">
            Aplicar
          </button>
        </div>
      )}
    </div>
  )
}
