import { format, parseISO } from 'date-fns'
import { ptBR } from 'date-fns/locale'

export function fmtDate(d?: string | null) {
  if (!d) return '—'
  try {
    return format(parseISO(d), 'dd/MM/yyyy', { locale: ptBR })
  } catch {
    return '—'
  }
}

export function fmtDateTime(d?: string | null) {
  if (!d) return '—'
  try {
    return format(parseISO(d), 'dd/MM/yyyy HH:mm', { locale: ptBR })
  } catch {
    return '—'
  }
}

export function fmtCurrency(cents?: number | null, currency = 'BRL') {
  if (cents == null) return '—'
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency }).format(cents / 100)
}
