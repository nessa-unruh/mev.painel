import { forwardRef, InputHTMLAttributes } from 'react'
import clsx from 'clsx'

export const Checkbox = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { label?: string }>(
  ({ label, className, ...rest }, ref) => (
    <label className={clsx('inline-flex items-center gap-2 cursor-pointer text-body', className)}>
      <input
        ref={ref}
        type="checkbox"
        className="h-4 w-4 rounded-sm border-border text-primary accent-primary focus:ring-primary/30"
        {...rest}
      />
      {label && <span>{label}</span>}
    </label>
  ),
)
Checkbox.displayName = 'Checkbox'

interface RadioOption {
  value: string
  label: string
}

export function RadioGroup({
  name,
  options,
  value,
  onChange,
  label,
}: {
  name: string
  options: RadioOption[]
  value?: string
  onChange?: (v: string) => void
  label?: string
}) {
  return (
    <div className="flex flex-col gap-1">
      {label && <span className="text-small font-medium text-text-primary">{label}</span>}
      <div className="flex flex-col gap-2">
        {options.map((o) => (
          <label key={o.value} className="inline-flex items-center gap-2 cursor-pointer text-body">
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange?.(o.value)}
              className="h-4 w-4 accent-primary"
            />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </div>
  )
}
