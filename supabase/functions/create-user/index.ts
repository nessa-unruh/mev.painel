import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
}

function decodeJwtRole(token: string): string | null {
  try {
    const parts = token.split('.')
    if (parts.length < 2) return null
    const payload = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = payload.padEnd(payload.length + (4 - (payload.length % 4)) % 4, '=')
    const json = atob(padded)
    const obj = JSON.parse(json)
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
      for (const v of Object.values(keys)) {
        if (typeof v === 'string' && decodeJwtRole(v) === 'service_role') return v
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
    const { data: { user }, error: getUserError } = await supabaseAdmin.auth.getUser(token)
    if (getUserError || !user) return jsonResponse({ error: 'Não autorizado' }, 401)

    const { data: profile, error: profileError } = await supabaseAdmin.from('profiles').select('role').eq('id', user.id).maybeSingle()
    if (profileError) {
      return jsonResponse({ error: 'Erro ao buscar perfil do admin', detail: profileError.message }, 500)
    }
    if (!profile) {
      return jsonResponse({ error: 'Perfil do admin não encontrado' }, 403)
    }
    if (!['admin', 'superadmin'].includes(profile.role ?? '')) {
      return jsonResponse({ error: `Apenas administradores (role atual: ${profile.role})` }, 403)
    }

    const body = await req.json()
    const { full_name, email, phone, birth_date, gender, status, role, password, generate_password } = body

    if (!full_name || !email) {
      return jsonResponse({ error: 'Nome e e-mail são obrigatórios' }, 400)
    }

    const newRole = ['user', 'admin', 'superadmin'].includes(role) ? role : 'user'

    const finalPassword = generate_password ? generateTempPassword() : password
    if (!finalPassword || finalPassword.length < 8) {
      return jsonResponse({ error: 'A senha deve ter no mínimo 8 caracteres' }, 400)
    }

    const { data: userData, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password: finalPassword,
      email_confirm: true,
      user_metadata: { full_name, must_change_password: !!generate_password },
    })

    if (createError) {
      const msg = createError.message.toLowerCase()
      if (msg.includes('already') || msg.includes('duplicate') || msg.includes('unique')) {
        return jsonResponse({ error: 'E-mail já cadastrado' }, 409)
      }
      return jsonResponse({ error: createError.message }, 400)
    }

    if (!userData?.user) {
      return jsonResponse({ error: 'Erro ao criar usuário' }, 500)
    }

    const { error: insertError } = await supabaseAdmin.from('profiles').upsert({
      id: userData.user.id,
      email,
      full_name,
      phone: phone ?? null,
      birth_date: birth_date ?? null,
      gender: gender ?? null,
      status: status ?? 'active',
      role: newRole,
    }, { onConflict: 'id' })

    if (insertError) {
      return jsonResponse({ error: insertError.message }, 500)
    }

    return jsonResponse({ id: userData.user.id })
  } catch (e: any) {
    return jsonResponse({ error: e?.message ?? 'Erro interno' }, 500)
  }
})

function generateTempPassword(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%&*'
  let pwd = ''
  for (let i = 0; i < 12; i++) {
    pwd += chars.charAt(Math.floor(Math.random() * chars.length))
  }
  return pwd
}
