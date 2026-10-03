import { useState, FormEvent } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Leaf } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import { Input } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'

export default function Login() {
  const { signIn } = useAuth()
  const navigate = useNavigate()
  const location = useLocation() as { state?: { from?: { pathname?: string } } }
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const { data: logoUrl } = useQuery({
    queryKey: ['app_settings_logo'],
    queryFn: async () => {
      const { data } = await supabase.from('app_settings').select('value').eq('key', 'logo_url').maybeSingle()
      return (data?.value as string) ?? ''
    },
  })

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    const { error } = await signIn(email, password)
    setLoading(false)
    if (error) setError('Credenciais inválidas. Verifique e tente novamente.')
    else navigate(location.state?.from?.pathname ?? '/dashboard', { replace: true })
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <form onSubmit={onSubmit} className="w-full max-w-sm rounded-lg border border-border bg-surface p-6 shadow-sm flex flex-col gap-3">
        <div className="flex flex-col items-center gap-1 mb-2">
          {logoUrl ? (
            <img src={logoUrl} alt="Logo" className="h-16 max-w-[12rem] object-contain mb-1" />
          ) : (
            <Leaf size={28} className="text-primary" />
          )}
          <h1 className="text-h3 font-display">Método Energia Vital</h1>
          <p className="text-small text-text-secondary">Painel Administrativo</p>
        </div>
        <Input label="E-mail" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="seu@email.com" />
        <Input label="Senha" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required placeholder="••••••••" />
        {error && <p className="text-small text-red-600">{error}</p>}
        <Button type="submit" loading={loading} className="w-full">Entrar</Button>
      </form>
    </div>
  )
}
