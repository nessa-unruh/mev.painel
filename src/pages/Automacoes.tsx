import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { fmtDateTime } from '@/lib/format'
import { DataTable, Column } from '@/components/ui/DataTable'
import { Badge } from '@/components/ui/Badge'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { Tabs, TabPanel } from '@/components/ui/Tabs'
import { Select } from '@/components/ui/Select'
import type { EmailLog, WhatsappLog } from '@/types'

export default function Automacoes() {
  const [tab, setTab] = useState('email')
  const [status, setStatus] = useState('')

  const { data: emails = [], isLoading: loadingEmails } = useQuery({
    queryKey: ['email_logs'],
    queryFn: async () => {
      const { data } = await supabase.from('email_logs').select('*').order('sent_at', { ascending: false }).limit(200)
      return (data ?? []) as EmailLog[]
    },
  })
  const { data: whats = [], isLoading: loadingWhats } = useQuery({
    queryKey: ['whatsapp_logs'],
    queryFn: async () => {
      const { data } = await supabase.from('whatsapp_logs').select('*').order('sent_at', { ascending: false }).limit(200)
      return (data ?? []) as WhatsappLog[]
    },
  })

  const emailStatuses = [...new Set(emails.map((e) => e.status).filter(Boolean))] as string[]
  const filteredEmails = status ? emails.filter((e) => e.status === status) : emails

  const emailCols: Column<EmailLog>[] = [
    { key: 'recipient', header: 'Destinatário', render: (r) => r.recipient ?? '—' },
    { key: 'type', header: 'Tipo', render: (r) => r.type ?? '—' },
    { key: 'status', header: 'Status', render: (r) => <Badge status={r.status ?? 'pending'}>{r.status ?? '—'}</Badge> },
    { key: 'error', header: 'Erro', render: (r) => r.error_message ?? '—' },
    { key: 'sent_at', header: 'Enviado em', sortable: true, sortValue: (r) => r.sent_at ?? '', render: (r) => fmtDateTime(r.sent_at) },
  ]
  const whatsCols: Column<WhatsappLog>[] = [
    { key: 'phone', header: 'Telefone', render: (r) => r.phone ?? '—' },
    { key: 'type', header: 'Tipo', render: (r) => r.type ?? '—' },
    { key: 'status', header: 'Status', render: (r) => <Badge status={r.status ?? 'pending'}>{r.status ?? '—'}</Badge> },
    { key: 'error', header: 'Erro', render: (r) => r.error_message ?? '—' },
    { key: 'sent_at', header: 'Enviado em', sortable: true, sortValue: (r) => r.sent_at ?? '', render: (r) => fmtDateTime(r.sent_at) },
  ]

  return (
    <div className="flex flex-col gap-3">
      <Breadcrumb items={[{ label: 'Automações' }]} />
      <h1 className="text-h2 font-display">Automações</h1>
      <p className="text-body text-text-secondary">
        Logs de disparo de e-mail e WhatsApp. O envio em si é feito pelas integrações externas
        (configurar credenciais em Configurações quando definidas).
      </p>
      <Tabs tabs={[{ key: 'email', label: 'E-mails' }, { key: 'whatsapp', label: 'WhatsApp' }]} active={tab} onChange={setTab} />
      {tab === 'email' && (
        <TabPanel>
          <div className="flex flex-col gap-3">
            <Select className="w-48" placeholder="Todos os status" value={status} onChange={(e) => setStatus(e.target.value)}
              options={emailStatuses.map((s) => ({ value: s, label: s }))} />
            <DataTable columns={emailCols} rows={filteredEmails} rowKey={(r) => r.id} loading={loadingEmails} />
          </div>
        </TabPanel>
      )}
      {tab === 'whatsapp' && (
        <TabPanel>
          <DataTable columns={whatsCols} rows={whats} rowKey={(r) => r.id} loading={loadingWhats} />
        </TabPanel>
      )}
    </div>
  )
}
