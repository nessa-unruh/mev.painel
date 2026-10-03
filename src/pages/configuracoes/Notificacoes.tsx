import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { logActivity } from '@/lib/activityLog'
import { useToast } from '@/components/ui/Toast'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { Tabs, TabPanel } from '@/components/ui/Tabs'
import { Checkbox } from '@/components/ui/Checkbox'
import { Select } from '@/components/ui/Select'
import { Input } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import {
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
  showBrowserNotification,
  type BrowserNotificationPermission,
} from '@/lib/pushNotifications'
import type { Profile } from '@/types'

type Prefs = Record<string, unknown>

const EMAIL_TOGGLE_KEYS = [
  { key: 'email_novos_cadastros', label: 'Novos cadastros' },
  { key: 'email_novas_assinaturas', label: 'Novas assinaturas' },
  { key: 'email_cancelamentos', label: 'Cancelamentos' },
]

const PUSH_TOGGLE_KEYS = [
  { key: 'push_novos_cadastros', label: 'Novos cadastros' },
  { key: 'push_novas_assinaturas', label: 'Novas assinaturas' },
  { key: 'push_cancelamentos', label: 'Cancelamentos' },
]

const WHATSAPP_TOGGLE_KEYS = [
  { key: 'whatsapp_novos_cadastros', label: 'Novos cadastros' },
  { key: 'whatsapp_novas_assinaturas', label: 'Novas assinaturas' },
  { key: 'whatsapp_cancelamentos', label: 'Cancelamentos' },
]

const FREQUENCY_OPTIONS = [
  { value: 'imediato', label: 'Imediato' },
  { value: 'diario', label: 'Diário' },
  { value: 'semanal', label: 'Semanal' },
]

