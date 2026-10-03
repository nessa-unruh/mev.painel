import { useMemo, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { logActivity } from '@/lib/activityLog'
import { useAuth } from '@/hooks/useAuth'
import { DataTable, Column } from '@/components/ui/DataTable'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Select'
import { Badge } from '@/components/ui/Badge'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { Input } from '@/components/ui/Input'
import { Checkbox } from '@/components/ui/Checkbox'
import { useToast } from '@/components/ui/Toast'
import type { Profile } from '@/types'

const FUNCTION_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/create-user`

type Row = Profile

export default function Permissoes() {
  const qc = useQueryClient()
  const { toast } = useToast()
  const { isAdmin } = useAuth()
  const [open, setOpen] = useState(false)

  const [form, setForm] = useState({
    full_name: '',
    email: '',
    role: 'admin' as 'admin' | 'superadmin',
    generate_password: true,
    password: '',
    confirm_password: '',
  })

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ['permissoes-admins'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .in('role', ['admin', 'superadmin'])
        .order('full_name', { ascending: true })
      if (error) throw error
      return (data ?? []) as Row[]
    },
  })

  const update = useMutation({
    mutationFn: async ({ id, values }: { id: string; values: Partial<Profile> }) => {
      const { data, error } = await supabase.from('profiles').update(values).eq('id', id).select()
      if (error) throw error
      if (!data || data.length === 0) throw new Error('Sem permissão para alterar.')
      return data[0] as Profile
    },
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ['permissoes-admins'] })
      toast('success', 'Alteração salva')
      logActivity('profiles', vars.id, 'update', vars.values)
    },
    onError: (e: Error) => toast('error', `Erro: ${e.message}`),
  })

  const create = useMutation({
    mutationFn: async () => {
      const { data: sessionData, error: refreshError } = await supabase.auth.refreshSession()
      if (refreshError || !sessionData?.session) throw new Error('Sessão do admin inválida. Faça login novamente.')

      const res = await fetch(FUNCTION_URL, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${sessionData.session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          full_name: form.full_name,
          email: form.email,
          role: form.role,
          status: 'active',
          password: form.generate_password ? undefined : form.password,
          generate_password: form.generate_password,
        }),
      })

      const resData = await res.json().catch(() => ({ error: 'Resposta inválida do servidor' }))
      if (!res.ok) throw new Error(resData.error + (resData.detail ? ` — ${resData.detail}` : '') || `Erro ${res.status}`)
      if (!resData?.id) throw new Error('Resposta inesperada do servidor')

      const { error: updateError } = await supabase
        .from('profiles')
        .update({ role: form.role, status: 'active' })
        .eq('id', resData.id)
      if (updateError) throw updateError

      await logActivity('profiles', resData.id, 'create', { email: form.email, role: form.role })
      return resData.id
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['permissoes-admins'] })
      toast('success', 'Usuário criado')
      setOpen(false)
      setForm({
        full_name: '',
        email: '',
        role: 'admin',
        generate_password: true,
        password: '',
        confirm_password: '',
      })
    },
    onError: (e: Error) => toast('error', `Erro: ${e.message}`),
  })

  function validate(): string | null {
    if (!form.full_name || !form.email) return 'Preencha nome e e-mail'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) return 'E-mail inválido'
    if (!form.generate_password) {
      if (form.password.length < 8) return 'A senha deve ter no mínimo 8 caracteres'
      if (form.password !== form.confirm_password) return 'As senhas não coincidem'
    }
    return null
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    const err = validate()
    if (err) { toast('error', err); return }
    create.mutate()
  }

  const columns = useMemo<Column<Row>[]>(() => [
    {
      key: 'full_name',
      header: 'Nome',
      sortable: true,
      sortValue: (r) => r.full_name ?? '',
      render: (r) => <span className="font-medium text-text-primary">{r.full_name ?? '—'}</span>,
    },
    {
      key: 'email',
      header: 'E-mail',
      sortable: true,
      sortValue: (r) => r.email ?? '',
      render: (r) => r.email ?? '—',
    },
    {
      key: 'role',
      header: 'Perfil',
      render: (r) => (
        <Select
          value={r.role ?? 'admin'}
          onChange={(e) => update.mutate({ id: r.id, values: { role: e.target.value } })}
          disabled={!isAdmin}
          options={[
            { value: 'admin', label: 'Admin' },
            { value: 'superadmin', label: 'Superadmin' },
          ]}
          className="w-40"
        />
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <div className="flex items-center gap-2">
          <Badge status={r.status === 'active' ? 'active' : 'blocked'}>
            {r.status === 'active' ? 'Ativo' : 'Bloqueado'}
          </Badge>
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Ações',
      render: (r) => (
        <Button
          variant={r.status === 'active' ? 'secondary' : 'primary'}
          disabled={!isAdmin}
          onClick={() => update.mutate({ id: r.id, values: { status: r.status === 'active' ? 'blocked' : 'active' } })}
        >
          {r.status === 'active' ? 'Desativar' : 'Ativar'}
        </Button>
      ),
    },
  ], [isAdmin, update])

  const ok = !validate()

  return (
    <div className="flex flex-col gap-3">
      <Breadcrumb items={[{ label: 'Configurações', to: '/configuracoes' }, { label: 'Permissões' }]} />
      <div className="flex items-center justify-between">
        <h1 className="text-h2 font-display">Permissões</h1>
        <Button iconLeft={<Plus size={16} />} onClick={() => setOpen(true)}>+ Novo usuário</Button>
      </div>
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        loading={isLoading}
        emptyMessage="Nenhum administrador encontrado"
      />

      <Modal open={open} onClose={() => setOpen(false)} title="Novo usuário administrador" width="max-w-lg">
        <form onSubmit={onSubmit} className="flex flex-col gap-3">
          <Input
            label="Nome completo"
            value={form.full_name}
            onChange={(e) => setForm({ ...form, full_name: e.target.value })}
          />
          <Input
            label="E-mail"
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
          <Select
            label="Perfil"
            value={form.role}
            onChange={(e) => setForm({ ...form, role: e.target.value as 'admin' | 'superadmin' })}
            options={[
              { value: 'admin', label: 'Admin' },
              { value: 'superadmin', label: 'Superadmin' },
            ]}
          />
          <Checkbox
            label="Gerar senha temporária e enviar por e-mail"
            checked={form.generate_password}
            onChange={(e) => setForm({ ...form, generate_password: e.target.checked, password: '', confirm_password: '' })}
          />
          {!form.generate_password && (
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Senha"
                type="password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
              <Input
                label="Confirmar senha"
                type="password"
                value={form.confirm_password}
                onChange={(e) => setForm({ ...form, confirm_password: e.target.value })}
              />
            </div>
          )}
          <div className="flex justify-end gap-2 mt-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button type="submit" loading={create.isPending} disabled={!ok}>Salvar</Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
