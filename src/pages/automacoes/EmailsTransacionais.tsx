import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { fmtDateTime } from '@/lib/format'
import { Button } from '@/components/ui/Button'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { SearchInput } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { DataTable, Column } from '@/components/ui/DataTable'
import { Badge } from '@/components/ui/Badge'
import type { AutomationRule, EmailLog } from '@/types'

export default function EmailsTransacionais() {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [tipo, setTipo] = useState('')

  const { data: rules = [], isLoading: loadingRules } = useQuery({
    queryKey: ['automation_rules', 'email'],
    queryFn: async () => {
      const { data } = await supabase.from('automation_rules').select('*').eq('channel', 'email').order('name')
      return (data ?? []) as AutomationRule[]
    },
  })

  const { data: logs = [], isLoading: loadingLogs } = useQuery({
    queryKey: ['email_logs'],
    queryFn: async () => {
      const { data } = await supabase.from('email_logs').select('*').order('sent_at', { ascending: false })
      return (data ?? []) as EmailLog[]
    },
  })

  const lastExecByKey = useMemo(() => {
    const map: Record<string, string | null> = {}
    for (const r of rules) map[r.automation_key] = null
    for (const log of logs) {
      if (log.type && map[log.type] === undefined) continue
      if (log.sent_at && (!map[log.type!] || log.sent_at > map[log.type!]!)) {
        map[log.type!] = log.sent_at
      }
    }
    return map
  }, [rules, logs])

  const tipos = useMemo(
    () => [...new Set(rules.map((r) => r.automation_key).filter(Boolean))],
    [rules],
  )

  const filtered = useMemo(() => {
    const s = search.trim().toLowerCase()
    return rules.filter((r) => {
      const matchesSearch =
        !s ||
        r.name.toLowerCase().includes(s) ||
        (r.trigger_description ?? '').toLowerCase().includes(s) ||
        r.automation_key.toLowerCase().includes(s)
      const matchesStatus = !status || String(r.active) === status
      const matchesTipo = !tipo || r.automation_key === tipo
      return matchesSearch && matchesStatus && matchesTipo
    })
  }, [rules, search, status, tipo])

  const columns: Column<AutomationRule>[] = [
    { key: 'name', header: 'Nome', sortable: true, sortValue: (r) => r.name },
    { key: 'trigger', header: 'Gatilho', render: (r) => r.trigger_description ?? '—' },
    {
      key: 'active',
      header: 'Status',
      render: (r) => <Badge status={r.active ? 'active' : 'inactive'} />,
    },
    {
      key: 'last_run',
      header: 'Última execução',
      sortable: true,
      sortValue: (r) => lastExecByKey[r.automation_key] ?? '',
      render: (r) => fmtDateTime(lastExecByKey[r.automation_key]),
    },
  ]

  return (
    <div className="flex flex-col gap-3">
      <Breadcrumb
        items={[
          { label: 'Automações', to: '/automacoes' },
          { label: 'E-mails transacionais' },
        ]}
      />
      <div className="flex items-center justify-between">
        <h1 className="text-h2 font-display">E-mails transacionais</h1>
        <Button iconLeft={<Plus size={16} />} onClick={() => navigate('/automacoes/emails/novo')}>
          Nova automação
        </Button>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <SearchInput
          placeholder="Buscar por nome, gatilho ou chave"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full max-w-md"
        />
        <Select
          className="w-44"
          placeholder="Todos os status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          options={[
            { value: 'true', label: 'Ativo' },
            { value: 'false', label: 'Inativo' },
          ]}
        />
        <Select
          className="w-56"
          placeholder="Todos os tipos"
          value={tipo}
          onChange={(e) => setTipo(e.target.value)}
          options={tipos.map((t) => ({ value: t, label: t }))}
        />
      </div>

      <DataTable
        columns={columns}
        rows={filtered}
        rowKey={(r) => r.id}
        loading={loadingRules || loadingLogs}
        actions={[{ label: 'Editar', onClick: (r) => navigate(`/automacoes/emails/${r.id}/editar`) }]}
        onRowClick={(r) => navigate(`/automacoes/emails/${r.id}/editar`)}
      />
    </div>
  )
}
