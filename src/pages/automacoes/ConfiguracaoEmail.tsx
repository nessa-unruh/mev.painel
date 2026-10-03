import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { logActivity } from '@/lib/activityLog'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { Button } from '@/components/ui/Button'
import { Input, Textarea } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Tabs, TabPanel } from '@/components/ui/Tabs'
import { useToast } from '@/components/ui/Toast'
import type { AutomationRule } from '@/types'

const VARIABLES = [
  { key: 'nome', label: '{{nome}}', example: 'João Silva' },
  { key: 'email', label: '{{email}}', example: 'joao@exemplo.com' },
  { key: 'plano', label: '{{plano}}', example: 'Premium' },
  { key: 'data_cadastro', label: '{{data_cadastro}}', example: '01/01/2024' },
]

const EXAMPLE: Record<string, string> = {
  nome: 'João Silva',
  email: 'joao@exemplo.com',
  plano: 'Premium',
  data_cadastro: '01/01/2024',
}

type FormState = {
  name: string
  automation_key: string
  trigger_description: string
  subject: string
  body_template: string
  send_after: string
  active: boolean
}

const EMPTY: FormState = {
  name: '',
  automation_key: '',
  trigger_description: '',
  subject: '',
  body_template: '',
  send_after: '',
  active: true,
}

function applyVariables(text: string | null) {
  if (!text) return ''
  let out = text
  for (const [k, v] of Object.entries(EXAMPLE)) {
    out = out.replace(new RegExp(`{{\\s*${k}\\s*}}`, 'g'), v)
  }
  return out
}

export default function ConfiguracaoEmail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { toast } = useToast()
  const isNew = !id
  const [tab, setTab] = useState('layout')
  const [form, setForm] = useState({ ...EMPTY })
  const [saving, setSaving] = useState(false)

  const { data: rule, isLoading: loadingRule } = useQuery({
    queryKey: ['automation_rule', id],
    enabled: !isNew,
    queryFn: async () => {
      const { data } = await supabase.from('automation_rules').select('*').eq('id', id!).single()
      return data as AutomationRule | null
    },
  })

  useEffect(() => {
    if (rule) {
      setForm({
        name: rule.name,
        automation_key: rule.automation_key,
        trigger_description: rule.trigger_description ?? '',
        subject: rule.subject ?? '',
        body_template: rule.body_template ?? '',
        send_after: rule.send_after ?? '',
        active: rule.active,
      })
    }
  }, [rule])

  const subjectPreview = useMemo(() => applyVariables(form.subject), [form.subject])
  const bodyPreview = useMemo(() => applyVariables(form.body_template), [form.body_template])

  function insertVariable(key: string) {
    setForm((prev) => ({ ...prev, body_template: (prev.body_template ?? '') + ` {{${key}}}` }))
  }

  async function save() {
    if (!form.name || !form.automation_key) {
      toast('error', 'Preencha o nome e a chave da automação.')
      return
    }

    setSaving(true)
    const payload = {
      channel: 'email',
      name: form.name,
      automation_key: form.automation_key,
      trigger_description: form.trigger_description || null,
      subject: form.subject || null,
      body_template: form.body_template || null,
      send_after: form.send_after || null,
      active: form.active,
      updated_at: new Date().toISOString(),
    }

    const result = isNew
      ? await supabase.from('automation_rules').insert(payload).select('id').single()
      : await supabase.from('automation_rules').update(payload).eq('id', id!).select('id').single()

    setSaving(false)

    if (result.error) {
      toast('error', `Erro: ${result.error.message}`)
      return
    }

    const savedId = result.data?.id ?? id ?? null
    await logActivity('automation_rules', savedId, isNew ? 'create' : 'update', { name: form.name })
    toast('success', isNew ? 'Automação criada' : 'Automação atualizada')
    qc.invalidateQueries({ queryKey: ['automation_rules'] })
    navigate('/automacoes/emails')
  }

  const label = isNew ? 'Nova' : 'Editar'

  return (
    <div className="flex flex-col gap-3 max-w-4xl">
      <Breadcrumb
        items={[
          { label: 'Automações', to: '/automacoes' },
          { label: 'E-mails transacionais', to: '/automacoes/emails' },
          { label: label },
        ]}
      />
      <h1 className="text-h2 font-display">{label} automação</h1>

      <Tabs
        tabs={[
          { key: 'layout', label: 'Layout' },
          { key: 'gatilhos', label: 'Gatilhos' },
          { key: 'avancado', label: 'Avançado' },
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === 'layout' && (
        <TabPanel>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 rounded-md border border-border bg-surface p-4 shadow-xs flex flex-col gap-4">
              <Input
                label="Nome"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
              <Input
                label="Assunto"
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
              />
              <Textarea
                label="Conteúdo"
                rows={10}
                value={form.body_template}
                onChange={(e) => setForm({ ...form, body_template: e.target.value })}
              />
            </div>

            <div className="flex flex-col gap-4">
              <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
                <span className="text-small font-medium text-text-primary">Variáveis disponíveis</span>
                <div className="flex flex-wrap gap-2 mt-2">
                  {VARIABLES.map((v) => (
                    <Button
                      key={v.key}
                      type="button"
                      variant="secondary"
                      className="text-xs py-1 px-2"
                      onClick={() => insertVariable(v.key)}
                    >
                      {v.label}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="rounded-md border border-border bg-surface p-4 shadow-xs flex flex-col gap-2">
                <span className="text-small font-medium text-text-primary">Pré-visualização</span>
                <div className="text-body font-medium text-text-primary">
                  {subjectPreview || 'Assunto do e-mail'}
                </div>
                <div className="text-body text-text-secondary whitespace-pre-wrap">
                  {bodyPreview || 'O conteúdo do e-mail será exibido aqui.'}
                </div>
              </div>
            </div>
          </div>
        </TabPanel>
      )}

      {tab === 'gatilhos' && (
        <TabPanel>
          <div className="rounded-md border border-border bg-surface p-4 shadow-xs flex flex-col gap-4">
            <Input
              label="Chave da automação"
              placeholder="ex: welcome_email"
              value={form.automation_key}
              onChange={(e) => setForm({ ...form, automation_key: e.target.value })}
            />
            <Textarea
              label="Descrição do gatilho"
              placeholder="Quando esta automação é disparada?"
              value={form.trigger_description}
              onChange={(e) => setForm({ ...form, trigger_description: e.target.value })}
            />
          </div>
        </TabPanel>
      )}

      {tab === 'avancado' && (
        <TabPanel>
          <div className="rounded-md border border-border bg-surface p-4 shadow-xs flex flex-col gap-4">
            <Input
              label="Enviar após"
              placeholder="ex: 1 day, 3 hours"
              value={form.send_after}
              onChange={(e) => setForm({ ...form, send_after: e.target.value })}
            />
            <Select
              label="Status"
              value={String(form.active)}
              onChange={(e) => setForm({ ...form, active: e.target.value === 'true' })}
              options={[
                { value: 'true', label: 'Ativo' },
                { value: 'false', label: 'Inativo' },
              ]}
            />
          </div>
        </TabPanel>
      )}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={() => navigate('/automacoes/emails')}>
          Cancelar
        </Button>
        <Button onClick={save} loading={saving} disabled={!form.name || !form.automation_key || loadingRule}>
          Salvar
        </Button>
      </div>
    </div>
  )
}
