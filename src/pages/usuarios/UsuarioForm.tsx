import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { logActivity } from '@/lib/activityLog'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Button } from '@/components/ui/Button'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { Checkbox } from '@/components/ui/Checkbox'
import { useToast } from '@/components/ui/Toast'

const FUNCTION_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/create-user`

export default function UsuarioForm() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { toast } = useToast()
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    birth_date: '',
    gender: '',
    status: 'active',
    role: 'user',
    generate_password: true,
    password: '',
    confirm_password: '',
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
          phone: form.phone || null,
          birth_date: form.birth_date || null,
          gender: form.gender || null,
          status: form.status,
          role: form.role,
          password: form.generate_password ? undefined : form.password,
          generate_password: form.generate_password,
        }),
      })
      const resData = await res.json().catch(() => ({ error: 'Resposta inválida do servidor' }))
      if (!res.ok) throw new Error(resData.error + (resData.detail ? ` — ${resData.detail}` : '') || `Erro ${res.status}`)
      if (!resData?.id) throw new Error('Resposta inesperada do servidor')
      const { error: updateError } = await supabase.from('profiles').update({ role: form.role }).eq('id', resData.id)
      if (updateError) throw updateError
      await logActivity('profiles', resData.id, 'create', { email: form.email, role: form.role })
      return resData.id
    },
    onSuccess: (id) => {
      qc.invalidateQueries({ queryKey: ['usuarios'] })
      toast('success', 'Usuário criado')
      navigate(`/usuarios/${id}`)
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

  const ok = !validate()

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3 max-w-2xl">
      <Breadcrumb items={[{ label: 'Usuários', to: '/usuarios' }, { label: 'Novo usuário' }]} />
      <h1 className="text-h2 font-display">Novo usuário</h1>
      <div className="rounded-md border border-border bg-surface p-4 shadow-xs flex flex-col gap-3">
        <Input label="Nome completo" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
        <Input label="E-mail" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <Input label="Telefone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Data de nascimento" type="date" min="1900-01-01" max={new Date().toISOString().slice(0, 10)} value={form.birth_date} onChange={(e) => setForm({ ...form, birth_date: e.target.value })} />
          <Select
            label="Gênero"
            value={form.gender}
            onChange={(e) => setForm({ ...form, gender: e.target.value })}
            options={[
              { value: '', label: 'Selecione' },
              { value: 'Feminino', label: 'Feminino' },
              { value: 'Masculino', label: 'Masculino' },
              { value: 'Outro', label: 'Outro' },
              { value: 'Prefiro não informar', label: 'Prefiro não informar' },
            ]}
          />
        </div>
        <Select
          label="Status"
          value={form.status}
          onChange={(e) => setForm({ ...form, status: e.target.value })}
          options={[
            { value: 'active', label: 'Ativo' },
            { value: 'blocked', label: 'Bloqueado' },
            { value: 'pending', label: 'Pendente' },
          ]}
        />
        <Select
          label="Tipo de usuário"
          value={form.role}
          onChange={(e) => setForm({ ...form, role: e.target.value })}
          options={[
            { value: 'user', label: 'Usuário do app' },
            { value: 'admin', label: 'Administrador' },
          ]}
        />

        <Checkbox
          label="Gerar senha temporária e enviar por e-mail"
          checked={form.generate_password}
          onChange={(e) => setForm({ ...form, generate_password: e.target.checked, password: '', confirm_password: '' })}
        />

        {!form.generate_password && (
          <div className="grid grid-cols-2 gap-3">
            <Input label="Senha" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            <Input label="Confirmar senha" type="password" value={form.confirm_password} onChange={(e) => setForm({ ...form, confirm_password: e.target.value })} />
          </div>
        )}
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={() => navigate('/usuarios')}>Cancelar</Button>
        <Button type="submit" loading={create.isPending} disabled={!ok}>Salvar</Button>
      </div>
    </form>
  )
}
