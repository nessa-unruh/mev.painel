export type Role = 'admin' | 'superadmin' | 'user' | string
export type TipStatus = 'draft' | 'published' | 'inactive'
export type LeadStage = 'lead' | 'interesse' | 'assinante' | 'reativacao'

export interface Profile {
  id: string
  full_name: string | null
  avatar_url: string | null
  created_at: string
  birth_date: string | null
  gender: string | null
  bio: string | null
  interests: string[] | null
  phone: string | null
  role: Role
  status: string | null
  email: string | null
  notification_prefs: Record<string, unknown> | null
  cpf: string | null
  address_street: string | null
  address_city: string | null
  address_state: string | null
  address_zip: string | null
  notes: string | null
  updated_at: string | null
}

export interface Subscription {
  id: string
  user_id: string
  status: string
  plan: string | null
  store: string | null
  expires_at: string | null
  updated_at: string | null
  plan_id: string | null
  auto_renew: boolean | null
  created_at: string
}

export interface PlanFeature {
  key: string
  label: string
  enabled: boolean
}

export interface Plan {
  id: string
  name: string
  slug: string
  description: string | null
  image_url: string | null
  price_cents: number
  billing_period: string
  annual_enabled: boolean | null
  annual_pricing_mode: 'fixed' | 'discount' | string | null
  annual_price_cents: number | null
  annual_discount_percent: number | null
  permissions: Record<string, boolean> | null
  features: PlanFeature[] | null
  active: boolean
  created_at: string
  updated_at: string | null
}

export interface Payment {
  id: string
  user_id: string | null
  subscription_id: string | null
  amount_cents: number
  currency: string
  status: string
  payment_method: string | null
  store: string | null
  external_reference: string | null
  paid_at: string | null
  created_at: string
}

export interface Tip {
  id: string
  title: string
  body: string | null
  image_url: string | null
  published: boolean
  status: TipStatus
  author_id: string | null
  author_name: string | null
  category: string | null
  title_color: 'light' | 'dark' | null
  title_alignment: 'left' | 'right' | null
  reading_time_minutes: number | null
  featured: boolean
  created_at: string
  updated_at: string | null
}

export interface Asset {
  id: string
  name: string
  category: string | null
  description: string | null
  image_url: string | null
  card_image_url: string | null
  status: string | null
  featured: boolean
  sort_order: number | null
  slides: { image_url: string; sort_order: number }[] | null
  created_at: string
  updated_at: string | null
}

export interface Product {
  id: string
  name: string
  banner_url: string | null
  product_image_url: string | null
  slides: { image_url: string; sort_order: number }[] | null
  external_url: string | null
  active: boolean
  sort_order: number | null
  position: string | null
  starts_at: string | null
  ends_at: string | null
  created_by: string | null
  created_at: string
  updated_at: string | null
}

export interface CrmLead {
  id: string
  name: string
  email: string | null
  phone: string | null
  source: string | null
  stage: LeadStage
  user_id: string | null
  owner_id: string | null
  notes: string | null
  created_at: string
  updated_at: string | null
}

export interface CrmActivity {
  id: string
  lead_id: string
  type: string
  description: string | null
  created_by: string | null
  created_at: string
}

export interface EmailLog {
  id: string
  user_id: string | null
  type: string | null
  recipient: string | null
  status: string | null
  provider_id: string | null
  error_message: string | null
  sent_at: string | null
}

export interface WhatsappLog {
  id: string
  user_id: string | null
  phone: string | null
  message: string | null
  type: string | null
  status: string | null
  provider_id: string | null
  error_message: string | null
  sent_at: string | null
}

export interface AppSetting {
  key: string
  value: unknown
  updated_at: string | null
  updated_by: string | null
}

export interface AutomationRule {
  id: string
  name: string
  channel: 'email' | 'whatsapp'
  automation_key: string
  trigger_description: string | null
  subject: string | null
  body_template: string | null
  send_after: string | null
  active: boolean
  created_at: string
  updated_at: string | null
}

export interface ActivityLogEntry {
  id: string
  actor_id: string | null
  entity_type: string | null
  entity_id: string | null
  action: string
  metadata: Record<string, unknown> | null
  created_at: string
}

export interface Assessment {
  id: string
  user_id: string
  photo_url: string | null
  ai_response: Record<string, unknown> | null
  disclaimer_ack: boolean
  created_at: string
}

export interface Post {
  id: string
  user_id: string
  content: string
  image_url: string | null
  created_at: string
}

export interface Comment {
  id: string
  post_id: string
  user_id: string
  content: string
  created_at: string
}

export interface Like {
  post_id: string
  user_id: string
}

export interface UserEvent {
  id: string
  user_id: string
  event_type: 'login' | 'screen_view' | 'tip_read' | 'session_time'
  metadata: Record<string, unknown>
  created_at: string
}

export interface ActiveIngredient {
  id: string
  name: string
  category: string | null
  pharmaceutical_form: string | null
  presentation: string | null
  concentration: string | null
  administration_route: string | null
  composition: string | null
  ph: string | null
  appearance: string | null
  indications: string | null
  mechanism_of_action: string | null
  contraindications: string | null
  adverse_reactions: string | null
  dosage_and_administration: string | null
  drug_interactions: string | null
  storage: string | null
  shelf_life: string | null
  manufacturer: string | null
  bibliographic_references: string | null
  source_pdf_url: string | null
  group_key: string | null
  concentration_value: number | null
  concentration_unit: string | null
  volume_ml: number | null
  units_per_pack: number | null
  bula_dose_text: string | null
  bula_starting_dose_value: number | null
  bula_starting_dose_unit: string | null
  created_at: string
  updated_at: string | null
}

export interface AiSetting {
  key: string
  value: string
  updated_at: string | null
}
