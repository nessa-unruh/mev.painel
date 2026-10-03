import { useRef, useState } from 'react'
import { UploadCloud, Loader2 } from 'lucide-react'
import clsx from 'clsx'
import { supabase } from '@/lib/supabase'
import { Button } from './Button'

interface Props {
  bucket: string
  value?: string | null
  onUploaded: (url: string) => void
  label?: string
  multiple?: boolean
  path?: string
}

export function FileUpload({ bucket, value, onUploaded, label = 'Imagem', multiple, path }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function upload(file: File) {
    setError(null)
    setUploading(true)
    const ext = file.name.split('.').pop()
    const filePath = path ?? `${crypto.randomUUID()}.${ext}`
    const { error: upErr } = await supabase.storage.from(bucket).upload(filePath, file, { upsert: !!path })
    if (upErr) {
      setError(upErr.message)
      setUploading(false)
      return
    }
    const { data } = supabase.storage.from(bucket).getPublicUrl(filePath)
    onUploaded(data.publicUrl)
    setUploading(false)
  }

  function handleFiles(files: FileList | null) {
    if (!files) return
    const list = Array.from(files)
    if (multiple) {
      list.forEach((file) => upload(file))
    } else if (list[0]) {
      upload(list[0])
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <span className="text-small font-medium text-text-primary">{label}</span>
      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); handleFiles(e.dataTransfer.files) }}
        className={clsx(
          'flex flex-col items-center justify-center gap-2 rounded-md border border-dashed border-border bg-background px-4 py-6 text-center transition-colors',
          dragging && 'border-primary bg-primary/5',
        )}
      >
        {value ? (
          <img src={value} alt="preview" className="h-24 rounded-md object-cover" />
        ) : uploading ? (
          <Loader2 size={24} className="animate-spin text-text-secondary" />
        ) : (
          <UploadCloud size={24} className="text-text-secondary" />
        )}
        <p className="text-small text-text-secondary">Arraste a imagem aqui ou selecione</p>
        <Button type="button" variant="secondary" onClick={() => inputRef.current?.click()} disabled={uploading}>
          Selecionar
        </Button>
        <input ref={inputRef} type="file" accept="image/*" multiple={multiple} className="hidden" onChange={(e) => handleFiles(e.target.files)} />
      </div>
      {error && <span className="text-caption text-red-600">{error}</span>}
    </div>
  )
}
