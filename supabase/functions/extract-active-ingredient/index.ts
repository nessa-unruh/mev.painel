// @ts-expect-error Supabase Edge Functions resolve imports HTTPS em runtime Deno.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3'

declare const Deno: {
  env: {
    get(key: string): string | undefined
  }
  serve(handler: (req: Request) => Response | Promise<Response>): void
}

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, apikey, x-client-info',
}

const TECHNICAL_RULES = `Regras dos campos técnicos:
- Campo ausente: "" (texto) ou null (número). Nunca invente nem complete.
- Números com ponto decimal. concentration_value é a quantidade por ml.
  Ex.: "Cada ml contém 2 mg" -> 2 e "mg/ml"; "10 mg/3 ml" -> calcule 10/3.
- bula_dose_text: cite as frases da bula que mencionam dose, indicando a seção de origem.
- bula_starting_dose_*: apenas se houver dose inicial explícita.`

const TECHNICAL_EXTRACTION_PROMPT = `Você extrai dados técnicos de bulas e fichas técnicas de ativos (injetáveis e orais).
Leia o documento INTEIRO: informações de dose podem estar em qualquer seção (por exemplo,
"recomenda-se iniciar com 4 mg" pode aparecer em "Reações adversas").

Retorne SOMENTE JSON válido, sem texto antes ou depois:
{
  "concentration_value": null,
  "concentration_unit": "",
  "volume_ml": null,
  "units_per_pack": null,
  "bula_dose_text": "",
  "bula_starting_dose_value": null,
  "bula_starting_dose_unit": ""
}

${TECHNICAL_RULES}`

const EXTRACTION_PROMPT = `Você é um assistente de extração de dados técnicos de bulas farmacêuticas/fichas técnicas
de ativos (fitoterápicos, ortomoleculares, vitaminas, minerais, aminoácidos, florais).

Leia o documento INTEIRO: informações de dose podem estar em qualquer seção.
A partir do texto extraído de um PDF de bula, extraia as informações e retorne SOMENTE um
JSON válido no seguinte formato, sem texto antes ou depois:

{
  "name": "string — transcreva exatamente o título completo do ativo como aparece no PDF, preservando acentos, parênteses, concentração e volume quando fizerem parte do título",
  "category": "string (fitoterápico, ortomolecular, vitamina, mineral, aminoácido, floral, probiótico ou outro)",
  "pharmaceutical_form": "string",
  "presentation": "string",
  "concentration": "string — extraia somente a concentração/dosagem técnica, quando identificada",
  "administration_route": "string",
  "composition": "string",
  "ph": "string",
  "appearance": "string",
  "indications": "string",
  "mechanism_of_action": "string",
  "contraindications": "string",
  "adverse_reactions": "string",
  "dosage_and_administration": "string",
  "drug_interactions": "string",
  "storage": "string",
  "shelf_life": "string",
  "manufacturer": "string",
  "bibliographic_references": "string",
  "concentration_value": null,
  "concentration_unit": "",
  "volume_ml": null,
  "units_per_pack": null,
  "bula_dose_text": "",
  "bula_starting_dose_value": null,
  "bula_starting_dose_unit": ""
}

Exemplo: se o título do documento for "ÁCIDO ALFA LIPÓICO (100mg – 4 ml)", o campo "name"
deve ser exatamente "ÁCIDO ALFA LIPÓICO (100mg – 4 ml)", sem remover a concentração/volume.

${TECHNICAL_RULES}

Se alguma informação textual não estiver presente no texto, retorne o campo como string vazia "".
Não invente ou complete informações que não estejam explicitamente no documento — precisão
é crítica, pois esses dados serão usados para decisões clínicas.`

function decodeJwtRole(token: string): string | null {
  try {
    const parts = token.split('.')
    if (parts.length < 2) return null
    const payload = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = payload.padEnd(payload.length + (4 - (payload.length % 4)) % 4, '=')
    const obj = JSON.parse(atob(padded))
    return obj.role ?? null
  } catch {
    return null
  }
}

function getServiceKey(): string | undefined {
  const secretKeysRaw = Deno.env.get('SUPABASE_SECRET_KEYS')
  if (secretKeysRaw) {
    try {
      const keys = JSON.parse(secretKeysRaw)
      for (const value of Object.values(keys)) {
        if (typeof value === 'string' && decodeJwtRole(value) === 'service_role') return value
      }
    } catch {
      // ignore
    }
  }

  const direct = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (direct && decodeJwtRole(direct) === 'service_role') return direct
  const custom = Deno.env.get('SERVICE_ROLE_KEY')
  if (custom && decodeJwtRole(custom) === 'service_role') return custom
  return undefined
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...corsHeaders },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405)

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const serviceKey = getServiceKey()
    if (!supabaseUrl || !serviceKey) {
      return jsonResponse({ error: 'Configuração do servidor incompleta. Verifique as secrets.' }, 500)
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })

    const authHeader = req.headers.get('Authorization')
    if (!authHeader) return jsonResponse({ error: 'Não autorizado' }, 401)

    const token = authHeader.replace('Bearer ', '')
    const { data: { user }, error: userError } = await supabaseAdmin.auth.getUser(token)
    if (userError || !user) return jsonResponse({ error: 'Não autorizado' }, 401)

    const { data: profile, error: profileError } = await supabaseAdmin
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle()

    if (profileError) {
      return jsonResponse({ error: 'Erro ao buscar perfil do admin', detail: profileError.message }, 500)
    }
    if (!profile || !['admin', 'superadmin'].includes(profile.role ?? '')) {
      return jsonResponse({ error: 'Apenas administradores podem extrair ativos' }, 403)
    }

    const body = await req.json().catch(() => null)
    const text = typeof body?.text === 'string' ? body.text.trim() : ''
    const prompt = body?.mode === 'technical' ? TECHNICAL_EXTRACTION_PROMPT : EXTRACTION_PROMPT
    if (!text) return jsonResponse({ error: 'Texto do PDF é obrigatório' }, 400)

    let apiKey = Deno.env.get('OPENAI_API_KEY')

    if (!apiKey) {
      const { data: setting, error: settingError } = await supabaseAdmin
        .from('app_settings')
        .select('value')
        .eq('key', 'openai')
        .maybeSingle()

      if (settingError) {
        return jsonResponse({ error: 'Erro ao buscar configuração OpenAI', detail: settingError.message }, 500)
      }

      const value = setting?.value
      apiKey = typeof value === 'string' ? value : value?.api_key
    }

    if (!apiKey) {
      return jsonResponse({ error: 'Chave OpenAI não configurada. Defina a secret OPENAI_API_KEY ou app_settings.openai.' }, 400)
    }

    const model = Deno.env.get('OPENAI_MODEL') ?? 'gpt-4o-mini'
    const aiResponse = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: prompt },
          { role: 'user', content: text.slice(0, 100000) },
        ],
      }),
    })

    const aiData = await aiResponse.json().catch(() => null)
    if (!aiResponse.ok) {
      return jsonResponse({ error: aiData?.error?.message ?? 'Erro na API da OpenAI' }, aiResponse.status)
    }

    const content = aiData?.choices?.[0]?.message?.content
    if (!content) return jsonResponse({ error: 'A OpenAI não retornou conteúdo' }, 502)

    try {
      return jsonResponse(JSON.parse(content))
    } catch {
      return jsonResponse({ error: 'A OpenAI retornou um JSON inválido', content }, 502)
    }
  } catch (e: any) {
    return jsonResponse({ error: e?.message ?? 'Erro interno' }, 500)
  }
})
