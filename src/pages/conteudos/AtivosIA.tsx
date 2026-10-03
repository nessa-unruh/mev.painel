import { useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FileText, Loader2, Plus, RefreshCw, UploadCloud } from 'lucide-react'
import * as pdfjs from 'pdfjs-dist'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { supabase } from '@/lib/supabase'
import { fmtDateTime } from '@/lib/format'
import { logActivity } from '@/lib/activityLog'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { DataTable, Column } from '@/components/ui/DataTable'
import { Drawer } from '@/components/ui/Drawer'
import { ConfirmModal, Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Input, SearchInput, Textarea } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Checkbox } from '@/components/ui/Checkbox'
import { useToast } from '@/components/ui/Toast'
import type { ActiveIngredient } from '@/types'

pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl

type IngredientField = keyof Omit<ActiveIngredient, 'id' | 'created_at' | 'updated_at' | 'source_pdf_url' | 'group_key'>
type IngredientForm = Record<IngredientField, string>
type PdfStatus = 'queued' | 'processing' | 'review' | 'saved' | 'error'
type TechnicalField = 'concentration_value' | 'concentration_unit' | 'volume_ml' | 'units_per_pack' | 'bula_dose_text' | 'bula_starting_dose_value' | 'bula_starting_dose_unit'

interface PdfJob {
  id: string
  file: File
  fileName: string
  status: PdfStatus
  error?: string
  extracted?: IngredientForm
  pdfUrl?: string
  storagePath?: string
}

interface TechnicalExtraction {
  concentration_value: number | null
  concentration_unit: string
  volume_ml: number | null
  units_per_pack: number | null
  bula_dose_text: string
  bula_starting_dose_value: number | null
  bula_starting_dose_unit: string
}

interface ReprocessReport {
  running: boolean
  total: number
  done: number
  currentName?: string
  updated: ActiveIngredient[]
  missingPdf: ActiveIngredient[]
  missingConcentration: ActiveIngredient[]
  unchanged: ActiveIngredient[]
  errors: { row: ActiveIngredient; message: string }[]
}

const PDF_BUCKET = 'active-ingredients-pdfs'

const DEFAULT_CATEGORIES = [
  'fitoterápico',
  'ortomolecular',
  'vitamina',
  'mineral',
  'aminoácido',
  'floral',
  'probiótico',
  'outro',
]

const FIELD_CONFIG: { key: IngredientField; label: string; textarea?: boolean }[] = [
  { key: 'pharmaceutical_form', label: 'Forma farmacêutica' },
  { key: 'presentation', label: 'Apresentação' },
  { key: 'concentration', label: 'Concentração' },
  { key: 'concentration_value', label: 'Concentração por ml (valor)' },
  { key: 'concentration_unit', label: 'Concentração por ml (unidade)' },
  { key: 'volume_ml', label: 'Volume (ml)' },
  { key: 'units_per_pack', label: 'Unidades por embalagem' },
  { key: 'administration_route', label: 'Via de administração' },
  { key: 'composition', label: 'Composição', textarea: true },
  { key: 'ph', label: 'pH' },
  { key: 'appearance', label: 'Aparência' },
  { key: 'indications', label: 'Indicações', textarea: true },
  { key: 'mechanism_of_action', label: 'Mecanismo de ação', textarea: true },
  { key: 'contraindications', label: 'Contraindicações', textarea: true },
  { key: 'adverse_reactions', label: 'Reações adversas', textarea: true },
  { key: 'dosage_and_administration', label: 'Posologia', textarea: true },
  { key: 'bula_dose_text', label: 'Doses citadas na bula', textarea: true },
  { key: 'bula_starting_dose_value', label: 'Dose inicial (valor)' },
  { key: 'bula_starting_dose_unit', label: 'Dose inicial (unidade)' },
  { key: 'drug_interactions', label: 'Interações medicamentosas', textarea: true },
  { key: 'storage', label: 'Armazenamento', textarea: true },
  { key: 'shelf_life', label: 'Validade' },
  { key: 'manufacturer', label: 'Fabricante' },
  { key: 'bibliographic_references', label: 'Referências bibliográficas', textarea: true },
]

const EMPTY_FORM: IngredientForm = {
  name: '',
  category: 'outro',
  pharmaceutical_form: '',
  presentation: '',
  concentration: '',
  concentration_value: '',
  concentration_unit: '',
  volume_ml: '',
  units_per_pack: '',
  administration_route: '',
  composition: '',
  ph: '',
  appearance: '',
  indications: '',
  mechanism_of_action: '',
  contraindications: '',
  adverse_reactions: '',
  dosage_and_administration: '',
  bula_dose_text: '',
  bula_starting_dose_value: '',
  bula_starting_dose_unit: '',
  drug_interactions: '',
  storage: '',
  shelf_life: '',
  manufacturer: '',
  bibliographic_references: '',
}

const JOB_STATUS: Record<PdfStatus, { label: string; tone: 'gray' | 'amber' | 'green' | 'red' | 'sage' }> = {
  queued: { label: 'Na fila', tone: 'gray' },
  processing: { label: 'Processando', tone: 'sage' },
  review: { label: 'Extraído — aguardando revisão', tone: 'amber' },
  saved: { label: 'Salvo', tone: 'green' },
  error: { label: 'Erro na extração', tone: 'red' },
}

