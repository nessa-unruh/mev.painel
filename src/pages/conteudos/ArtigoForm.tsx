import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { supabase } from '@/lib/supabase'
import { logActivity } from '@/lib/activityLog'
import { fmtDate } from '@/lib/format'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Checkbox } from '@/components/ui/Checkbox'
import { RadioGroup } from '@/components/ui/Checkbox'
import { Button } from '@/components/ui/Button'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { FileUpload } from '@/components/ui/FileUpload'
import { RichTextEditor } from '@/components/ui/RichTextEditor'
import { useToast } from '@/components/ui/Toast'
import { Badge } from '@/components/ui/Badge'
import type { Tip } from '@/types'

const schema = z.object({
  title: z.string().min(3, 'Título obrigatório'),
  title_color: z.enum(['light', 'dark']).optional(),
  title_alignment: z.enum(['left', 'right']).optional(),
  category: z.string().optional(),
  reading_time_minutes: z.coerce.number().int().nonnegative().optional(),
  author_name: z.string().optional(),
  status: z.enum(['draft', 'published', 'inactive']),
  featured: z.boolean().default(false),
})
type FormData = z.infer<typeof schema>

const READING_OPTIONS = [
  { value: '', label: 'Selecione' },
  { value: '3', label: '3 min' },
  { value: '5', label: '5 min' },
  { value: '7', label: '7 min' },
  { value: '10', label: '10 min' },
  { value: '15', label: '15 min' },
  { value: '20', label: '20 min' },
]

export default function ArtigoForm() {
  const { id } = useParams()
  const isNew = !id || id === 'novo'
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { toast } = useToast()
  const [body, setBody] = useState('')
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { status: 'draft', title_color: 'dark', title_alignment: 'left', featured: false },
  })

  const titleColor = watch('title_color')
  const titleAlignment = watch('title_alignment')
  const status = watch('status')
  const featured = watch('featured')
  const reading = watch('reading_time_minutes')

  const { data: tip } = useQuery({
    queryKey: ['tip', id],
    enabled: !isNew,
    queryFn: async () => {
      const { data } = await supabase.from('tips').select('*').eq('id', id!).single()
      return data as Tip | null
    },
  })

  useEffect(() => {
    if (tip) {
      reset({
        title: tip.title,
        title_color: (tip.title_color as 'light' | 'dark') ?? 'dark',
        title_alignment: (tip.title_alignment as 'left' | 'right') ?? 'left',
        category: tip.category ?? '',
        reading_time_minutes: tip.reading_time_minutes ?? undefined,
        author_name: tip.author_name ?? '',
        status: tip.status,
        featured: tip.featured,
      })
      setBody(tip.body ?? '')
      setImageUrl(tip.image_url)
    }
  }, [tip, reset])

  async function onSubmit(data: FormData) {
    setSaving(true)
    const payload = {
      ...data,
      body,
      image_url: imageUrl,
      published: data.status === 'published',
      updated_at: new Date().toISOString(),
    }
    const { data: { user } } = await supabase.auth.getUser()
    const result = isNew
      ? await supabase.from('tips').insert({ ...payload, author_id: user?.id }).select('id').single()
      : await supabase.from('tips').update(payload).eq('id', id!).select('id').single()
    setSaving(false)
    if (result.error) {
      toast('error', `Erro ao salvar: ${result.error.message}`)
      return
    }
    await logActivity('tips', result.data?.id ?? id ?? null, isNew ? 'create' : 'update', { title: data.title })
    toast('success', 'Artigo salvo')
    qc.invalidateQueries({ queryKey: ['tips'] })
    navigate('/conteudos/artigos')
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-3 max-w-3xl">
      <Breadcrumb items={[{ label: 'Conteúdos' }, { label: 'Artigos', to: '/conteudos/artigos' }, { label: isNew ? 'Novo artigo' : 'Editar artigo' }]} />
      <h1 className="text-h2 font-display">{isNew ? 'Novo artigo' : 'Editar artigo'}</h1>
      <p className="text-body text-text-secondary">{isNew ? 'Preencha os dados para publicar um novo conteúdo.' : 'Atualize os dados para publicar um novo conteúdo.'}</p>

      <div className="rounded-md border border-border bg-surface p-4 shadow-xs flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <FileUpload bucket="tips-images" label={isNew ? 'Capa' : 'Capa atual'} value={imageUrl} onUploaded={setImageUrl} />
          <span className="text-caption text-text-secondary">Tamanho recomendado: 1200 × 1080 px</span>
        </div>

        <Input label="Título" error={errors.title?.message} {...register('title')} />

        <div>
          <span className="text-small font-medium text-text-primary">Cor do título</span>
          <p className="text-caption text-text-secondary mb-1">Para legibilidade do título sobre a imagem de capa no app.</p>
          <RadioGroup
            name="title_color"
            options={[
              { value: 'dark', label: 'Escuro' },
              { value: 'light', label: 'Claro' },
            ]}
            value={titleColor ?? 'dark'}
            onChange={(v) => setValue('title_color', v as 'light' | 'dark', { shouldValidate: true })}
          />
        </div>

        <div>
          <span className="text-small font-medium text-text-primary">Alinhamento do título</span>
          <RadioGroup
            name="title_alignment"
            options={[
              { value: 'left', label: 'Esquerda' },
              { value: 'right', label: 'Direita' },
            ]}
            value={titleAlignment ?? 'left'}
            onChange={(v) => setValue('title_alignment', v as 'left' | 'right', { shouldValidate: true })}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Input label="Categoria" placeholder="Ex.: Minerais" {...register('category')} />
          <Select
            label="Tempo de leitura"
            value={reading ? String(reading) : ''}
            onChange={(e) => setValue('reading_time_minutes', e.target.value ? Number(e.target.value) : undefined, { shouldValidate: true })}
            options={READING_OPTIONS}
          />
        </div>

        <Input label="Autor" placeholder="Nome que será exibido publicamente" {...register('author_name')} />

        <div>
          <span className="text-small font-medium text-text-primary">Status</span>
          <RadioGroup
            name="status"
            options={[
              { value: 'draft', label: 'Rascunho' },
              { value: 'published', label: 'Publicado' },
            ]}
            value={status}
            onChange={(v) => setValue('status', v as 'draft' | 'published' | 'inactive', { shouldValidate: true })}
          />
        </div>

        <Checkbox
          label="Marcar artigo como destaque"
          checked={!!featured}
          onChange={(e) => setValue('featured', e.target.checked, { shouldValidate: true })}
        />

        <RichTextEditor label="Conteúdo" value={body} onChange={setBody} placeholder="Digite o conteúdo do artigo…" />

        {isNew ? null : (
          <div className="rounded-md bg-background p-3 text-caption text-text-secondary">
            Criado em {fmtDate(tip?.created_at)} · Atualizado em {fmtDate(tip?.updated_at)}
          </div>
        )}
      </div>

      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={() => navigate('/conteudos/artigos')}>Cancelar</Button>
        <Button type="submit" loading={saving}>{isNew ? 'Publicar' : 'Salvar alterações'}</Button>
      </div>
    </form>
  )
}
