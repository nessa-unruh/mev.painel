import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { logActivity } from '@/lib/activityLog'
import { Input, Textarea } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Button } from '@/components/ui/Button'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { useToast } from '@/components/ui/Toast'
import type { Profile } from '@/types'

export default function UsuarioEdit() {
  const { id } = useParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { toast } = useToast()
  const [form, setForm] = useState<Partial<Profile>>({})

  const { data: profile, isLoading } = useQuery({
    queryKey: ['profile', id],
    queryFn: async () => {
      const { data } = await supabase.from('profiles').select('*').eq('id', id).single()
      return data as Profile | null
    },
  })

  useEffect(() => {
    if (profile) setForm(profile)
  }, [profile])

  const save = useMutation({
    mutationFn: async () => {
      if (!id) throw new Error('ID inválido')
      const { id: _id, created_at, updated_at, ...rest } = form as any
      const { data, error } = await supabase.from('profiles').update(rest).eq('id', id).select()
      if (error) throw error
      if (!data || data.length === 0) throw new Error('Sem permissão para alterar este usuário. Verifique RLS/políticas no Supabase.')
      await logActivity('profiles', id, 'update', { updated_fields: Object.keys(rest) })
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['profile', id] })
      qc.invalidateQueries({ queryKey: ['usuarios'] })
      toast('success', 'Usuário atualizado')
      navigate(`/usuarios/${id}`)
    },
    onError: (e: Error) => toast('error', `Erro: ${e.message}`),
  })

  if (isLoading || !profile) return <p className="text-text-secondary">Carregando…</p>

  function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    save.mutate()
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3 max-w-2xl">
      <Breadcrumb items={[{ label: 'Usuários', to: '/usuarios' }, { label: 'Editar usuário' }]} />
      <h1 className="text-h2 font-display">Editar usuário</h1>
      <div className="rounded-md border border-border bg-surface p-4 shadow-xs flex flex-col gap-3">
        <Input label="Nome completo" value={form.full_name ?? ''} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
        <Input label="E-mail" type="email" value={form.email ?? ''} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <Input label="Telefone" value={form.phone ?? ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Data de nascimento" type="date" min="1900-01-01" max={new Date().toISOString().slice(0, 10)} value={form.birth_date?.slice(0, 10) ?? ''} onChange={(e) => setForm({ ...form, birth_date: e.target.value })} />
          <Select
            label="Gênero"
            value={form.gender ?? ''}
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
          value={form.status ?? 'active'}
          onChange={(e) => setForm({ ...form, status: e.target.value })}
          options={[
            { value: 'active', label: 'Ativo' },
            { value: 'blocked', label: 'Bloqueado' },
            { value: 'pending', label: 'Pendente' },
          ]}
        />
        <Input label="CPF" value={form.cpf ?? ''} onChange={(e) => setForm({ ...form, cpf: e.target.value })} />
        <Input label="Rua" value={form.address_street ?? ''} onChange={(e) => setForm({ ...form, address_street: e.target.value })} />
        <div className="grid grid-cols-3 gap-3">
          <Input label="Cidade" value={form.address_city ?? ''} onChange={(e) => setForm({ ...form, address_city: e.target.value })} />
          <Input label="Estado" value={form.address_state ?? ''} onChange={(e) => setForm({ ...form, address_state: e.target.value })} />
          <Input label="CEP" value={form.address_zip ?? ''} onChange={(e) => setForm({ ...form, address_zip: e.target.value })} />
        </div>
        <Textarea label="Observações" value={form.notes ?? ''} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={() => navigate(`/usuarios/${id}`)}>Cancelar</Button>
        <Button type="submit" loading={save.isPending}>Salvar</Button>
      </div>
    </form>
  )
}
