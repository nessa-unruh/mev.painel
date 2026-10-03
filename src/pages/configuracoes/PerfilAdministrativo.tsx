import { useEffect, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { logActivity } from '@/lib/activityLog'
import { fmtDateTime } from '@/lib/format'
import { Input } from '@/components/ui/Input'
import { FileUpload } from '@/components/ui/FileUpload'
import { Button } from '@/components/ui/Button'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { Tabs, TabPanel } from '@/components/ui/Tabs'
import { Badge } from '@/components/ui/Badge'
import { useToast } from '@/components/ui/Toast'
import type { Profile } from '@/types'

interface AdminData {
  user: { id: string; email?: string | null }
  profile: Profile
  last: { created_at: string; metadata: Record<string, unknown> | null } | null
}

export default function PerfilAdministrativo() {
  const [tab, setTab] = useState('perfil')
  const qc = useQueryClient()
  const { toast } = useToast()

  const { data, isLoading } = useQuery<AdminData>({
    queryKey: ['admin-profile'],
    queryFn: async () => {
      const { data: auth, error: authErr } = await supabase.auth.getUser()
      if (authErr || !auth.user) throw authErr ?? new Error('Não autenticado')

      const user = auth.user
      const [{ data: profile }, { data: logs }] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', user.id).single(),
        supabase
          .from('activity_log')
          .select('created_at, metadata')
          .eq('actor_id', user.id)
          .order('created_at', { ascending: false })
          .limit(1),
      ])

      if (!profile) throw new Error('Perfil não encontrado')

      return {
        user,
        profile: profile as Profile,
        last: logs?.[0] ?? null,
      }
    },
  })

  const [form, setForm] = useState<Partial<Profile>>({})

  useEffect(() => {
    if (data?.profile) setForm(data.profile)
  }, [data?.profile])

  const saveProfile = useMutation({
    mutationFn: async () => {
      if (!data) throw new Error('Dados não carregados')
      const { id } = data.profile
      const updates = {
        full_name: form.full_name,
        email: form.email,
        phone: form.phone,
        avatar_url: form.avatar_url,
      }
      const { error } = await supabase.from('profiles').update(updates).eq('id', id)
      if (error) throw error
      await logActivity('profiles', id, 'update', { updated_fields: Object.keys(updates) })
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-profile'] })
      toast('success', 'Perfil atualizado')
    },
    onError: (e: Error) => toast('error', `Erro: ${e.message}`),
  })

  const [current, setCurrent] = useState('')
  const [newPass, setNewPass] = useState('')
  const [confirmPass, setConfirmPass] = useState('')
  const [changing, setChanging] = useState(false)

  async function changePassword() {
    if (!current || !newPass || !confirmPass) {
      toast('warning', 'Preencha todos os campos')
      return
    }
    if (newPass !== confirmPass) {
      toast('error', 'A nova senha e a confirmação não conferem')
      return
    }
    setChanging(true)
    const { error } = await supabase.auth.updateUser({ password: newPass })
    setChanging(false)
    if (error) {
      toast('error', `Erro: ${error.message}`)
    } else {
      toast('success', 'Senha alterada')
      setCurrent('')
      setNewPass('')
      setConfirmPass('')
    }
  }

  if (isLoading || !data) return <p className="text-text-secondary">Carregando…</p>

  const { profile, last, user } = data
  const lastAccess = fmtDateTime(last?.created_at)

  return (
    <div className="flex flex-col gap-3 max-w-2xl">
      <Breadcrumb
        items={[
          { label: 'Configurações', to: '/configuracoes' },
          { label: 'Perfil administrativo' },
        ]}
      />
      <h1 className="text-h2 font-display">Perfil administrativo</h1>

      <Tabs
        tabs={[
          { key: 'perfil', label: 'Perfil' },
          { key: 'senha', label: 'Senha' },
          { key: 'sessoes', label: 'Sessões' },
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === 'perfil' && (
        <TabPanel>
          <div className="rounded-md border border-border bg-surface p-4 shadow-xs flex flex-col gap-3">
            <h2 className="text-h4 font-display">Dados pessoais</h2>
            <FileUpload
              bucket="platform-assets"
              label="Avatar"
              value={form.avatar_url ?? ''}
              onUploaded={(url) => setForm({ ...form, avatar_url: url })}
            />
            <div className="flex items-center gap-2">
              <span className="text-small font-medium text-text-primary">Papel</span>
              <Badge tone="sage">{profile.role}</Badge>
            </div>
            <Input
              label="Nome completo"
              value={form.full_name ?? ''}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
            />
            <Input
              label="E-mail"
              type="email"
              value={form.email ?? ''}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
            <Input
              label="Telefone"
              value={form.phone ?? ''}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </div>

          <div className="rounded-md border border-border bg-surface p-4 shadow-xs flex flex-col gap-3">
            <h2 className="text-h4 font-display">Informações de acesso</h2>
            <Input label="E-mail / usuário" value={user.email ?? ''} disabled />
            <Input label="Último acesso" value={lastAccess} disabled />
            <div className="flex items-center gap-2">
              <span className="text-small font-medium text-text-primary">Status</span>
              <Badge status={profile.status === 'active' ? 'active' : 'inactive'} />
            </div>
          </div>

          <Button onClick={() => saveProfile.mutate()} loading={saveProfile.isPending}>
            Salvar alterações
          </Button>
        </TabPanel>
      )}

      {tab === 'senha' && (
        <TabPanel>
          <div className="rounded-md border border-border bg-surface p-4 shadow-xs flex flex-col gap-3">
            <h2 className="text-h4 font-display">Alterar senha</h2>
            <Input
              label="Senha atual"
              type="password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
            />
            <Input
              label="Nova senha"
              type="password"
              value={newPass}
              onChange={(e) => setNewPass(e.target.value)}
            />
            <Input
              label="Confirmação da nova senha"
              type="password"
              value={confirmPass}
              onChange={(e) => setConfirmPass(e.target.value)}
            />
            <Button onClick={changePassword} loading={changing}>
              Alterar senha
            </Button>
          </div>
        </TabPanel>
      )}

      {tab === 'sessoes' && (
        <TabPanel>
          <div className="rounded-md border border-border bg-surface p-4 shadow-xs text-body text-text-secondary">
            Em breve
          </div>
        </TabPanel>
      )}
    </div>
  )
}
