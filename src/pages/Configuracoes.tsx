import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { logActivity } from '@/lib/activityLog'
import { Input, Textarea } from '@/components/ui/Input'
import { FileUpload } from '@/components/ui/FileUpload'
import { Select } from '@/components/ui/Select'
import { Button } from '@/components/ui/Button'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { Tabs, TabPanel } from '@/components/ui/Tabs'
import { useToast } from '@/components/ui/Toast'
import type { AppSetting } from '@/types'

const SETTING_KEYS = [
  'platform_name',
  'platform_description',
  'contact_email',
  'contact_whatsapp',
  'default_language',
  'logo_url',
  'favicon_url',
]

function getString(value: unknown, fallback = ''): string {
  if (value === null || value === undefined) return fallback
  return String(value)
}

export default function Configuracoes() {
  const qc = useQueryClient()
  const { toast } = useToast()
  const [tab, setTab] = useState('geral')
  const [saving, setSaving] = useState(false)

  const [platformName, setPlatformName] = useState('')
  const [platformDescription, setPlatformDescription] = useState('')
  const [contactEmail, setContactEmail] = useState('')
  const [contactWhatsapp, setContactWhatsapp] = useState('')
  const [defaultLanguage, setDefaultLanguage] = useState('pt-BR')
  const [logoUrl, setLogoUrl] = useState('')
  const [faviconUrl, setFaviconUrl] = useState('')

  const { data: settings = [] } = useQuery({
    queryKey: ['app_settings'],
    queryFn: async () => {
      const { data } = await supabase.from('app_settings').select('*')
      return (data ?? []) as AppSetting[]
    },
  })

  useEffect(() => {
    const get = (k: string) => settings.find((s) => s.key === k)?.value
    setPlatformName(getString(get('platform_name')))
    setPlatformDescription(getString(get('platform_description')))
    setContactEmail(getString(get('contact_email')))
    setContactWhatsapp(getString(get('contact_whatsapp')))
    setDefaultLanguage(getString(get('default_language'), 'pt-BR'))
    setLogoUrl(getString(get('logo_url')))
    setFaviconUrl(getString(get('favicon_url')))
  }, [settings])

  async function save() {
    setSaving(true)
    const { data: { user } } = await supabase.auth.getUser()
    const now = new Date().toISOString()

    const payload = [
      { key: 'platform_name', value: platformName, updated_at: now, updated_by: user?.id ?? null },
      { key: 'platform_description', value: platformDescription, updated_at: now, updated_by: user?.id ?? null },
      { key: 'contact_email', value: contactEmail, updated_at: now, updated_by: user?.id ?? null },
      { key: 'contact_whatsapp', value: contactWhatsapp, updated_at: now, updated_by: user?.id ?? null },
      { key: 'default_language', value: defaultLanguage, updated_at: now, updated_by: user?.id ?? null },
      { key: 'logo_url', value: logoUrl, updated_at: now, updated_by: user?.id ?? null },
      { key: 'favicon_url', value: faviconUrl, updated_at: now, updated_by: user?.id ?? null },
    ]

    const { error } = await supabase.from('app_settings').upsert(payload)
    setSaving(false)

    if (error) {
      toast('error', `Erro: ${error.message}`)
      return
    }

    await logActivity('app_settings', null, 'update', { keys: SETTING_KEYS })
    toast('success', 'Configurações salvas')
    qc.invalidateQueries({ queryKey: ['app_settings'] })
    qc.invalidateQueries({ queryKey: ['app_settings_branding'] })
  }

  return (
    <div className="flex flex-col gap-3 max-w-3xl">
      <Breadcrumb items={[{ label: 'Configurações' }]} />
      <h1 className="text-h2 font-display">Configurações gerais</h1>

      <Tabs
        tabs={[{ key: 'geral', label: 'Geral' }]}
        active={tab}
        onChange={setTab}
      />

      {tab === 'geral' ? (
        <TabPanel>
          <div className="flex flex-col gap-4">
            <div className="rounded-md border border-border bg-surface p-4 shadow-xs flex flex-col gap-4">
              <h2 className="text-h4 font-display">Informações da plataforma</h2>
              <Input
                label="Nome da plataforma"
                value={platformName}
                onChange={(e) => setPlatformName(e.target.value)}
              />
              <Textarea
                label="Descrição"
                value={platformDescription}
                onChange={(e) => setPlatformDescription(e.target.value)}
              />
              <Input
                label="E-mail de contato"
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
              />
              <Input
                label="WhatsApp de contato"
                type="tel"
                placeholder="(00) 00000-0000"
                value={contactWhatsapp}
                onChange={(e) => setContactWhatsapp(e.target.value)}
              />
              <Select
                label="Idioma padrão"
                value={defaultLanguage}
                onChange={(e) => setDefaultLanguage(e.target.value)}
                options={[
                  { value: 'pt-BR', label: 'Português (Brasil)' },
                  { value: 'en', label: 'Inglês' },
                ]}
              />
            </div>

            <div className="rounded-md border border-border bg-surface p-4 shadow-xs flex flex-col gap-4">
              <h2 className="text-h4 font-display">Logo da plataforma</h2>
              <FileUpload
                bucket="platform-assets"
                path="logomev.png"
                label="Upload do logo"
                value={logoUrl || null}
                onUploaded={setLogoUrl}
              />
            </div>

            <div className="rounded-md border border-border bg-surface p-4 shadow-xs flex flex-col gap-4">
              <div>
                <h2 className="text-h4 font-display">Ícone do navegador</h2>
                <p className="text-small text-text-secondary">Imagem exibida na aba do navegador. Recomendado: PNG quadrado, 64 × 64 px.</p>
              </div>
              <FileUpload
                bucket="platform-assets"
                path="favicon.png"
                label="Upload do ícone"
                value={faviconUrl || null}
                onUploaded={setFaviconUrl}
              />
            </div>

            <div>
              <Button onClick={save} loading={saving}>
                Salvar alterações
              </Button>
            </div>
          </div>
        </TabPanel>
      ) : (
        <TabPanel>
          <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
            <p className="text-body text-text-secondary">Em breve</p>
          </div>
        </TabPanel>
      )}
    </div>
  )
}
