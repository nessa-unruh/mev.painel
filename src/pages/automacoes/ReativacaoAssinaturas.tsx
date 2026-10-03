import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { logActivity } from '@/lib/activityLog'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { Button } from '@/components/ui/Button'
import { Textarea } from '@/components/ui/Input'
import { Badge } from '@/components/ui/Badge'
import { useToast } from '@/components/ui/Toast'
import type { AutomationRule } from '@/types'

const CHANNEL = 'whatsapp'
const KEY = 'reativacao'
const DEFAULT_NAME = 'Reativação de assinaturas (WhatsApp)'
const DEFAULT_TRIGGER = 'Assinatura expirada'
const DEFAULT_SEND_AFTER = '24 horas'
const DEFAULT_BODY =
  'Olá {{nome}}, vimos que seu plano {{plano}} expirou. Reative sua assinatura agora mesmo: {{link_reativacao}}'
const VARIABLES = ['{{nome}}', '{{plano}}', '{{link_reativacao}}']

function SummaryCard({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="rounded-md border border-border bg-surface p-4 shadow-xs flex flex-col gap-1">
      <span className="text-caption text-text-secondary">{label}</span>
      <div className="text-body font-medium text-text-primary">{children}</div>
    </div>
  )
}

function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean
  onChange: (value: boolean) => void
  label?: string
}) {
  return (
    <label className="inline-flex items-center gap-2 cursor-pointer">
      <input
        type="checkbox"
        className="sr-only peer"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        role="switch"
      />
      <span className="relative inline-flex h-6 w-11 items-center rounded-full bg-border transition-colors peer-checked:bg-primary peer-focus-visible:ring-2 peer-focus-visible:ring-primary/50">
        <span
          className={[
            'inline-block h-4 w-4 rounded-full bg-white transition-transform',
            checked ? 'translate-x-6' : 'translate-x-1',
          ].join(' ')}
        />
      </span>
      {label && <span className="text-small text-text-secondary">{label}</span>}
    </label>
  )
}

export default function ReativacaoAssinaturas() {
  const qc = useQueryClient()
  const { toast } = useToast()
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const [body, setBody] = useState(DEFAULT_BODY)
  const [active, setActive] = useState(true)
  const [saving, setSaving] = useState(false)

  const { data: rule, isLoading: loadingRule } = useQuery({
    queryKey: ['automation_rule', CHANNEL, KEY],
    queryFn: async () => {
      const base = supabase
        .from('automation_rules')
        .select('*')
        .eq('channel', CHANNEL)
        .eq('automation_key', KEY)

      const { data, error } = await base.single()
      if (data) return data as AutomationRule

      if (error) {
        const { data: fallback, error: fallbackError } = await base.maybeSingle()
        if (fallbackError) throw fallbackError
        return fallback as AutomationRule | null
      }

      return null
    },
  })

  useEffect(() => {
    if (rule) {
      setActive(rule.active)
      setBody(rule.body_template ?? DEFAULT_BODY)
    }
  }, [rule])

  const trigger = rule?.trigger_description ?? DEFAULT_TRIGGER
  const sendAfter = rule?.send_after ?? DEFAULT_SEND_AFTER

  function insertVariable(variable: string) {
    const el = textareaRef.current
    if (!el) return

    const start = el.selectionStart ?? body.length
    const end = el.selectionEnd ?? start
    const before = body.slice(0, start)
    const after = body.slice(end)
    const needsSpace = before.length > 0 && !before.endsWith(' ') && !before.endsWith('\n')
    const text = before + (needsSpace ? ' ' : '') + variable + ' ' + after

    setBody(text)

    const pos = start + (needsSpace ? 1 : 0) + variable.length + 1
    setTimeout(() => {
      el.focus()
      el.setSelectionRange(pos, pos)
    }, 0)
  }

  async function save() {
    setSaving(true)

    const payload = {
      name: rule?.name ?? DEFAULT_NAME,
      channel: CHANNEL,
      automation_key: KEY,
      trigger_description: trigger,
      subject: null as string | null,
      body_template: body || null,
      send_after: sendAfter,
      active,
      updated_at: new Date().toISOString(),
    }

    const result = rule?.id
      ? await supabase.from('automation_rules').update(payload).eq('id', rule.id).select('id').single()
      : await supabase.from('automation_rules').insert(payload).select('id').single()

    setSaving(false)

    if (result.error) {
      toast('error', `Erro: ${result.error.message}`)
      return
    }

    await logActivity(
      'automation_rules',
      result.data?.id ?? rule?.id ?? null,
      rule?.id ? 'update' : 'create',
      { name: payload.name },
    )

    toast('success', rule?.id ? 'Configuração atualizada' : 'Configuração criada')
    qc.invalidateQueries({ queryKey: ['automation_rule', CHANNEL, KEY] })
    qc.invalidateQueries({ queryKey: ['automation_rules'] })
  }

  return (
    <div className="flex flex-col gap-3 max-w-3xl">
      <Breadcrumb
        items={[
          { label: 'Automações', to: '/automacoes' },
          { label: 'Reativação de assinaturas' },
        ]}
      />
      <h1 className="text-h2 font-display">Reativação de assinaturas</h1>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <SummaryCard label="Gatilho">{trigger}</SummaryCard>
        <SummaryCard label="Enviar após">{sendAfter}</SummaryCard>
        <SummaryCard label="Canal">
          <Badge tone="green">WhatsApp</Badge>
        </SummaryCard>
        <SummaryCard label="Status">
          <div className="flex items-center gap-2">
            <Toggle checked={active} onChange={setActive} />
            <Badge tone={active ? 'green' : 'gray'}>{active ? 'Ativo' : 'Inativo'}</Badge>
          </div>
        </SummaryCard>
      </div>

      <div className="rounded-md border border-border bg-surface p-4 shadow-xs flex flex-col gap-4">
        <div>
          <span className="text-small font-medium text-text-primary">Variáveis disponíveis</span>
          <div className="flex flex-wrap gap-2 mt-2">
            {VARIABLES.map((v) => (
              <Button
                key={v}
                type="button"
                variant="secondary"
                className="text-xs py-1 px-2"
                onClick={() => insertVariable(v)}
              >
                {v}
              </Button>
            ))}
          </div>
        </div>

        <Textarea
          ref={textareaRef}
          label="Mensagem"
          rows={8}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          hint={`${body.length} caracteres`}
        />

        <div className="flex flex-wrap items-center justify-end gap-2">
          <span title="Integração de teste ainda não configurada">
            <Button type="button" variant="secondary" disabled>
              Testar mensagem
            </Button>
          </span>
          <Button onClick={save} loading={saving} disabled={loadingRule}>
            Salvar configuração
          </Button>
        </div>
      </div>
    </div>
  )
}
