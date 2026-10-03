import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { X, ArrowUp, ArrowDown } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { logActivity } from '@/lib/activityLog'
import { Input, Textarea } from '@/components/ui/Input'
import { Checkbox } from '@/components/ui/Checkbox'
import { RadioGroup } from '@/components/ui/Checkbox'
import { Button } from '@/components/ui/Button'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { FileUpload } from '@/components/ui/FileUpload'
import { useToast } from '@/components/ui/Toast'
import type { Asset } from '@/types'

const schema = z.object({
  name: z.string().min(2, 'Título obrigatório'),
  category: z.string().optional(),
  description: z.string().optional(),
  sort_order: z.coerce.number().int().optional(),
  status: z.enum(['draft', 'published', 'inactive']),
  featured: z.boolean().default(false),
})
type FormData = z.infer<typeof schema>

type Slide = { image_url: string; sort_order: number }

export default function CardForm() {
  const { id } = useParams()
  const isNew = !id || id === 'novo'
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { toast } = useToast()
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [slides, setSlides] = useState<Slide[]>([])
  const [saving, setSaving] = useState(false)

  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { status: 'draft', featured: false },
  })

  const status = watch('status')
  const featured = watch('featured')

  const { data: card } = useQuery({
    queryKey: ['card', id],
    enabled: !isNew,
    queryFn: async () => {
      const { data } = await supabase.from('assets').select('*').eq('id', id!).single()
      return data as Asset | null
    },
  })

  useEffect(() => {
    if (card) {
      reset({
        name: card.name,
        category: card.category ?? '',
        description: card.description ?? '',
        sort_order: card.sort_order ?? 0,
        status: (card.status as 'draft' | 'published' | 'inactive') ?? 'draft',
        featured: card.featured,
      })
      setImageUrl(card.image_url)
      const loaded = Array.isArray(card.slides) ? (card.slides as Slide[]) : []
      setSlides(loaded.map((s, i) => ({ ...s, sort_order: s.sort_order ?? i })))
    }
  }, [card, reset])

  async function onSubmit(data: FormData) {
    setSaving(true)
    const sorted = slides.map((s, i) => ({ ...s, sort_order: i }))
    const payload = {
      ...data,
      image_url: imageUrl,
      slides: sorted,
      updated_at: new Date().toISOString(),
    }
    const result = isNew
      ? await supabase.from('assets').insert(payload).select('id').single()
      : await supabase.from('assets').update(payload).eq('id', id!).select('id').single()
    setSaving(false)
    if (result.error) { toast('error', `Erro ao salvar: ${result.error.message}`); return }
    await logActivity('assets', result.data?.id ?? id ?? null, isNew ? 'create' : 'update', { name: data.name })
    toast('success', 'Card salvo')
    qc.invalidateQueries({ queryKey: ['cards'] })
    navigate('/conteudos/cards')
  }

  function addSlide(url: string) {
    setSlides((prev) => [...prev, { image_url: url, sort_order: prev.length }])
  }

  function removeSlide(index: number) {
    setSlides((prev) => prev.filter((_, i) => i !== index).map((s, i) => ({ ...s, sort_order: i })))
  }

  function moveSlide(index: number, dir: -1 | 1) {
    setSlides((prev) => {
      const next = [...prev]
      const target = index + dir
      if (target < 0 || target >= next.length) return prev
      const temp = next[index]
      next[index] = next[target]
      next[target] = temp
      return next.map((s, i) => ({ ...s, sort_order: i }))
    })
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-3 max-w-2xl">
      <Breadcrumb items={[{ label: 'Conteúdos' }, { label: 'Cards', to: '/conteudos/cards' }, { label: isNew ? 'Novo card' : 'Editar card' }]} />
      <h1 className="text-h2 font-display">{isNew ? 'Novo card' : 'Editar card'}</h1>
      <div className="rounded-md border border-border bg-surface p-4 shadow-xs flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <FileUpload bucket="assets-images" label="Imagem de capa" value={imageUrl} onUploaded={setImageUrl} />
          <span className="text-caption text-text-secondary">Tamanho recomendado: 600 × 800 px — proporção 3:4</span>
        </div>

        <div className="rounded-md border border-border bg-background p-3 flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <span className="text-small font-medium text-text-primary">Imagens do card</span>
            <span className="text-caption text-text-secondary">Suba uma ou mais imagens para o carrossel do card.</span>
          </div>
          {slides.length > 0 && (
            <div className="flex flex-col gap-2">
              {slides.map((slide, index) => (
                <div key={`${slide.image_url}-${index}`} className="flex items-center gap-2 rounded-md border border-border bg-surface p-2">
                  <img src={slide.image_url} alt="" className="h-14 w-14 rounded-md object-cover" />
                  <span className="flex-1 truncate text-body text-text-primary">Imagem {index + 1}</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveSlide(index, -1)}
                      disabled={index === 0}
                      className="rounded-md p-1.5 text-text-secondary hover:bg-background disabled:opacity-40"
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveSlide(index, 1)}
                      disabled={index === slides.length - 1}
                      className="rounded-md p-1.5 text-text-secondary hover:bg-background disabled:opacity-40"
                    >
                      <ArrowDown size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeSlide(index)}
                      className="rounded-md p-1.5 text-red-600 hover:bg-red-50"
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
          <FileUpload
            bucket="assets-images"
            label="Selecionar imagens"
            value={null}
            multiple
            onUploaded={addSlide}
          />
          <span className="text-caption text-text-secondary">Tamanho recomendado: 1080 × 2400 px — proporção 9:20</span>
        </div>

        <Input label="Título" error={errors.name?.message} {...register('name')} />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Categoria" {...register('category')} />
          <Input label="Ordem" type="number" {...register('sort_order')} />
        </div>
        <Textarea label="Descrição" {...register('description')} />
        <div>
          <span className="text-small font-medium text-text-primary">Status</span>
          <RadioGroup
            name="status"
            options={[
              { value: 'draft', label: 'Rascunho' },
              { value: 'published', label: 'Publicado' },
              { value: 'inactive', label: 'Inativo' },
            ]}
            value={status}
            onChange={(v) => setValue('status', v as 'draft' | 'published' | 'inactive', { shouldValidate: true })}
          />
        </div>
        <Checkbox
          label="Marcar como destaque"
          checked={!!featured}
          onChange={(e) => setValue('featured', e.target.checked, { shouldValidate: true })}
        />
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={() => navigate('/conteudos/cards')}>Cancelar</Button>
        <Button type="submit" loading={saving}>{isNew ? 'Salvar' : 'Salvar alterações'}</Button>
      </div>
    </form>
  )
}
