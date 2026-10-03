import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { fmtDate, fmtDateTime } from '@/lib/format'
import { logActivity } from '@/lib/activityLog'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Select'
import { Textarea, Input } from '@/components/ui/Input'
import { useToast } from '@/components/ui/Toast'
import { STAGES } from './Crm'
import type { CrmLead, CrmActivity, Profile } from '@/types'

const ACTIVITY_TYPES = [
  { value: 'nota', label: 'Nota' },
  { value: 'ligacao', label: 'Ligação' },
  { value: 'email', label: 'E-mail' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'reuniao', label: 'Reunião' },
]

export default function LeadDetalhe() {
  const { id } = useParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { toast } = useToast()
  const [actType, setActType] = useState('nota')
  const [actDesc, setActDesc] = useState('')
  const [convertEmail, setConvertEmail] = useState('')
  const [saving, setSaving] = useState(false)

  const { data: lead } = useQuery({
    queryKey: ['lead', id],
    queryFn: async () => {
      const { data } = await supabase.from('crm_leads').select('*').eq('id', id!).single()
      return data as CrmLead | null
    },
  })
  const { data: activities = [] } = useQuery({
    queryKey: ['lead-activities', id],
    queryFn: async () => {
      const { data } = await supabase.from('crm_activities').select('*').eq('lead_id', id!).order('created_at', { ascending: false })
      return (data ?? []) as CrmActivity[]
    },
  })

  useEffect(() => {
    if (lead?.user_id) navigate(`/usuarios/${lead.user_id}`, { replace: true })
  }, [lead, navigate])

  async function addActivity() {
    const { data: { user } } = await supabase.auth.getUser()
    const { error } = await supabase.from('crm_activities').insert({
      lead_id: id!, type: actType, description: actDesc, created_by: user?.id,
    })
    if (error) { toast('error', `Erro: ${error.message}`); return }
    await logActivity('crm_activities', id!, 'create', { type: actType })
    setActDesc('')
    qc.invalidateQueries({ queryKey: ['lead-activities', id] })
    toast('success', 'Atividade registrada')
  }

  async function updateStage(stage: string) {
    const { error } = await supabase.from('crm_leads').update({ stage, updated_at: new Date().toISOString() }).eq('id', id!)
    if (error) { toast('error', `Erro: ${error.message}`); return }
    await logActivity('crm_leads', id!, 'update', { stage })
    qc.invalidateQueries({ queryKey: ['lead', id] })
    qc.invalidateQueries({ queryKey: ['leads'] })
  }

  async function convertToUser() {
    setSaving(true)
    const { data: profile } = await supabase.from('profiles').select('id').eq('email', convertEmail).maybeSingle() as { data: Pick<Profile, 'id'> | null }
    if (!profile) {
      toast('error', 'Nenhum usuário encontrado com esse e-mail')
      setSaving(false)
      return
    }
    const { error } = await supabase.from('crm_leads').update({ user_id: profile.id }).eq('id', id!)
    setSaving(false)
    if (error) { toast('error', `Erro: ${error.message}`); return }
    await logActivity('crm_leads', id!, 'update', { converted_user_id: profile.id })
    toast('success', 'Lead vinculado ao usuário')
    qc.invalidateQueries({ queryKey: ['lead', id] })
  }

  if (!lead) return <p className="text-text-secondary">Carregando…</p>
  if (lead.user_id) return null

  return (
    <div className="flex flex-col gap-3 max-w-3xl">
      <Breadcrumb items={[{ label: 'CRM', to: '/crm' }, { label: lead.name }]} />
      <div className="flex items-center justify-between">
        <h1 className="text-h2 font-display">{lead.name}</h1>
        <Badge tone="sage">{STAGES.find((s) => s.key === lead.stage)?.label ?? lead.stage}</Badge>
      </div>

      <div className="rounded-md border border-border bg-surface p-4 shadow-xs grid grid-cols-2 gap-3">
        <div><div className="text-caption text-text-secondary">E-mail</div><div className="text-body">{lead.email ?? '—'}</div></div>
        <div><div className="text-caption text-text-secondary">Telefone</div><div className="text-body">{lead.phone ?? '—'}</div></div>
        <div><div className="text-caption text-text-secondary">Origem</div><div className="text-body">{lead.source ?? '—'}</div></div>
        <div><div className="text-caption text-text-secondary">Criado em</div><div className="text-body">{fmtDate(lead.created_at)}</div></div>
        <div className="col-span-2"><div className="text-caption text-text-secondary">Notas</div><div className="text-body">{lead.notes ?? '—'}</div></div>
        <Select
          label="Etapa do funil"
          value={lead.stage}
          onChange={(e) => updateStage(e.target.value)}
          options={STAGES.map((s) => ({ value: s.key, label: s.label }))}
        />
      </div>

      {!lead.user_id && (
        <div className="rounded-md border border-border bg-surface p-4 shadow-xs flex items-end gap-2">
          <Input label="Converter em usuário (e-mail cadastrado)" value={convertEmail} onChange={(e) => setConvertEmail(e.target.value)} className="flex-1" />
          <Button onClick={convertToUser} loading={saving} disabled={!convertEmail}>Vincular</Button>
        </div>
      )}

      <div className="rounded-md border border-border bg-surface p-4 shadow-xs flex flex-col gap-3">
        <h2 className="text-h4 font-display">Linha do tempo</h2>
        <div className="flex gap-2 items-end">
          <Select label="Tipo" value={actType} onChange={(e) => setActType(e.target.value)} options={ACTIVITY_TYPES} className="w-44" />
          <Textarea label="Descrição" value={actDesc} onChange={(e) => setActDesc(e.target.value)} className="flex-1" />
          <Button onClick={addActivity} disabled={!actDesc}>Adicionar</Button>
        </div>
        <div className="divide-y divide-border">
          {activities.length === 0 && <p className="py-3 text-text-secondary text-body">Nenhuma atividade registrada.</p>}
          {activities.map((a) => (
            <div key={a.id} className="py-2 flex justify-between text-body">
              <span><Badge tone="sage">{ACTIVITY_TYPES.find((t) => t.value === a.type)?.label ?? a.type}</Badge> {a.description}</span>
              <span className="text-caption text-text-secondary">{fmtDateTime(a.created_at)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
