import { forwardRef, SelectHTMLAttributes } from 'react'
import { ChevronDown } from 'lucide-react'
import clsx from 'clsx'

interface Props extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string
  error?: string
  options: { value: string; label: string }[]
  placeholder?: string
}

export const Select = forwardRef<HTMLSelectElement, Props>(
  ({ label, error, options, placeholder, className, ...rest }, ref) => (
    <div className={clsx('flex flex-col gap-1', className)}>
      {label && <label className="text-small font-medium text-text-primary">{label}</label>}
      <div className="relative">
        <select
          ref={ref}
          className={clsx(
            'w-full appearance-none rounded-md border border-border bg-surface py-2 pl-3 pr-10 text-body text-text-primary focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary',
            error && 'border-red-400',
          )}
          style={{ paddingRight: '2.5rem' }}
          {...rest}
        >
          {placeholder && <option value="">{placeholder}</option>}
          {options.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
        <ChevronDown size={16} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-text-secondary pointer-events-none" />
      </div>
      {error && <span className="text-caption text-red-600">{error}</span>}
    </div>
  ),
)
Select.displayName = 'Select'
