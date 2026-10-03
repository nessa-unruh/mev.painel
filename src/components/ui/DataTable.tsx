import { ReactNode, useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, ArrowUpDown, MoreVertical } from 'lucide-react'
import clsx from 'clsx'

export interface Column<T> {
  key: string
  header: string
  render?: (row: T) => ReactNode
  sortable?: boolean
  sortValue?: (row: T) => string | number
  width?: string
}

export interface RowAction<T> {
  label: string
  onClick: (row: T) => void
  danger?: boolean
}

interface Props<T> {
  columns: Column<T>[]
  rows: T[]
  rowKey: (row: T) => string
  actions?: RowAction<T>[]
  selectable?: boolean
  onSelectionChange?: (ids: string[]) => void
  onRowClick?: (row: T) => void
  pageSize?: number
  loading?: boolean
  emptyMessage?: string
  emptyComponent?: React.ReactNode
}

function paginationItems(current: number, totalPages: number): (number | 'ellipsis')[] {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, index) => index + 1)
  if (current <= 4) return [1, 2, 3, 4, 5, 'ellipsis', totalPages]
  if (current >= totalPages - 3) return [1, 'ellipsis', totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages]
  return [1, 'ellipsis', current - 1, current, current + 1, 'ellipsis', totalPages]
}

