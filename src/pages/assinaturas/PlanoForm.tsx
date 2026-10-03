import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Trash2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { fmtCurrency } from '@/lib/format'
import { logActivity } from '@/lib/activityLog'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { Input, Textarea } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Checkbox } from '@/components/ui/Checkbox'
import { Button } from '@/components/ui/Button'
import { FileUpload } from '@/components/ui/FileUpload'
import { useToast } from '@/components/ui/Toast'
import type { Plan, PlanFeature } from '@/types'

const FEATURES = [
  { key: 'artigos', label: 'Artigos' },
  { key: 'cards', label: 'Cards (Biblioteca)' },
  { key: 'avaliacao_ia', label: 'Avaliação por IA' },
  { key: 'comunidade', label: 'Comunidade' },
  { key: 'suporte_prioritario', label: 'Suporte prioritário' },
]

interface PlanFeatureForm extends PlanFeature {
  id: string
}

function slugifyFeatureKey(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || `item_${crypto.randomUUID().slice(0, 8)}`
}

function featureLabelFromKey(key: string) {
  return FEATURES.find((feature) => feature.key === key)?.label
    ?? key.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function defaultFeatureItems(): PlanFeatureForm[] {
  return FEATURES.map((feature) => ({
    id: feature.key,
    key: feature.key,
    label: feature.label,
    enabled: false,
  }))
}

function featuresFromPlan(plan: Plan): PlanFeatureForm[] {
  const items: PlanFeatureForm[] = []
  const keys = new Set<string>()

  if (Array.isArray(plan.features)) {
    plan.features.forEach((feature, index) => {
      if (typeof feature === 'string') {
        const key = slugifyFeatureKey(feature)
        items.push({ id: `${key}-${index}`, key, label: feature, enabled: true })
        keys.add(key)
        return
      }

      if (!feature || typeof feature !== 'object') return
      const raw = feature as Partial<PlanFeature>
      const label = raw.label?.trim() || featureLabelFromKey(raw.key ?? '')
      const key = raw.key?.trim() || slugifyFeatureKey(label)
      items.push({ id: `${key}-${index}`, key, label, enabled: raw.enabled !== false })
      keys.add(key)
    })
  }

  Object.entries(plan.permissions ?? {}).forEach(([key, enabled]) => {
    if (keys.has(key)) return
    items.push({
      id: key,
      key,
      label: featureLabelFromKey(key),
      enabled: !!enabled,
    })
    keys.add(key)
  })

  if (items.length === 0) return defaultFeatureItems()
  return items
}

const BILLING_OPTIONS = [
  { value: 'monthly', label: 'Mensal' },
  { value: 'annual', label: 'Anual' },
]

const ANNUAL_PRICING_OPTIONS = [
  { value: 'fixed', label: 'Valor anual' },
  { value: 'discount', label: 'Percentual de desconto' },
]

function parseDecimal(value: string) {
  const normalized = value.trim().replace(/\s/g, '')
  const parsed = Number(normalized.includes(',') ? normalized.replace(/\./g, '').replace(',', '.') : normalized)
  return Number.isFinite(parsed) ? parsed : 0
}

function centsToInput(cents: number) {
  return (cents / 100).toFixed(2).replace('.', ',')
}

const EMPTY = {
  name: '',
  slug: '',
  description: '',
  image_url: '',
  price: '',
  billing_period: 'monthly',
  annual_enabled: false,
  annual_pricing_mode: 'fixed',
  annual_price: '',
  annual_discount_percent: '',
  active: true,
  features: defaultFeatureItems(),
}

export default function PlanoForm() {
  const { id } = useParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { toast } = useToast()
  const isNew = !id
  const [form, setForm] = useState({ ...EMPTY, features: defaultFeatureItems() })
  const [newFeature, setNewFeature] = useState('')
  const [saving, setSaving] = useState(false)

  const { data: plan } = useQuery({
    queryKey: ['plan', id],
    enabled: !isNew,
    queryFn: async () => {
      const { data } = await supabase.from('plans').select('*').eq('id', id!).single()
      return data as Plan | null
    },
  })

  useEffect(() => {
    if (plan) {
      setForm({
        name: plan.name,
        slug: plan.slug,
        description: plan.description ?? '',
        image_url: plan.image_url ?? '',
        price: centsToInput(plan.price_cents),
        billing_period: plan.billing_period,
        annual_enabled: !!plan.annual_enabled,
        annual_pricing_mode: plan.annual_pricing_mode === 'discount' ? 'discount' : 'fixed',
        annual_price: plan.annual_price_cents != null ? centsToInput(plan.annual_price_cents) : '',
        annual_discount_percent: plan.annual_discount_percent != null ? String(plan.annual_discount_percent).replace('.', ',') : '',
        active: plan.active,
        features: featuresFromPlan(plan),
      })
    }
  }, [plan])

  function updateFeature(id: string, patch: Partial<PlanFeatureForm>) {
    setForm((current) => ({
      ...current,
      features: current.features.map((feature) => (
        feature.id === id ? { ...feature, ...patch } : feature
      )),
    }))
  }

  function removeFeature(id: string) {
    setForm((current) => ({
      ...current,
      features: current.features.filter((feature) => feature.id !== id),
    }))
  }

  function addFeature() {
    const label = newFeature.trim()
    if (!label) return

    const baseKey = slugifyFeatureKey(label)
    let key = baseKey
    let suffix = 2
    while (form.features.some((feature) => feature.key === key)) {
      key = `${baseKey}_${suffix}`
      suffix += 1
    }

    setForm((current) => ({
      ...current,
      features: [...current.features, { id: crypto.randomUUID(), key, label, enabled: true }],
    }))
    setNewFeature('')
  }

  async function save() {
    setSaving(true)
    const price_cents = Math.round(parseDecimal(form.price) * 100)
    const annualDiscount = parseDecimal(form.annual_discount_percent)
    const annualPriceCents = !form.annual_enabled
      ? null
      : form.annual_pricing_mode === 'discount'
        ? Math.max(0, Math.round(price_cents * 12 * (1 - annualDiscount / 100)))
        : Math.round(parseDecimal(form.annual_price) * 100)

    if (form.annual_enabled && form.annual_pricing_mode === 'discount' && (annualDiscount < 0 || annualDiscount > 100)) {
      setSaving(false)
      toast('error', 'Informe um desconto anual entre 0% e 100%')
      return
    }

    if (form.annual_enabled && form.annual_pricing_mode === 'fixed' && (annualPriceCents ?? 0) <= 0) {
      setSaving(false)
      toast('error', 'Informe o valor da assinatura anual')
      return
    }

    const features = form.features
      .map((feature, index) => ({
        key: feature.key.trim() || slugifyFeatureKey(feature.label || `item_${index + 1}`),
        label: feature.label.trim(),
        enabled: feature.enabled,
      }))
      .filter((feature) => feature.label)
    const permissions = Object.fromEntries(features.map((feature) => [feature.key, feature.enabled]))

    const payload = {
      name: form.name,
      slug: form.slug || form.name.toLowerCase().replace(/\s+/g, '-'),
      description: form.description || null,
      image_url: form.image_url || null,
      price_cents,
      billing_period: form.billing_period,
      annual_enabled: form.annual_enabled,
      annual_pricing_mode: form.annual_enabled ? form.annual_pricing_mode : null,
      annual_price_cents: annualPriceCents,
      annual_discount_percent: form.annual_enabled && form.annual_pricing_mode === 'discount' ? annualDiscount : null,
      active: form.active,
      permissions,
      features,
      updated_at: new Date().toISOString(),
    }

    const result = isNew
      ? await supabase.from('plans').insert(payload).select('id').single()
      : await supabase.from('plans').update(payload).eq('id', id!).select('id').single()

    setSaving(false)

    if (result.error) {
      toast('error', `Erro: ${result.error.message}`)
      return
    }

    await logActivity('plans', result.data?.id ?? id ?? null, isNew ? 'create' : 'update', { name: form.name })
    toast('success', 'Plano salvo')
    qc.invalidateQueries({ queryKey: ['plans'] })
    navigate('/assinaturas/planos')
  }

  const priceCents = Math.round(parseDecimal(form.price) * 100)
  const annualDiscount = parseDecimal(form.annual_discount_percent)
  const annualPriceCents = !form.annual_enabled
    ? null
    : form.annual_pricing_mode === 'discount'
      ? Math.max(0, Math.round(priceCents * 12 * (1 - annualDiscount / 100)))
      : Math.round(parseDecimal(form.annual_price) * 100)
  const annualInstallmentCents = annualPriceCents == null ? null : Math.round(annualPriceCents / 12)
  const annualEffectiveDiscount = form.annual_enabled && annualPriceCents != null && priceCents > 0
    ? Math.max(0, 100 - (annualPriceCents / (priceCents * 12)) * 100)
    : null

  const title = isNew ? 'Novo plano' : 'Editar plano'

  return (
    <div className="flex flex-col gap-3 max-w-3xl">
      <Breadcrumb
        items={[
          { label: 'Assinaturas', to: '/assinaturas' },
          { label: 'Planos', to: '/assinaturas/planos' },
          { label: title },
        ]}
      />
      <h1 className="text-h2 font-display">{title}</h1>

      <div className="rounded-md border border-border bg-surface p-4 shadow-xs flex flex-col gap-4">
        <Input
          label="Nome"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
        />
        <Input
          label="Slug"
          placeholder="gerado automaticamente se vazio"
          value={form.slug}
          onChange={(e) => setForm({ ...form, slug: e.target.value })}
        />
        <Textarea
          label="Descrição"
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
        />

        <FileUpload
          bucket="platform-assets"
          label="Imagem do plano"
          value={form.image_url || null}
          onUploaded={(url) => setForm({ ...form, image_url: url })}
        />

        <div className="grid grid-cols-3 gap-3">
          <Input
            label="Preço (R$)"
            placeholder="29,90"
            value={form.price}
            onChange={(e) => setForm({ ...form, price: e.target.value })}
          />
          <Select
            label="Periodicidade"
            value={form.billing_period}
            onChange={(e) => setForm({ ...form, billing_period: e.target.value })}
            options={BILLING_OPTIONS}
          />
          <Select
            label="Status"
            value={String(form.active)}
            onChange={(e) => setForm({ ...form, active: e.target.value === 'true' })}
            options={[
              { value: 'true', label: 'Ativo' },
              { value: 'false', label: 'Inativo' },
            ]}
          />
        </div>

        <div className="flex flex-col gap-3 rounded-md border border-border bg-background p-3">
          <Checkbox
            label="Oferecer assinatura anual"
            checked={form.annual_enabled}
            onChange={(e) => setForm({ ...form, annual_enabled: e.target.checked })}
          />

          {form.annual_enabled && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <Select
                  label="Definir valor anual por"
                  value={form.annual_pricing_mode}
                  onChange={(e) => setForm({ ...form, annual_pricing_mode: e.target.value })}
                  options={ANNUAL_PRICING_OPTIONS}
                />
                {form.annual_pricing_mode === 'fixed' ? (
                  <Input
                    label="Valor anual (R$)"
                    placeholder="299,00"
                    value={form.annual_price}
                    onChange={(e) => setForm({ ...form, annual_price: e.target.value })}
                  />
                ) : (
                  <Input
                    label="Desconto anual (%)"
                    placeholder="10"
                    value={form.annual_discount_percent}
                    onChange={(e) => setForm({ ...form, annual_discount_percent: e.target.value })}
                  />
                )}
              </div>

              <div className="grid gap-3 rounded-md border border-border bg-surface p-3 sm:grid-cols-3">
                <div>
                  <span className="block text-small text-text-secondary">Valor anual</span>
                  <strong className="text-body text-text-primary">
                    {annualPriceCents == null ? '—' : fmtCurrency(annualPriceCents)}
                  </strong>
                </div>
                <div>
                  <span className="block text-small text-text-secondary">Em 12x</span>
                  <strong className="text-body text-text-primary">
                    {annualInstallmentCents == null ? '—' : fmtCurrency(annualInstallmentCents)}
                  </strong>
                </div>
                <div>
                  <span className="block text-small text-text-secondary">Desconto</span>
                  <strong className="text-body text-text-primary">
                    {annualEffectiveDiscount == null ? '—' : `${annualEffectiveDiscount.toFixed(1).replace('.', ',')}%`}
                  </strong>
                </div>
              </div>
            </>
          )}
        </div>

        <div className="flex flex-col gap-3">
          <div>
            <span className="text-small font-medium text-text-primary">Itens do plano</span>
            <p className="text-caption text-text-secondary">
              Edite os itens exibidos no plano e adicione itens customizados.
            </p>
          </div>

          <div className="flex flex-col gap-2">
            {form.features.map((feature) => (
              <div key={feature.id} className="grid gap-2 rounded-md border border-border bg-background p-2 sm:grid-cols-[auto_1fr_auto] sm:items-center">
                <Checkbox
                  checked={feature.enabled}
                  onChange={(e) => updateFeature(feature.id, { enabled: e.target.checked })}
                />
                <Input
                  value={feature.label}
                  onChange={(e) => updateFeature(feature.id, { label: e.target.value })}
                  placeholder="Nome do item"
                />
                <Button
                  type="button"
                  variant="ghost"
                  className="px-2 py-1.5 text-red-600"
                  onClick={() => removeFeature(feature.id)}
                  title="Remover item"
                >
                  <Trash2 size={16} />
                </Button>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              placeholder="Novo item do plano"
              value={newFeature}
              onChange={(e) => setNewFeature(e.target.value)}
            />
            <Button
              type="button"
              variant="secondary"
              iconLeft={<Plus size={16} />}
              onClick={addFeature}
              disabled={!newFeature.trim()}
            >
              Adicionar item
            </Button>
          </div>
        </div>
      </div>

      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={() => navigate('/assinaturas/planos')}>
          Cancelar
        </Button>
        <Button onClick={save} loading={saving} disabled={!form.name}>
          Salvar
        </Button>
      </div>
    </div>
  )
}
