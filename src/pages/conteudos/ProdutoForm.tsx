import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { logActivity } from '@/lib/activityLog'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Checkbox } from '@/components/ui/Checkbox'
import { RadioGroup } from '@/components/ui/Checkbox'
import { Button } from '@/components/ui/Button'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { FileUpload } from '@/components/ui/FileUpload'
import { useToast } from '@/components/ui/Toast'
import type { Product } from '@/types'

const POSITIONS = [
  { value: 'hero', label: 'Banner hero' },
  { value: 'inferior', label: 'Banner inferior' },
]

const EMPTY = { name: '', external_url: '', position: 'inferior', starts_at: '', ends_at: '', active: true }

export default function ProdutoForm() {
  const { id } = useParams()
  const isNew = !id || id === 'novo'
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { toast } = useToast()
  const [form, setForm] = useState({ ...EMPTY })
  const [bannerUrl, setBannerUrl] = useState<string | null>(null)
  const [productImageUrl, setProductImageUrl] = useState<string | null>(null)
  const [alwaysActive, setAlwaysActive] = useState(false)
  const [saving, setSaving] = useState(false)

  const { data: product } = useQuery({
    queryKey: ['product', id],
    enabled: !isNew,
    queryFn: async () => {
      const { data } = await supabase.from('products').select('*').eq('id', id!).single()
      return data as Product | null
    },
  })

  useEffect(() => {
    if (product) {
      const pos = product.position === 'hero' ? 'hero' : 'inferior'
      const isAlways = product.active && !product.starts_at && !product.ends_at
      setForm({
        name: product.name,
        external_url: product.external_url ?? '',
        position: pos,
        starts_at: isAlways ? '' : (product.starts_at?.slice(0, 16) ?? ''),
        ends_at: isAlways ? '' : (product.ends_at?.slice(0, 16) ?? ''),
        active: isAlways || product.active,
      })
      setAlwaysActive(isAlways)
      setBannerUrl(product.banner_url)
      setProductImageUrl(product.product_image_url)
    }
  }, [product])

  const coverHint = form.position === 'hero'
    ? 'Tamanho recomendado: 1080 × 1080 px (1:1)'
    : 'Tamanho recomendado: 1080 × 720 px (3:2)'

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.name) { toast('error', 'Título obrigatório'); return }
    setSaving(true)
    const { data: { user } } = await supabase.auth.getUser()
    const payload = {
      ...form,
      active: alwaysActive || form.active,
      banner_url: bannerUrl,
      product_image_url: productImageUrl,
      starts_at: alwaysActive ? null : (form.starts_at || null),
      ends_at: alwaysActive ? null : (form.ends_at || null),
      updated_at: new Date().toISOString(),
    }
    const result = isNew
      ? await supabase.from('products').insert({ ...payload, created_by: user?.id }).select('id').single()
      : await supabase.from('products').update(payload).eq('id', id!).select('id').single()
    setSaving(false)
    if (result.error) { toast('error', `Erro ao salvar: ${result.error.message}`); return }
    await logActivity('products', result.data?.id ?? id ?? null, isNew ? 'create' : 'update', { name: form.name })
    toast('success', 'Produto salvo')
    qc.invalidateQueries({ queryKey: ['products'] })
    navigate('/conteudos/produtos')
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3 max-w-2xl">
      <Breadcrumb items={[{ label: 'Conteúdos' }, { label: 'Produtos', to: '/conteudos/produtos' }, { label: isNew ? 'Novo produto' : 'Editar produto' }]} />
      <h1 className="text-h2 font-display">{isNew ? 'Novo produto' : 'Editar produto'}</h1>
      <div className="rounded-md border border-border bg-surface p-4 shadow-xs flex flex-col gap-3">
        <Select
          label="Tipo de banner"
          value={form.position}
          onChange={(e) => setForm({ ...form, position: e.target.value })}
          options={POSITIONS}
        />

        <div className="flex flex-col gap-1">
          <FileUpload bucket="banners-images" label="Capa do banner" value={bannerUrl} onUploaded={setBannerUrl} />
          <span className="text-caption text-text-secondary">{coverHint}</span>
        </div>

        <div className="flex flex-col gap-1">
          <FileUpload bucket="banners-images" label="Imagem do banner completo" value={productImageUrl} onUploaded={setProductImageUrl} />
          <span className="text-caption text-text-secondary">Tamanho recomendado: 1080 × 2400 px — proporção 9:20</span>
        </div>

        <Input label="Título" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <Input label="Link externo" placeholder="https://…" value={form.external_url} onChange={(e) => setForm({ ...form, external_url: e.target.value })} />

        <Checkbox
          label="Produto sempre ativo"
          checked={alwaysActive}
          onChange={(e) => {
            const checked = e.target.checked
            setAlwaysActive(checked)
            if (checked) {
              setForm((prev) => ({ ...prev, active: true, starts_at: '', ends_at: '' }))
            }
          }}
        />

        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Data início"
            type="datetime-local"
            value={form.starts_at}
            onChange={(e) => setForm({ ...form, starts_at: e.target.value })}
            disabled={alwaysActive}
          />
          <Input
            label="Data fim"
            type="datetime-local"
            value={form.ends_at}
            onChange={(e) => setForm({ ...form, ends_at: e.target.value })}
            disabled={alwaysActive}
          />
        </div>
        <div>
          <span className="text-small font-medium text-text-primary">Status</span>
          <RadioGroup
            name="active"
            options={[
              { value: 'true', label: 'Ativo' },
              { value: 'false', label: 'Inativo' },
            ]}
            value={String(form.active)}
            onChange={(v) => setForm({ ...form, active: v === 'true' })}
          />
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={() => navigate('/conteudos/produtos')}>Cancelar</Button>
        <Button type="submit" loading={saving}>{isNew ? 'Salvar' : 'Salvar alterações'}</Button>
      </div>
    </form>
  )
}