export default function Notificacoes() {
  const qc = useQueryClient()
  const { toast } = useToast()
  const [activeTab, setActiveTab] = useState('email')
  const [saving, setSaving] = useState(false)
  const [prefs, setPrefs] = useState<Prefs>({})
  const [permission, setPermission] = useState<BrowserNotificationPermission>(() => getBrowserNotificationPermission())

  const { data: profile, isLoading } = useQuery<Profile | null>({
    queryKey: ['me'],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return null
      const { data } = await supabase.from('profiles').select('*').eq('id', user.id).single()
      return (data as Profile | null) ?? null
    },
  })

  useEffect(() => {
    if (!profile) return
    const base = (profile.notification_prefs as Prefs | null) ?? {}
    setPrefs({
      ...[...EMAIL_TOGGLE_KEYS, ...PUSH_TOGGLE_KEYS, ...WHATSAPP_TOGGLE_KEYS].reduce((acc, { key }) => ({ ...acc, [key]: base[key] === true }), {} as Prefs),
      email_frequency: base.email_frequency ?? 'imediato',
      notification_email: base.notification_email ?? profile.email ?? '',
      push_frequency: base.push_frequency ?? 'imediato',
      whatsapp_frequency: base.whatsapp_frequency ?? 'imediato',
      whatsapp_number: base.whatsapp_number ?? profile.phone ?? '',
    })
  }, [profile])

  const boolValue = (key: string) => !!prefs[key]
  const strValue = (key: string) => (prefs[key] === undefined || prefs[key] === null ? '' : String(prefs[key]))

  function toggle(key: string, checked: boolean) {
    setPrefs((prev) => ({ ...prev, [key]: checked }))
  }

  function setString(key: string, value: string) {
    setPrefs((prev) => ({ ...prev, [key]: value }))
  }

  async function enablePush() {
    const result = await requestBrowserNotificationPermission()
    setPermission(result)
    if (result === 'granted') {
      toast('success', 'Notificações push ativadas neste navegador')
    } else if (result === 'denied') {
      toast('error', 'Permissão de notificações negada no navegador')
    } else if (result === 'unsupported') {
      toast('error', 'Este navegador não suporta notificações push')
    }
  }

  function sendTestNotification() {
    const sent = showBrowserNotification('Notificação de teste', {
      body: 'As notificações push do painel estão funcionando.',
      tag: `mev-push-test-${Date.now()}`,
    })
    if (sent) {
      toast('success', 'Notificação de teste enviada')
    } else {
      toast('error', 'Permita as notificações do navegador para enviar o teste')
    }
  }

  async function save() {
    if (!profile) return
    setSaving(true)
    const { error } = await supabase
      .from('profiles')
      .update({
        notification_prefs: prefs,
        updated_at: new Date().toISOString(),
      })
      .eq('id', profile.id)
    setSaving(false)

    if (error) {
      toast('error', `Erro: ${error.message}`)
      return
    }

    await logActivity('profiles', profile.id, 'update', { notification_prefs: prefs })
    toast('success', 'Configurações de notificações salvas')
    qc.invalidateQueries({ queryKey: ['me'] })
  }

  const permissionMeta = {
    granted: { tone: 'green', label: 'Ativadas' },
    default: { tone: 'amber', label: 'Permissão pendente' },
    denied: { tone: 'red', label: 'Bloqueadas' },
    unsupported: { tone: 'gray', label: 'Não suportado' },
  } as const

  if (isLoading) {
    return (
      <div className="flex min-h-[200px] items-center justify-center text-text-secondary">
        Carregando…
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3 max-w-2xl">
      <Breadcrumb
        items={[
          { label: 'Configurações', to: '/configuracoes' },
          { label: 'Notificações' },
        ]}
      />
      <h1 className="text-h2 font-display">Notificações</h1>

      <Tabs
        tabs={[
          { key: 'email', label: 'E-mail' },
          { key: 'push', label: 'Push' },
          { key: 'whatsapp', label: 'WhatsApp' },
        ]}
        active={activeTab}
        onChange={setActiveTab}
      />

      <TabPanel>
        {activeTab === 'email' && (
          <div className="rounded-md border border-border bg-surface p-4 shadow-xs flex flex-col gap-4">
            <div>
              <h2 className="text-h4 font-display">Notificações por e-mail</h2>
              <p className="text-small text-text-secondary">Canal em preparação — somente Push está ativo no momento.</p>
            </div>

            <div className="flex flex-col gap-2 opacity-60">
              {EMAIL_TOGGLE_KEYS.map(({ key, label }) => (
                <Checkbox
                  key={key}
                  label={label}
                  checked={boolValue(key)}
                  disabled
                  onChange={(e) => toggle(key, e.target.checked)}
                />
              ))}
            </div>

            <div className="grid gap-3 sm:grid-cols-2 opacity-60">
              <Select
                label="Frequência de envio"
                options={FREQUENCY_OPTIONS}
                value={strValue('email_frequency')}
                disabled
                onChange={(e) => setString('email_frequency', e.target.value)}
              />
              <Input
                label="E-mail de notificação"
                type="email"
                value={strValue('notification_email')}
                disabled
                onChange={(e) => setString('notification_email', e.target.value)}
              />
            </div>

            <div>
              <Button onClick={save} loading={saving} disabled>
                Salvar configurações
              </Button>
            </div>
          </div>
        )}

        {activeTab === 'push' && (
          <div className="rounded-md border border-border bg-surface p-4 shadow-xs flex flex-col gap-4">
            <div>
              <h2 className="text-h4 font-display">Notificações push</h2>
              <p className="text-small text-text-secondary">Configure os alertas exibidos neste navegador para o administrador.</p>
            </div>

            <div className="flex flex-col gap-3 rounded-md border border-border bg-background p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-col gap-1">
                <span className="text-small font-medium text-text-primary">Status no navegador</span>
                <Badge tone={permissionMeta[permission].tone}>{permissionMeta[permission].label}</Badge>
                <span className="text-caption text-text-secondary">
                  As notificações são exibidas enquanto o painel estiver aberto neste navegador.
                </span>
              </div>
              {permission === 'granted' ? (
                <Button variant="secondary" onClick={sendTestNotification}>Enviar teste</Button>
              ) : (
                <Button variant="secondary" onClick={enablePush} disabled={permission === 'unsupported' || permission === 'denied'}>
                  Ativar notificações
                </Button>
              )}
            </div>

            <div className="flex flex-col gap-2">
              {PUSH_TOGGLE_KEYS.map(({ key, label }) => (
                <Checkbox key={key} label={label} checked={boolValue(key)} onChange={(e) => toggle(key, e.target.checked)} />
              ))}
            </div>
            <Select
              label="Frequência de envio"
              options={FREQUENCY_OPTIONS}
              value={strValue('push_frequency')}
              onChange={(e) => setString('push_frequency', e.target.value)}
            />
            <Button onClick={save} loading={saving}>Salvar configurações</Button>
          </div>
        )}

        {activeTab === 'whatsapp' && (
          <div className="rounded-md border border-border bg-surface p-4 shadow-xs flex flex-col gap-4">
            <div>
              <h2 className="text-h4 font-display">Notificações por WhatsApp</h2>
              <p className="text-small text-text-secondary">Canal em preparação — somente Push está ativo no momento.</p>
            </div>
            <div className="flex flex-col gap-2 opacity-60">
              {WHATSAPP_TOGGLE_KEYS.map(({ key, label }) => (
                <Checkbox key={key} label={label} checked={boolValue(key)} disabled onChange={(e) => toggle(key, e.target.checked)} />
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-2 opacity-60">
              <Select
                label="Frequência de envio"
                options={FREQUENCY_OPTIONS}
                value={strValue('whatsapp_frequency')}
                disabled
                onChange={(e) => setString('whatsapp_frequency', e.target.value)}
              />
              <Input
                label="WhatsApp de notificação"
                type="tel"
                placeholder="(00) 00000-0000"
                value={strValue('whatsapp_number')}
                disabled
                onChange={(e) => setString('whatsapp_number', e.target.value)}
              />
            </div>
            <Button onClick={save} loading={saving} disabled>Salvar configurações</Button>
          </div>
        )}
      </TabPanel>
    </div>
  )
}
