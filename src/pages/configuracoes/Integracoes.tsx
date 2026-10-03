import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Sparkles,
  CreditCard,
  Cloud,
  Zap,
  Users,
  BarChart3,
  Globe,
  Mail,
  MessageCircle,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { logActivity } from '@/lib/activityLog'
import { useToast } from '@/components/ui/Toast'
import { Input } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { Tabs, TabPanel } from '@/components/ui/Tabs'
import type { AppSetting } from '@/types'

interface OpenAIValue {
  api_key?: string
  configured?: boolean
}

const availableIntegrations = [
  { name: 'Stripe', description: 'Cobranças e assinaturas', icon: CreditCard },
  { name: 'Google Drive', description: 'Armazenamento de arquivos', icon: Cloud },
  { name: 'Zapier', description: 'Automações entre apps', icon: Zap },
  { name: 'HubSpot', description: 'CRM e marketing', icon: Users },
  { name: 'Google Analytics', description: 'Métricas e relatórios', icon: BarChart3 },
  { name: 'Meta', description: 'Anúncios e redes sociais', icon: Globe },
  { name: 'Mailchimp', description: 'E-mail marketing', icon: Mail },
  { name: 'WhatsApp Business', description: 'Mensagens via WhatsApp', icon: MessageCircle },
]

export default function Integracoes() {
  const qc = useQueryClient()
  const { toast } = useToast()
  const [activeTab, setActiveTab] = useState('apis')
  const [openaiKey, setOpenaiKey] = useState('')
  const [saving, setSaving] = useState(false)

  const { data: settings = [] } = useQuery({
    queryKey: ['app_settings'],
    queryFn: async () => {
      const { data, error } = await supabase.from('app_settings').select('*')
      if (error) throw error
      return (data ?? []) as AppSetting[]
    },
  })

  const openai = settings.find((s) => s.key === 'openai')?.value as OpenAIValue | undefined
  const isConnected = !!openai?.configured

  async function handleSaveOpenAI() {
    if (!openaiKey.trim()) return
    setSaving(true)

    const { data: { user } } = await supabase.auth.getUser()
    const { error } = await supabase.from('app_settings').upsert({
      key: 'openai',
      value: { api_key: openaiKey.trim(), configured: true },
      updated_by: user?.id,
      updated_at: new Date().toISOString(),
    })

    setSaving(false)

    if (error) {
      toast('error', `Erro ao salvar chave OpenAI: ${error.message}`)
      return
    }

    await logActivity('app_settings', null, 'update', { keys: ['openai'] })
    toast('success', 'Chave OpenAI salva com sucesso')
    setOpenaiKey('')
    qc.invalidateQueries({ queryKey: ['app_settings'] })
  }

  const integrationsContent = (
    <div className="flex flex-col gap-4">
      <div className="rounded-md border border-border bg-surface p-4 shadow-xs flex flex-col gap-3">
        <h2 className="text-h4 font-display">Serviços conectados</h2>
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-border bg-background text-text-primary">
            <Sparkles size={20} />
          </div>
          <div className="flex flex-1 flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="font-medium text-text-primary">OpenAI</span>
              {isConnected ? <Badge tone="green">Conectado</Badge> : <Badge tone="gray">Desconectado</Badge>}
            </div>
            <p className="text-small text-text-secondary">
              Chave criada e gerida pelo cliente. Armazenada de forma segura — nunca exibida após salvar.
            </p>
            <Input
              label="Chave da API OpenAI"
              type="password"
              placeholder={isConnected ? '••••••••••••' : 'sk-…'}
              value={openaiKey}
              onChange={(e) => setOpenaiKey(e.target.value)}
            />
            <div>
              <Button onClick={handleSaveOpenAI} loading={saving} disabled={!openaiKey.trim()}>
                Salvar chave
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-md border border-border bg-surface p-4 shadow-xs flex flex-col gap-3">
        <h2 className="text-h4 font-display">Integrações disponíveis</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {availableIntegrations.map((item) => {
            const Icon = item.icon
            return (
              <div
                key={item.name}
                className="flex flex-col gap-2 rounded-md border border-border bg-background p-3"
              >
                <div className="flex items-center gap-2">
                  <div className="text-text-primary">
                    <Icon size={20} />
                  </div>
                  <span className="font-medium text-text-primary">{item.name}</span>
                </div>
                <p className="text-small text-text-secondary">{item.description}</p>
                <div className="mt-auto flex items-center justify-between pt-1">
                  <Badge tone="gray">Desconectado</Badge>
                  <Button
                    variant="secondary"
                    className="px-3 py-1.5 text-small"
                    onClick={() => toast('warning', 'Integração ainda não disponível')}
                  >
                    Configurar
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )

  return (
    <div className="flex flex-col gap-3 max-w-4xl">
      <Breadcrumb
        items={[
          { label: 'Configurações', to: '/configuracoes' },
          { label: 'Integrações' },
        ]}
      />
      <h1 className="text-h2 font-display">Integrações</h1>

      <Tabs
        tabs={[
          { key: 'apis', label: 'APIs' },
          { key: 'webhooks', label: 'Webhooks' },
          { key: 'servicos', label: 'Serviços' },
        ]}
        active={activeTab}
        onChange={setActiveTab}
      />

      <TabPanel>
        {activeTab === 'webhooks' ? (
          <div className="rounded-md border border-border bg-surface p-8 text-center text-text-secondary">
            Em breve
          </div>
        ) : (
          integrationsContent
        )}
      </TabPanel>
    </div>
  )
}