function formFromRow(row: ActiveIngredient): IngredientForm {
  return {
    name: row.name ?? '',
    category: row.category ?? 'outro',
    pharmaceutical_form: row.pharmaceutical_form ?? '',
    presentation: row.presentation ?? '',
    concentration: row.concentration ?? '',
    concentration_value: row.concentration_value?.toString() ?? '',
    concentration_unit: row.concentration_unit ?? '',
    volume_ml: row.volume_ml?.toString() ?? '',
    units_per_pack: row.units_per_pack?.toString() ?? '',
    administration_route: row.administration_route ?? '',
    composition: row.composition ?? '',
    ph: row.ph ?? '',
    appearance: row.appearance ?? '',
    indications: row.indications ?? '',
    mechanism_of_action: row.mechanism_of_action ?? '',
    contraindications: row.contraindications ?? '',
    adverse_reactions: row.adverse_reactions ?? '',
    dosage_and_administration: row.dosage_and_administration ?? '',
    bula_dose_text: row.bula_dose_text ?? '',
    bula_starting_dose_value: row.bula_starting_dose_value?.toString() ?? '',
    bula_starting_dose_unit: row.bula_starting_dose_unit ?? '',
    drug_interactions: row.drug_interactions ?? '',
    storage: row.storage ?? '',
    shelf_life: row.shelf_life ?? '',
    manufacturer: row.manufacturer ?? '',
    bibliographic_references: row.bibliographic_references ?? '',
  }
}

const NUMERIC_INGREDIENT_FIELDS = new Set<IngredientField>(['concentration_value', 'volume_ml', 'bula_starting_dose_value'])
const INTEGER_INGREDIENT_FIELDS = new Set<IngredientField>(['units_per_pack'])

function normalizeNumberInput(value: unknown, integer = false) {
  if (value == null || value === '') return ''
  const parsed = Number(String(value).trim().replace(',', '.'))
  if (!Number.isFinite(parsed)) return ''
  return String(integer ? Math.trunc(parsed) : parsed)
}

function parseNullableNumber(value: string, integer = false) {
  const normalized = normalizeNumberInput(value, integer)
  return normalized ? Number(normalized) : null
}

function normalizeExtracted(value: unknown): IngredientForm {
  const source = value && typeof value === 'object' ? value as Record<string, unknown> : {}
  const normalized = { ...EMPTY_FORM }
  for (const key of Object.keys(EMPTY_FORM) as IngredientField[]) {
    if (NUMERIC_INGREDIENT_FIELDS.has(key)) normalized[key] = normalizeNumberInput(source[key])
    else if (INTEGER_INGREDIENT_FIELDS.has(key)) normalized[key] = normalizeNumberInput(source[key], true)
    else normalized[key] = typeof source[key] === 'string' ? source[key] as string : ''
  }
  if (!normalized.category) normalized.category = 'outro'
  return normalized
}

function normalizeTechnicalExtraction(value: unknown): TechnicalExtraction {
  const source = value && typeof value === 'object' ? value as Record<string, unknown> : {}
  return {
    concentration_value: parseNullableNumber(normalizeNumberInput(source.concentration_value)),
    concentration_unit: typeof source.concentration_unit === 'string' ? source.concentration_unit : '',
    volume_ml: parseNullableNumber(normalizeNumberInput(source.volume_ml)),
    units_per_pack: parseNullableNumber(normalizeNumberInput(source.units_per_pack, true), true),
    bula_dose_text: typeof source.bula_dose_text === 'string' ? source.bula_dose_text : '',
    bula_starting_dose_value: parseNullableNumber(normalizeNumberInput(source.bula_starting_dose_value)),
    bula_starting_dose_unit: typeof source.bula_starting_dose_unit === 'string' ? source.bula_starting_dose_unit : '',
  }
}

function storagePathFromPublicUrl(url: string) {
  const marker = `/storage/v1/object/public/${PDF_BUCKET}/`
  const index = url.indexOf(marker)
  if (index < 0) return null
  return decodeURIComponent(url.slice(index + marker.length).split('?')[0])
}

async function extractPdfText(file: Blob) {
  const data = await file.arrayBuffer()
  const pdf = await pdfjs.getDocument({ data }).promise
  const pages: string[] = []

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber)
    const content = await page.getTextContent()
    pages.push(content.items.map((item) => ('str' in item ? item.str : '')).join(' '))
  }

  return pages.join('\n').trim()
}

async function extractPdfTextFromUrl(url: string) {
  const storagePath = storagePathFromPublicUrl(url)
  if (storagePath) {
    const { data, error } = await supabase.storage.from(PDF_BUCKET).download(storagePath)
    if (error) throw error
    if (data) return extractPdfText(data)
  }

  const response = await fetch(url)
  if (!response.ok) throw new Error(`Não foi possível baixar o PDF (${response.status})`)
  return extractPdfText(await response.blob())
}

async function invokeIngredientExtraction(text: string, mode: 'full' | 'technical' = 'full') {
  const { data, error } = await supabase.functions.invoke('extract-active-ingredient', {
    body: { text: text.slice(0, 100000), mode },
  })

  if (error) {
    let message = error.message
    const response = (error as { context?: Response }).context
    if (response) {
      try {
        const responseBody = await response.clone().json()
        if (responseBody?.error) message = responseBody.error
      } catch {
        // keep original message
      }
    }
    throw new Error(message)
  }

  if (data && typeof data === 'object' && 'error' in data) {
    throw new Error(String((data as { error?: unknown }).error))
  }

  return data
}

function groupKeyFromName(name: string) {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b\d+(?:[.,]\d+)?\s*(?:mg|mcg|g|kg|ml|l|ui|%|ppm)\b/gi, ' ')
    .replace(/\b\d+(?:[.,]\d+)?\s*(?:mg|mcg|g|kg|ml|l|ui)\s*\/\s*\d*(?:[.,]\d+)?\s*(?:ml|g)\b/gi, ' ')
    .replace(/\b(?:ampola|frasco|capsula|comprimido|solucao|pote|bisnaga|sache)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ')
}

function sanitizeFileName(name: string) {
  return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9._-]/g, '_')
}

