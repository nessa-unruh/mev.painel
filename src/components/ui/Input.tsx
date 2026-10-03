import { forwardRef, InputHTMLAttributes, TextareaHTMLAttributes } from 'react'
import { Search } from 'lucide-react'
import clsx from 'clsx'

const baseField =
  'w-full rounded-md border border-border bg-surface px-3 py-2 text-body text-text-primary placeholder:text-text-secondary focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors'

interface FieldProps {
  label?: string
  error?: string
  hint?: string
  className?: string
}

function Field({ label, error, hint, className, children }: FieldProps & { children: React.ReactNode }) {
  return (
    <div className={clsx('flex flex-col gap-1', className)}>
      {label && <label className="text-small font-medium text-text-primary">{label}</label>}
      {children}
      {error ? (
        <span className="text-caption text-red-600">{error}</span>
      ) : hint ? (
        <span className="text-caption text-text-secondary">{hint}</span>
      ) : null}
    </div>
  )
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & FieldProps>(
  ({ label, error, hint, className, ...rest }, ref) => (
    <Field label={label} error={error} hint={hint} className={className}>
      <input ref={ref} className={clsx(baseField, error && 'border-red-400')} {...rest} />
    </Field>
  ),
)
Input.displayName = 'Input'

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & FieldProps>(
  ({ label, error, hint, className, ...rest }, ref) => (
    <Field label={label} error={error} hint={hint} className={className}>
      <textarea ref={ref} className={clsx(baseField, 'min-h-[96px] resize-y', error && 'border-red-400')} {...rest} />
    </Field>
  ),
)
Textarea.displayName = 'Textarea'

export function SearchInput({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className={clsx('relative', className)}>
      <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-secondary" />
      <input className={clsx(baseField, 'pl-11')} style={{ paddingLeft: '2.75rem' }} {...rest} />
    </div>
  )
}