export function DataTable<T>({ columns, rows, rowKey, actions, selectable, onSelectionChange, onRowClick, pageSize = 10, loading, emptyMessage = 'Nenhum registro encontrado', emptyComponent }: Props<T>) {
  const [page, setPage] = useState(1)
  const [sortKey, setSortKey] = useState<string | null>(null)
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [menuOpen, setMenuOpen] = useState<string | null>(null)

  useEffect(() => {
    setPage(1)
  }, [pageSize])

  const sorted = useMemo(() => {
    if (!sortKey) return rows
    const col = columns.find((c) => c.key === sortKey)
    if (!col?.sortValue) return rows
    const dir = sortDir === 'asc' ? 1 : -1
    return [...rows].sort((a, b) => {
      const va = col.sortValue!(a)
      const vb = col.sortValue!(b)
      return va < vb ? -dir : va > vb ? dir : 0
    })
  }, [rows, sortKey, sortDir, columns])

  const total = sorted.length
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const current = Math.min(page, totalPages)
  const pageRows = sorted.slice((current - 1) * pageSize, current * pageSize)
  const from = total === 0 ? 0 : (current - 1) * pageSize + 1
  const to = Math.min(current * pageSize, total)
  const pageItems = paginationItems(current, totalPages)

  function toggleSort(key: string) {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    else { setSortKey(key); setSortDir('asc') }
  }

  function toggleSelect(id: string) {
    const next = new Set(selected)
    next.has(id) ? next.delete(id) : next.add(id)
    setSelected(next)
    onSelectionChange?.([...next])
  }

  function toggleAll() {
    const all = pageRows.every((r) => selected.has(rowKey(r)))
    const next = new Set(selected)
    pageRows.forEach((r) => (all ? next.delete(rowKey(r)) : next.add(rowKey(r))))
    setSelected(next)
    onSelectionChange?.([...next])
  }

  return (
    <div className="rounded-md border border-border bg-surface shadow-xs overflow-visible">
      <table className="w-full text-body">
        <thead>
          <tr className="border-b border-border text-left text-small text-text-secondary">
            {selectable && (
              <th className="px-3 py-2 w-10">
                <input type="checkbox" className="accent-primary" onChange={toggleAll}
                  checked={pageRows.length > 0 && pageRows.every((r) => selected.has(rowKey(r)))} />
              </th>
            )}
            {columns.map((c) => (
              <th key={c.key} className="px-3 py-2 font-medium" style={{ width: c.width }}>
                {c.sortable ? (
                  <button className="inline-flex items-center gap-1 hover:text-text-primary" onClick={() => toggleSort(c.key)}>
                    {c.header} <ArrowUpDown size={12} />
                  </button>
                ) : c.header}
              </th>
            ))}
            {actions && <th className="px-3 py-2 w-12">Ações</th>}
          </tr>
        </thead>
        <tbody>
          {loading ? (
            <tr><td colSpan={columns.length + 2} className="px-3 py-8 text-center text-text-secondary">Carregando…</td></tr>
          ) : pageRows.length === 0 ? (
            <tr><td colSpan={columns.length + 2} className="px-3 py-8">
              {emptyComponent ?? <span className="text-center block text-text-secondary">{emptyMessage}</span>}
            </td></tr>
          ) : (
            pageRows.map((row) => {
              const id = rowKey(row)
              return (
                <tr
                  key={id}
                  onClick={() => onRowClick?.(row)}
                  className={clsx('border-b border-border last:border-0 hover:bg-background/60', onRowClick && 'cursor-pointer')}
                >
                  {selectable && (
                    <td className="px-3 py-2">
                      <input type="checkbox" className="accent-primary" checked={selected.has(id)} onChange={() => toggleSelect(id)} onClick={(e) => e.stopPropagation()} />
                    </td>
                  )}
                  {columns.map((c) => (
                    <td key={c.key} className="px-3 py-2 align-middle">
                      {c.render ? c.render(row) : String((row as Record<string, unknown>)[c.key] ?? '—')}
                    </td>
                  ))}
                  {actions && (
                    <td className="px-3 py-2 relative">
                      <button className="p-1 rounded-sm hover:bg-border/60" onClick={(e) => { e.stopPropagation(); setMenuOpen(menuOpen === id ? null : id) }}>
                        <MoreVertical size={16} />
                      </button>
                      {menuOpen === id && (
                        <div className="absolute right-2 top-8 z-20 min-w-[140px] rounded-md border border-border bg-surface shadow-md py-1" onClick={(e) => e.stopPropagation()}>
                          {actions.map((a) => (
                            <button
                              key={a.label}
                              className={clsx('w-full text-left px-3 py-1.5 text-body hover:bg-background', a.danger && 'text-red-600')}
                              onClick={(e) => { e.stopPropagation(); setMenuOpen(null); a.onClick(row) }}
                            >
                              {a.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </td>
                  )}
                </tr>
              )
            })
          )}
        </tbody>
      </table>
      <div className="flex items-center justify-between border-t border-border px-3 py-2 text-small text-text-secondary">
        <span>Mostrando {from}–{to} de {total}</span>
        <div className="flex items-center gap-1">
          <button className="p-1 rounded-sm hover:bg-border/60 disabled:opacity-40" disabled={current <= 1} onClick={() => setPage(1)} aria-label="Primeira página">
            <ChevronsLeft size={16} />
          </button>
          <button className="p-1 rounded-sm hover:bg-border/60 disabled:opacity-40" disabled={current <= 1} onClick={() => setPage(current - 1)} aria-label="Página anterior">
            <ChevronLeft size={16} />
          </button>
          {pageItems.map((item, index) => item === 'ellipsis' ? (
            <span key={`ellipsis-${index}`} className="px-1 text-text-secondary">…</span>
          ) : (
            <button
              key={item}
              onClick={() => setPage(item)}
              className={clsx('h-7 min-w-7 rounded-sm px-1 text-small', current === item ? 'bg-primary text-white' : 'hover:bg-border/60')}
            >
              {item}
            </button>
          ))}
          <button className="p-1 rounded-sm hover:bg-border/60 disabled:opacity-40" disabled={current >= totalPages} onClick={() => setPage(current + 1)} aria-label="Próxima página">
            <ChevronRight size={16} />
          </button>
          <button className="p-1 rounded-sm hover:bg-border/60 disabled:opacity-40" disabled={current >= totalPages} onClick={() => setPage(totalPages)} aria-label="Última página">
            <ChevronsRight size={16} />
          </button>
        </div>
      </div>
    </div>
  )
}