function normalizeDuplicateKey(value?: string | null) {
  return (value ?? '').trim().replace(/\s+/g, ' ').toLowerCase()
}

function duplicateKey(name?: string | null, concentration?: string | null) {
  return `${normalizeDuplicateKey(name)}::${normalizeDuplicateKey(concentration)}`
}

function ingredientPayloadFromForm(form: IngredientForm, category: string, sourcePdfUrl: string | null) {
  const payload: Record<string, unknown> = {
    ...form,
    name: form.name.trim(),
    category,
    source_pdf_url: sourcePdfUrl,
  }

  NUMERIC_INGREDIENT_FIELDS.forEach((field) => {
    payload[field] = parseNullableNumber(form[field])
  })
  INTEGER_INGREDIENT_FIELDS.forEach((field) => {
    payload[field] = parseNullableNumber(form[field], true)
  })
  return payload
}

function ReprocessReportPanel({ report, onClose }: { report: ReprocessReport; onClose: () => void }) {
  return (
    <div className="rounded-lg border border-border bg-surface p-4 shadow-xs">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-body font-semibold text-text-primary">Reextração das bulas</h2>
          <p className="mt-1 text-small text-text-secondary">
            {report.running
              ? `Processando ${Math.min(report.done + 1, report.total)} de ${report.total}${report.currentName ? `: ${report.currentName}` : ''}`
              : `Concluído: ${report.done} de ${report.total} processados`}
          </p>
        </div>
        {!report.running && (
          <button className="text-small text-text-secondary hover:text-text-primary" onClick={onClose}>
            Fechar
          </button>
        )}
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-border/60">
        <div
          className="h-full bg-primary transition-all"
          style={{ width: `${report.total > 0 ? Math.round((report.done / report.total) * 100) : 0}%` }}
        />
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-4">
        <div className="rounded-lg bg-emerald-50 p-3">
          <p className="text-h4 font-semibold text-emerald-700">{report.updated.length}</p>
          <p className="text-small text-emerald-700">Atualizados</p>
        </div>
        <div className="rounded-lg bg-amber-50 p-3">
          <p className="text-h4 font-semibold text-amber-700">{report.missingPdf.length}</p>
          <p className="text-small text-amber-700">Sem PDF</p>
        </div>
        <div className="rounded-lg bg-amber-50 p-3">
          <p className="text-h4 font-semibold text-amber-700">{report.missingConcentration.length}</p>
          <p className="text-small text-amber-700">Sem concentração</p>
        </div>
        <div className="rounded-lg bg-red-50 p-3">
          <p className="text-h4 font-semibold text-red-700">{report.errors.length}</p>
          <p className="text-small text-red-700">Falhas</p>
        </div>
      </div>

      {!report.running && (
        <div className="mt-4 space-y-4">
          {report.missingPdf.length > 0 && (
            <div>
              <p className="text-small font-semibold text-text-primary">Ativos sem PDF para reenvio:</p>
              <ul className="mt-1 list-inside list-disc text-small text-text-secondary">
                {report.missingPdf.map((row) => <li key={row.id}>{row.name}</li>)}
              </ul>
            </div>
          )}
          {report.missingConcentration.length > 0 && (
            <div>
              <p className="text-small font-semibold text-text-primary">Concentração não identificada — completar manualmente:</p>
              <ul className="mt-1 list-inside list-disc text-small text-text-secondary">
                {report.missingConcentration.map((row) => <li key={row.id}>{row.name}</li>)}
              </ul>
            </div>
          )}
          {report.errors.length > 0 && (
            <div>
              <p className="text-small font-semibold text-text-primary">Falhas durante o processamento:</p>
              <ul className="mt-1 space-y-1 text-small text-text-secondary">
                {report.errors.map((item) => (
                  <li key={item.row.id}><strong>{item.row.name}:</strong> {item.message}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default function AtivosIA() {
  const qc = useQueryClient()
  const { toast } = useToast()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [jobs, setJobs] = useState<PdfJob[]>([])
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [editing, setEditing] = useState<ActiveIngredient | null>(null)
  const [reviewJobId, setReviewJobId] = useState<string | null>(null)
  const [form, setForm] = useState<IngredientForm>(EMPTY_FORM)
  const [newCategory, setNewCategory] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<ActiveIngredient | null>(null)
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [formFilter, setFormFilter] = useState('')
  const [sourceFilter, setSourceFilter] = useState('')
  const [pageSize, setPageSize] = useState(20)
  const [selectedJobIds, setSelectedJobIds] = useState<string[]>([])
  const [bulkReviewOpen, setBulkReviewOpen] = useState(false)
  const [bulkForms, setBulkForms] = useState<Record<string, IngredientForm>>({})
  const [bulkNewCategories, setBulkNewCategories] = useState<Record<string, string>>({})
  const [reprocessReport, setReprocessReport] = useState<ReprocessReport | null>(null)
  const [reprocessingId, setReprocessingId] = useState<string | null>(null)

  const { data: rows = [], isLoading, error } = useQuery({
    queryKey: ['active-ingredients'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('active_ingredients')
        .select('*')
        .order('updated_at', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false })
      if (error) throw error
      return (data ?? []) as ActiveIngredient[]
    },
  })

  const categories = useMemo(() => {
    const values = new Set(DEFAULT_CATEGORIES)
    rows.forEach((row) => {
      if (row.category) values.add(row.category)
    })
    if (form.category && form.category !== '__new') values.add(form.category)
    Object.values(bulkForms).forEach((bulkForm) => {
      if (bulkForm.category && bulkForm.category !== '__new') values.add(bulkForm.category)
    })
    return [...values]
  }, [rows, form.category, bulkForms])

  const pharmaceuticalForms = useMemo(() => {
    const values = new Set(rows.map((row) => row.pharmaceutical_form).filter((value): value is string => !!value))
    return [...values].sort((a, b) => a.localeCompare(b, 'pt-BR'))
  }, [rows])

  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase()
    return rows.filter((row) => {
      const searchable = [
        row.name,
        row.category,
        row.pharmaceutical_form,
        row.presentation,
        row.concentration,
        row.administration_route,
        row.manufacturer,
      ].filter(Boolean).join(' ').toLowerCase()

      if (query && !searchable.includes(query)) return false
      if (categoryFilter && row.category !== categoryFilter) return false
      if (formFilter && row.pharmaceutical_form !== formFilter) return false
      if (sourceFilter === 'pdf' && !row.source_pdf_url) return false
      if (sourceFilter === 'manual' && row.source_pdf_url) return false
      return true
    })
  }, [rows, search, categoryFilter, formFilter, sourceFilter])

  const reviewJob = jobs.find((job) => job.id === reviewJobId) ?? null
  const reviewJobs = useMemo(() => jobs.filter((job) => job.status === 'review' && job.extracted), [jobs])
  const selectedReviewJobs = useMemo(
    () => reviewJobs.filter((job) => selectedJobIds.includes(job.id)),
    [reviewJobs, selectedJobIds],
  )
  const allReviewJobsSelected = reviewJobs.length > 0 && selectedReviewJobs.length === reviewJobs.length

  function findGroupMatch(name: string, excludeId?: string) {
    const key = groupKeyFromName(name)
    if (!key) return null
    return rows.find((row) => (
      row.id !== excludeId
      && row.group_key
      && groupKeyFromName(row.group_key) === key
    )) ?? null
  }

  const reviewGroupMatch = reviewJob ? findGroupMatch(form.name) : null

  function updateJob(id: string, patch: Partial<PdfJob>) {
    setJobs((current) => current.map((job) => (job.id === id ? { ...job, ...patch } : job)))
  }

  function openCreate() {
    setEditing(null)
    setReviewJobId(null)
    setForm(EMPTY_FORM)
    setNewCategory('')
    setDrawerOpen(true)
  }

  function openEdit(row: ActiveIngredient) {
    setEditing(row)
    setReviewJobId(null)
    setForm(formFromRow(row))
    setNewCategory('')
    setDrawerOpen(true)
  }

  function openReview(job: PdfJob) {
    if (!job.extracted) return
    setEditing(null)
    setReviewJobId(job.id)
    setForm(job.extracted)
    setNewCategory('')
    setBulkReviewOpen(false)
    setDrawerOpen(true)
  }

  function toggleJobSelection(jobId: string) {
    setSelectedJobIds((current) => (
      current.includes(jobId) ? current.filter((id) => id !== jobId) : [...current, jobId]
    ))
  }

  function toggleAllReviewJobs() {
    setSelectedJobIds((current) => (
      allReviewJobsSelected ? [] : reviewJobs.map((job) => job.id)
    ))
  }

  function openBulkReview() {
    if (selectedReviewJobs.length === 0) return
    const forms: Record<string, IngredientForm> = {}
    selectedReviewJobs.forEach((job) => {
      forms[job.id] = { ...(job.extracted ?? EMPTY_FORM) }
    })
    setBulkForms(forms)
    setBulkNewCategories({})
    setEditing(null)
    setReviewJobId(null)
    setDrawerOpen(false)
    setBulkReviewOpen(true)
  }

  function updateBulkForm(jobId: string, patch: Partial<IngredientForm>) {
    setBulkForms((current) => ({
      ...current,
      [jobId]: { ...(current[jobId] ?? EMPTY_FORM), ...patch },
    }))
  }

  function removeFromBulkReview(jobId: string) {
    const remaining = selectedReviewJobs.filter((job) => job.id !== jobId)
    setSelectedJobIds((current) => current.filter((id) => id !== jobId))
    setBulkForms((current) => {
      const next = { ...current }
      delete next[jobId]
      return next
    })
    setBulkNewCategories((current) => {
      const next = { ...current }
      delete next[jobId]
      return next
    })
    if (remaining.length === 0) setBulkReviewOpen(false)
  }

  async function processJob(job: PdfJob) {
    try {
      updateJob(job.id, { status: 'processing', error: undefined })

      const storagePath = `${crypto.randomUUID()}-${sanitizeFileName(job.fileName)}`
      const { error: uploadError } = await supabase.storage
        .from(PDF_BUCKET)
        .upload(storagePath, job.file, { contentType: 'application/pdf' })
      if (uploadError) throw uploadError

      const { data: publicUrlData } = supabase.storage.from(PDF_BUCKET).getPublicUrl(storagePath)
      const text = await extractPdfText(job.file)
      if (!text) throw new Error('Não foi possível extrair texto do PDF')

      const data = await invokeIngredientExtraction(text, 'full')

      updateJob(job.id, {
        status: 'review',
        extracted: normalizeExtracted(data),
        pdfUrl: publicUrlData.publicUrl,
        storagePath,
      })
    } catch (e) {
      updateJob(job.id, {
        status: 'error',
        error: e instanceof Error ? e.message : 'Erro ao processar PDF',
      })
    }
  }

  async function handlePdfFiles(files: FileList | null) {
    if (!files) return
    const pdfs = Array.from(files).filter((file) => file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf'))
    if (pdfs.length === 0) {
      toast('error', 'Selecione apenas arquivos PDF')
      return
    }

    const newJobs = pdfs.map((file) => ({
      id: crypto.randomUUID(),
      file,
      fileName: file.name,
      status: 'queued' as PdfStatus,
    }))
    setJobs((current) => [...newJobs, ...current])

    for (const job of newJobs) {
      await processJob(job)
    }
  }

  async function reextractIngredient(row: ActiveIngredient) {
    if (!row.source_pdf_url) {
      return { status: 'missing-pdf' as const, missingConcentration: false }
    }

    const text = await extractPdfTextFromUrl(row.source_pdf_url)
    if (!text) throw new Error('Não foi possível extrair texto do PDF')

    const extracted = normalizeTechnicalExtraction(await invokeIngredientExtraction(text, 'technical'))
    const technicalFields: TechnicalField[] = [
      'concentration_value',
      'concentration_unit',
      'volume_ml',
      'units_per_pack',
      'bula_dose_text',
      'bula_starting_dose_value',
      'bula_starting_dose_unit',
    ]
    const { data: currentRow, error: currentError } = await supabase
      .from('active_ingredients')
      .select('id, concentration_value, concentration_unit, volume_ml, units_per_pack, bula_dose_text, bula_starting_dose_value, bula_starting_dose_unit')
      .eq('id', row.id)
      .single()
    if (currentError) throw currentError

    const patch: Partial<Record<TechnicalField, string | number | null>> = {}
    technicalFields.forEach((field) => {
      const currentValue = (currentRow as ActiveIngredient)[field]
      const extractedValue = extracted[field]
      if ((currentValue == null || currentValue === '') && extractedValue !== null && extractedValue !== '') {
        patch[field] = extractedValue
      }
    })

    if (Object.keys(patch).length > 0) {
      const { error } = await supabase
        .from('active_ingredients')
        .update(patch)
        .eq('id', row.id)
      if (error) throw error
    }

    return {
      status: Object.keys(patch).length > 0 ? 'updated' as const : 'unchanged' as const,
      missingConcentration: (currentRow as ActiveIngredient).concentration_value == null && extracted.concentration_value == null,
    }
  }

  async function reextractOne(row: ActiveIngredient) {
    setReprocessingId(row.id)
    try {
      const result = await reextractIngredient(row)
      if (result.status === 'missing-pdf') toast('warning', 'Este ativo não possui PDF vinculado')
      else if (result.missingConcentration) toast('warning', 'Dados técnicos processados, mas a concentração não foi identificada')
      else if (result.status === 'updated') toast('success', 'Dados técnicos atualizados')
      else toast('success', 'Nenhum campo vazio precisava ser preenchido')
      qc.invalidateQueries({ queryKey: ['active-ingredients'] })
    } catch (e) {
      toast('error', `Erro ao reextrair: ${e instanceof Error ? e.message : 'Erro desconhecido'}`)
    } finally {
      setReprocessingId(null)
    }
  }

  async function runBulkReextract() {
    if (reprocessReport?.running) return

    setReprocessReport({
      running: true,
      total: rows.length,
      done: 0,
      updated: [],
      missingPdf: [],
      missingConcentration: [],
      unchanged: [],
      errors: [],
    })

    for (const row of rows) {
      setReprocessReport((current) => current ? { ...current, currentName: row.name } : current)
      try {
        const result = await reextractIngredient(row)
        setReprocessReport((current) => {
          if (!current) return current
          return {
            ...current,
            updated: result.status === 'updated' ? [...current.updated, row] : current.updated,
            missingPdf: result.status === 'missing-pdf' ? [...current.missingPdf, row] : current.missingPdf,
            missingConcentration: result.missingConcentration ? [...current.missingConcentration, row] : current.missingConcentration,
            unchanged: result.status === 'unchanged' ? [...current.unchanged, row] : current.unchanged,
          }
        })
      } catch (e) {
        setReprocessReport((current) => current ? {
          ...current,
          errors: [...current.errors, { row, message: e instanceof Error ? e.message : 'Erro desconhecido' }],
        } : current)
      } finally {
        setReprocessReport((current) => current ? { ...current, done: current.done + 1 } : current)
      }
    }

    setReprocessReport((current) => current ? { ...current, running: false, currentName: undefined } : current)
    qc.invalidateQueries({ queryKey: ['active-ingredients'] })
  }

  const save = useMutation({
    mutationFn: async () => {
      const category = form.category === '__new' ? newCategory.trim() : form.category
      if (!form.name.trim()) throw new Error('Informe o nome do ativo')
      if (!category) throw new Error('Informe a categoria')

      const nameKey = normalizeDuplicateKey(form.name)
      const concentrationKey = normalizeDuplicateKey(form.concentration)
      const { data: existingRows, error: duplicateCheckError } = await supabase
        .from('active_ingredients')
        .select('id, name, concentration')
      if (duplicateCheckError) throw duplicateCheckError

      const duplicate = (existingRows ?? []).some((row) => (
        row.id !== editing?.id
        && normalizeDuplicateKey(row.name) === nameKey
        && normalizeDuplicateKey(row.concentration) === concentrationKey
      ))
      if (duplicate) throw new Error('Já existe um ativo cadastrado com este nome e concentração.')

      const payload = ingredientPayloadFromForm(
        form,
        category,
        reviewJob?.pdfUrl ?? editing?.source_pdf_url ?? null,
      )

      if (editing) {
        const { error } = await supabase
          .from('active_ingredients')
          .update({ ...payload, updated_at: new Date().toISOString() })
          .eq('id', editing.id)
        if (error) {
          throw new Error(error.code === '23505' ? 'Já existe um ativo cadastrado com este nome e concentração.' : error.message)
        }
        return editing.id
      }

      const { data, error } = await supabase.from('active_ingredients').insert(payload).select('id').single()
      if (error) {
        throw new Error(error.code === '23505' ? 'Já existe um ativo cadastrado com este nome e concentração.' : error.message)
      }
      return data.id as string
    },
    onSuccess: async (id) => {
      await logActivity('active_ingredients', id, editing ? 'update' : 'create', { source: reviewJob ? 'pdf' : 'manual' })
      if (reviewJob) updateJob(reviewJob.id, { status: 'saved' })
      setDrawerOpen(false)
      setEditing(null)
      setReviewJobId(null)
      qc.invalidateQueries({ queryKey: ['active-ingredients'] })
      toast('success', 'Ativo salvo')
    },
    onError: (e: Error) => toast('error', `Erro: ${e.message}`),
  })

  const saveBulk = useMutation({
    mutationFn: async () => {
      if (selectedReviewJobs.length === 0) throw new Error('Selecione os PDFs extraídos para salvar em lote')

      const { data: existingRows, error: existingError } = await supabase
        .from('active_ingredients')
        .select('name, concentration')
      if (existingError) throw existingError

      const usedKeys = new Set(
        (existingRows ?? []).map((row) => duplicateKey(row.name, row.concentration)),
      )

      const payloads = selectedReviewJobs.map((job) => {
        const jobForm = bulkForms[job.id] ?? job.extracted
        if (!jobForm) throw new Error(`Revise ${job.fileName}: dados extraídos não encontrados`)

        const category = jobForm.category === '__new'
          ? (bulkNewCategories[job.id] ?? '').trim()
          : jobForm.category
        if (!jobForm.name.trim()) throw new Error(`Revise ${job.fileName}: informe o nome do ativo`)
        if (!category) throw new Error(`Revise ${job.fileName}: informe a categoria`)

        const key = duplicateKey(jobForm.name, jobForm.concentration)
        if (usedKeys.has(key)) {
          throw new Error(`"${jobForm.name.trim()}" já existe com esta concentração ou está duplicado na seleção.`)
        }
        usedKeys.add(key)

        return ingredientPayloadFromForm(
          jobForm,
          category,
          job.pdfUrl ?? null,
        )
      })

      const { data: inserted, error } = await supabase
        .from('active_ingredients')
        .insert(payloads)
        .select('id')
      if (error) {
        throw new Error(error.code === '23505' ? 'Já existe um ativo cadastrado com este nome e concentração.' : error.message)
      }

      return { inserted: inserted ?? [], jobs: selectedReviewJobs }
    },
    onSuccess: async ({ inserted, jobs: savedJobs }) => {
      await Promise.all(inserted.map((row) => (
        logActivity('active_ingredients', row.id, 'create', { source: 'pdf', batch: true })
      )))

      const savedIds = new Set(savedJobs.map((job) => job.id))
      setJobs((current) => current.map((job) => (
        savedIds.has(job.id) ? { ...job, status: 'saved' as PdfStatus } : job
      )))
      setSelectedJobIds((current) => current.filter((id) => !savedIds.has(id)))
      setBulkForms({})
      setBulkNewCategories({})
      setBulkReviewOpen(false)
      qc.invalidateQueries({ queryKey: ['active-ingredients'] })
      toast('success', `${savedJobs.length} ativo${savedJobs.length === 1 ? '' : 's'} salvo${savedJobs.length === 1 ? '' : 's'} em lote`)
    },
    onError: (e: Error) => toast('error', `Erro: ${e.message}`),
  })

  const remove = useMutation({
    mutationFn: async (row: ActiveIngredient) => {
      const { error } = await supabase.from('active_ingredients').delete().eq('id', row.id)
      if (error) throw error

      if (row.source_pdf_url) {
        const path = storagePathFromPublicUrl(row.source_pdf_url)
        if (path) await supabase.storage.from(PDF_BUCKET).remove([path])
      }

      await logActivity('active_ingredients', row.id, 'delete', { name: row.name })
    },
    onSuccess: () => {
      setDeleteTarget(null)
      qc.invalidateQueries({ queryKey: ['active-ingredients'] })
      toast('success', 'Ativo excluído')
    },
    onError: (e: Error) => toast('error', `Erro: ${e.message}`),
  })

  async function discardForm() {
    if (reviewJob?.storagePath) {
      await supabase.storage.from(PDF_BUCKET).remove([reviewJob.storagePath])
      setJobs((current) => current.filter((job) => job.id !== reviewJob.id))
    }
    setDrawerOpen(false)
    setEditing(null)
    setReviewJobId(null)
  }

  const columns = useMemo<Column<ActiveIngredient>[]>(() => [
    {
      key: 'name',
      header: 'Nome',
      sortable: true,
      sortValue: (row) => row.name ?? '',
      render: (row) => (
        <div className="flex items-center gap-2">
          <span className="font-medium text-text-primary">{row.name}</span>
          {reprocessingId === row.id && <Loader2 size={14} className="animate-spin text-primary" />}
          {row.source_pdf_url && <FileText size={14} className="text-text-secondary" />}
        </div>
      ),
    },
    { key: 'category', header: 'Categoria', sortable: true, sortValue: (row) => row.category ?? '', render: (row) => row.category ? <Badge tone="sage">{row.category}</Badge> : '—' },
    { key: 'pharmaceutical_form', header: 'Forma farmacêutica', render: (row) => row.pharmaceutical_form || '—' },
    { key: 'concentration', header: 'Concentração', render: (row) => row.concentration || '—' },
    { key: 'updated_at', header: 'Última atualização', sortable: true, sortValue: (row) => row.updated_at ?? row.created_at, render: (row) => fmtDateTime(row.updated_at ?? row.created_at) },
  ], [reprocessingId])

  return (
    <div className="flex flex-col gap-3">
      <Breadcrumb items={[{ label: 'Conteúdos' }, { label: 'Ativos disponíveis para IA' }]} />
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-h2 font-display">Ativos disponíveis para IA</h1>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            iconLeft={<RefreshCw size={16} />}
            onClick={() => { void runBulkReextract() }}
            loading={reprocessReport?.running}
            disabled={rows.length === 0}
          >
            Reextrair bulas de todos os ativos
          </Button>
          <Button iconLeft={<Plus size={16} />} onClick={openCreate}>Adicionar ativo</Button>
        </div>
      </div>

      {reprocessReport && (
        <ReprocessReportPanel report={reprocessReport} onClose={() => setReprocessReport(null)} />
      )}

      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); void handlePdfFiles(e.dataTransfer.files) }}
        className={`rounded-md border border-dashed bg-surface p-4 shadow-xs transition-colors ${dragging ? 'border-primary bg-primary/5' : 'border-border'}`}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <UploadCloud size={22} className="mt-0.5 text-text-secondary" />
            <div>
              <h2 className="text-h4 font-display">Upload de PDFs</h2>
              <p className="text-small text-text-secondary">
                Arraste múltiplos PDFs ou selecione arquivos para extrair os dados com IA e revisar antes de salvar.
              </p>
            </div>
          </div>
          <Button variant="secondary" onClick={() => fileInputRef.current?.click()}>
            Selecionar PDFs
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,.pdf"
            multiple
            className="hidden"
            onChange={(e) => {
              void handlePdfFiles(e.target.files)
              e.target.value = ''
            }}
          />
        </div>

        {jobs.length > 0 && (
          <div className="mt-4 flex flex-col gap-2">
            {reviewJobs.length > 0 && (
              <div className="flex flex-col gap-2 rounded-md border border-border bg-background p-3 sm:flex-row sm:items-center sm:justify-between">
                <Checkbox
                  checked={allReviewJobsSelected}
                  onChange={toggleAllReviewJobs}
                  label={`Selecionar PDFs extraídos (${selectedReviewJobs.length}/${reviewJobs.length})`}
                />
                <div className="flex items-center gap-2">
                  {selectedReviewJobs.length > 0 && (
                    <Button variant="ghost" className="px-3 py-1.5 text-small" onClick={() => setSelectedJobIds([])}>
                      Limpar seleção
                    </Button>
                  )}
                  <Button
                    variant="secondary"
                    className="px-3 py-1.5 text-small"
                    disabled={selectedReviewJobs.length === 0}
                    onClick={openBulkReview}
                  >
                    Revisar em lote
                  </Button>
                </div>
              </div>
            )}

            {jobs.map((job) => (
              <div key={job.id} className="flex flex-col gap-2 rounded-md border border-border bg-background p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-2">
                  {job.status === 'review' && (
                    <Checkbox
                      checked={selectedJobIds.includes(job.id)}
                      onChange={() => toggleJobSelection(job.id)}
                    />
                  )}
                  {job.status === 'processing' ? <Loader2 size={16} className="animate-spin text-primary" /> : <FileText size={16} className="text-text-secondary" />}
                  <span className="truncate text-small font-medium text-text-primary">{job.fileName}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={JOB_STATUS[job.status].tone}>{JOB_STATUS[job.status].label}</Badge>
                  {job.status === 'review' && <Button variant="secondary" className="px-3 py-1.5 text-small" onClick={() => openReview(job)}>Revisar</Button>}
                  {job.status === 'error' && job.error && <span className="text-caption text-red-600">{job.error}</span>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-surface p-3 shadow-xs">
        <SearchInput
          placeholder="Buscar por nome, concentração, fabricante…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-80"
        />
        <Select
          className="w-48"
          placeholder="Categoria"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          options={categories.map((category) => ({ value: category, label: category }))}
        />
        <Select
          className="w-56"
          placeholder="Forma farmacêutica"
          value={formFilter}
          onChange={(e) => setFormFilter(e.target.value)}
          options={pharmaceuticalForms.map((form) => ({ value: form, label: form }))}
        />
        <Select
          className="w-44"
          placeholder="Origem"
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value)}
          options={[
            { value: 'pdf', label: 'Importado por PDF' },
            { value: 'manual', label: 'Cadastro manual' },
          ]}
        />
        <Select
          className="w-36"
          value={String(pageSize)}
          onChange={(e) => setPageSize(Number(e.target.value))}
          options={[
            { value: '20', label: '20 por página' },
            { value: '50', label: '50 por página' },
            { value: '100', label: '100 por página' },
          ]}
        />
        {(search || categoryFilter || formFilter || sourceFilter) && (
          <Button
            variant="ghost"
            onClick={() => {
              setSearch('')
              setCategoryFilter('')
              setFormFilter('')
              setSourceFilter('')
            }}
          >
            Limpar filtros
          </Button>
        )}
        <span className="ml-auto text-small text-text-secondary">
          {filteredRows.length} resultado{filteredRows.length === 1 ? '' : 's'}
        </span>
      </div>

      {error ? (
        <div className="rounded-md border border-red-200 bg-red-50 p-4 text-body text-red-700">
          Erro ao carregar ativos: {error.message}
        </div>
      ) : (
        <DataTable
          key={`${pageSize}-${search}-${categoryFilter}-${formFilter}-${sourceFilter}`}
          columns={columns}
          rows={filteredRows}
          rowKey={(row) => row.id}
          pageSize={pageSize}
          loading={isLoading}
          emptyMessage={rows.length ? 'Nenhum ativo encontrado com os filtros aplicados' : 'Nenhum ativo cadastrado'}
          actions={[
            { label: 'Visualizar/editar', onClick: openEdit },
            {
              label: 'Reextrair dados da bula',
              onClick: (row) => { void reextractOne(row) },
            },
            { label: 'Excluir', danger: true, onClick: setDeleteTarget },
          ]}
        />
      )}

      <Drawer
        open={drawerOpen}
        onClose={() => { void discardForm() }}
        title={editing ? 'Editar ativo' : reviewJob ? 'Revisar extração do PDF' : 'Adicionar ativo'}
        width="w-[760px]"
      >
        <div className="flex flex-col gap-3">
          {reviewJob && (
            <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-small text-amber-800">
              Revise os dados extraídos antes de salvar. O PDF original ficará vinculado ao registro.
            </div>
          )}
          {reviewJob && reviewGroupMatch && (
            <div className="rounded-md border border-blue-200 bg-blue-50 p-3 text-small text-blue-800">
              Isto pode ser outra apresentação de <strong>{reviewGroupMatch.group_key || reviewGroupMatch.name}</strong>. Revise manualmente; nenhuma fusão será feita automaticamente.
            </div>
          )}

          <Input
            label="Nome"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />

          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Categoria"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              options={[
                ...categories.map((category) => ({ value: category, label: category })),
                { value: '__new', label: '+ Nova categoria' },
              ]}
            />
            {form.category === '__new' && (
              <Input
                label="Nova categoria"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
              />
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {FIELD_CONFIG.filter((field) => !field.textarea).map((field) => (
              <Input
                key={field.key}
                label={field.label}
                value={form[field.key]}
                onChange={(e) => setForm({ ...form, [field.key]: e.target.value })}
              />
            ))}
          </div>

          {FIELD_CONFIG.filter((field) => field.textarea).map((field) => (
            <Textarea
              key={field.key}
              label={field.label}
              value={form[field.key]}
              onChange={(e) => setForm({ ...form, [field.key]: e.target.value })}
            />
          ))}

          <div className="sticky bottom-0 -mx-4 mt-2 flex justify-end gap-2 border-t border-border bg-surface px-4 py-3">
            <Button type="button" variant="secondary" onClick={() => { void discardForm() }}>Descartar</Button>
            <Button type="button" onClick={() => save.mutate()} loading={save.isPending}>Salvar</Button>
          </div>
        </div>
      </Drawer>

      <Drawer
        open={bulkReviewOpen}
        onClose={() => setBulkReviewOpen(false)}
        title={`Revisar ${selectedReviewJobs.length} PDF${selectedReviewJobs.length === 1 ? '' : 's'} selecionado${selectedReviewJobs.length === 1 ? '' : 's'}`}
        width="w-[920px]"
      >
        <div className="flex flex-col gap-4">
          <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-small text-amber-800">
            Revise e corrija os dados extraídos de cada PDF. Ao confirmar, todos os ativos selecionados serão salvos em lote.
          </div>

          {selectedReviewJobs.map((job) => {
            const jobForm = bulkForms[job.id] ?? job.extracted ?? EMPTY_FORM
            const groupMatch = findGroupMatch(jobForm.name)
            return (
              <section key={job.id} className="rounded-md border border-border bg-background p-4">
                <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <FileText size={16} className="shrink-0 text-text-secondary" />
                      <h3 className="truncate text-h4 font-display">{job.fileName}</h3>
                    </div>
                    <p className="mt-1 text-small text-text-secondary">
                      Extraído como: {job.extracted?.name || 'Sem nome identificado'}
                    </p>
                    {groupMatch && (
                      <p className="mt-1 rounded-md border border-blue-200 bg-blue-50 p-2 text-small text-blue-800">
                        Isto pode ser outra apresentação de <strong>{groupMatch.group_key || groupMatch.name}</strong>. Nenhuma fusão automática será feita.
                      </p>
                    )}
                  </div>
                  <Button variant="ghost" className="px-3 py-1.5 text-small" onClick={() => removeFromBulkReview(job.id)}>
                    Remover da seleção
                  </Button>
                </div>

                <div className="flex flex-col gap-3">
                  <Input
                    label="Nome"
                    value={jobForm.name}
                    onChange={(e) => updateBulkForm(job.id, { name: e.target.value })}
                  />

                  <div className="grid gap-3 sm:grid-cols-2">
                    <Select
                      label="Categoria"
                      value={jobForm.category}
                      onChange={(e) => updateBulkForm(job.id, { category: e.target.value })}
                      options={[
                        ...categories.map((category) => ({ value: category, label: category })),
                        { value: '__new', label: '+ Nova categoria' },
                      ]}
                    />
                    {jobForm.category === '__new' && (
                      <Input
                        label="Nova categoria"
                        value={bulkNewCategories[job.id] ?? ''}
                        onChange={(e) => setBulkNewCategories((current) => ({ ...current, [job.id]: e.target.value }))}
                      />
                    )}
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    {FIELD_CONFIG.filter((field) => !field.textarea).map((field) => (
                      <Input
                        key={field.key}
                        label={field.label}
                        value={jobForm[field.key]}
                        onChange={(e) => updateBulkForm(job.id, { [field.key]: e.target.value })}
                      />
                    ))}
                  </div>

                  {FIELD_CONFIG.filter((field) => field.textarea).map((field) => (
                    <Textarea
                      key={field.key}
                      label={field.label}
                      value={jobForm[field.key]}
                      onChange={(e) => updateBulkForm(job.id, { [field.key]: e.target.value })}
                    />
                  ))}
                </div>
              </section>
            )
          })}

          <div className="sticky bottom-0 -mx-4 mt-2 flex flex-col gap-2 border-t border-border bg-surface px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-small text-text-secondary">
              {selectedReviewJobs.length} PDF{selectedReviewJobs.length === 1 ? '' : 's'} pronto{selectedReviewJobs.length === 1 ? '' : 's'} para salvar
            </span>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setBulkReviewOpen(false)}>Cancelar</Button>
              <Button type="button" onClick={() => saveBulk.mutate()} loading={saveBulk.isPending}>
                Salvar em lote
              </Button>
            </div>
          </div>
        </div>
      </Drawer>

      <ConfirmModal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && remove.mutate(deleteTarget)}
        message="Tem certeza que deseja excluir este ativo? O PDF vinculado também será removido do Storage."
        loading={remove.isPending}
      />
    </div>
  )
}
