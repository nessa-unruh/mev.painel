import { useEffect } from 'react'
import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Link from '@tiptap/extension-link'
import TiptapUnderline from '@tiptap/extension-underline'
import Placeholder from '@tiptap/extension-placeholder'
import { Bold, Italic, Underline, Heading2, List, ListOrdered, Link2 } from 'lucide-react'
import clsx from 'clsx'

export function RichTextEditor({ value, onChange, label, placeholder = 'Digite o conteúdo…' }: {
  value: string
  onChange: (html: string) => void
  label?: string
  placeholder?: string
}) {
  const editor = useEditor({
    extensions: [
      StarterKit,
      TiptapUnderline,
      Link.configure({ openOnClick: false }),
      Placeholder.configure({ placeholder }),
    ],
    content: value,
    onUpdate: ({ editor }) => onChange(editor.getHTML()),
  })

  useEffect(() => {
    if (editor && editor.getHTML() !== (value ?? '')) {
      editor.commands.setContent(value ?? '', false)
    }
  }, [editor, value])

  const btn = (active: boolean) =>
    clsx('p-1.5 rounded-sm hover:bg-border/60', active && 'bg-border text-primary')

  return (
    <div className="flex flex-col gap-1">
      {label && <span className="text-small font-medium text-text-primary">{label}</span>}
      <div className="rounded-md border border-border bg-surface">
        <div className="flex items-center gap-1 border-b border-border px-2 py-1">
          <button type="button" className={btn(!!editor?.isActive('bold'))} onClick={() => editor?.chain().focus().toggleBold().run()}><Bold size={14} /></button>
          <button type="button" className={btn(!!editor?.isActive('italic'))} onClick={() => editor?.chain().focus().toggleItalic().run()}><Italic size={14} /></button>
          <button type="button" className={btn(!!editor?.isActive('underline'))} onClick={() => editor?.chain().focus().toggleUnderline().run()}><Underline size={14} /></button>
          <button type="button" className={btn(!!editor?.isActive('heading', { level: 2 }))} onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}><Heading2 size={14} /></button>
          <button type="button" className={btn(!!editor?.isActive('bulletList'))} onClick={() => editor?.chain().focus().toggleBulletList().run()}><List size={14} /></button>
          <button type="button" className={btn(!!editor?.isActive('orderedList'))} onClick={() => editor?.chain().focus().toggleOrderedList().run()}><ListOrdered size={14} /></button>
          <button
            type="button"
            className={btn(!!editor?.isActive('link'))}
            onClick={() => {
              const url = window.prompt('URL do link:')
              if (url) editor?.chain().focus().setLink({ href: url }).run()
            }}
          >
            <Link2 size={14} />
          </button>
        </div>
        <EditorContent editor={editor} className="px-3 py-2" />
      </div>
    </div>
  )
}
