import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { fmtDateTime } from '@/lib/format'
import { logActivity } from '@/lib/activityLog'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { Button } from '@/components/ui/Button'
import { Textarea } from '@/components/ui/Input'
import { useToast } from '@/components/ui/Toast'
import type { AiSetting } from '@/types'

const SETTING_KEYS = ['method_rules', 'disclaimer_text'] as const
type SettingKey = typeof SETTING_KEYS[number]

const FIELDS: { key: SettingKey; title: string; description: string; rows: number }[] = [
  {
    key: 'method_rules',
    title: 'Regras do método',
    description: 'Regras que orientam a IA na geração da análise e do protocolo no app.',
    rows: 16,
  },
  {
    key: 'disclaimer_text',
    title: 'Texto de responsabilidade',
    description: 'Texto impresso no PDF final do protocolo.',
    rows: 10,
  },
]

export default function RegrasMetodo() {
  const qc = useQueryClient()
  const { toast } = useToast()
  const [saving, setSaving] = useState(false)
  const [values, setValues] = useState<Record<SettingKey, string>>({
    method_rules: '',
    disclaimer_text: '',
  })

  const { data: settings = [], isLoading, error } = useQuery({
    queryKey: ['ai_settings'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('ai_settings')
        .select('key, value, updated_at')
        .in('key', [...SETTING_KEYS])
      if (error) throw error
      return (data ?? []) as AiSetting[]
    },
  })

  useEffect(() => {
    const next: Record<SettingKey, string> = { method_rules: '', disclaimer_text: '' }
    SETTING_KEYS.forEach((key) => {
      next[key] = settings.find((setting) => setting.key === key)?.value ?? ''
    })
    setValues(next)
  }, [settings])

  async function save() {
    setSaving(true)
    const now = new Date().toISOString()

    try {
      for (const key of SETTING_KEYS) {
        const { data, error } = await supabase
          .from('ai_settings')
          .update({ value: values[key], updated_at: now })
          .eq('key', key)
          .select('key')

        if (error) throw error
        if (!data || data.length === 0) throw new Error(`Configuração "${key}" não encontrada ou sem permissão de escrita`)
      }

      await logActivity('ai_settings', null, 'update', { keys: [...SETTING_KEYS] })
      toast('success', 'Regras do método salvas')
      qc.invalidateQueries({ queryKey: ['ai_settings'] })
    } catch (e) {
      toast('error', `Erro ao salvar: ${e instanceof Error ? e.message : 'Erro desconhecido'}`)
    } finally {
      setSaving(false)
    }
  }

  function settingFor(key: SettingKey) {
    return settings.find((setting) => setting.key === key)
  }

  return (
    <div className="flex max-w-4xl flex-col gap-3">
      <Breadcrumb items={[{ label: 'Configurações', to: '/configuracoes' }, { label: 'Regras do método' }]} />
      <div>
        <h1 className="text-h2 font-display">Regras do método</h1>
        <p className="mt-1 text-small text-text-secondary">
          Edite as instruções e o texto de responsabilidade usados pela IA no app.
        </p>
      </div>

      {isLoading ? (
        <div className="flex min-h-[200px] items-center justify-center text-text-secondary">Carregando…</div>
      ) : error ? (
        <div className="rounded-md border border-red-200 bg-red-50 p-4 text-body text-red-700">
          Erro ao carregar regras: {error.message}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {FIELDS.map((field) => {
            const setting = settingFor(field.key)
            return (
              <section key={field.key} className="rounded-md border border-border bg-surface p-4 shadow-xs">
                <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <h2 className="text-h4 font-display">{field.title}</h2>
                    <p className="mt-1 text-small text-text-secondary">{field.description}</p>
                  </div>
                  <span className="text-caption text-text-secondary">
                    Última atualização: {fmtDateTime(setting?.updated_at)}
                  </span>
                </div>
                {!setting && (
                  <div className="mb-3 rounded-md border border-amber-200 bg-amber-50 p-3 text-small text-amber-800">
                    A chave <strong>{field.key}</strong> não foi encontrada em ai_settings.
                  </div>
                )}
                <Textarea
                  label={field.title}
                  value={values[field.key]}
                  onChange={(e) => setValues((current) => ({ ...current, [field.key]: e.target.value }))}
                  rows={field.rows}
                />
              </section>
            )
          })}

          <div>
            <Button onClick={() => { void save() }} loading={saving}>
              Salvar regras
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
