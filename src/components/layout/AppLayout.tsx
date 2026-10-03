import { useEffect, useState } from 'react'
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom'
import {
  LayoutDashboard, FileText, Users, HeartHandshake, CreditCard,
  Wallet, Zap, Settings, ChevronDown, ChevronRight, LogOut, Leaf,
} from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { useAuth } from '@/hooks/useAuth'
import { useAdminPushNotifications } from '@/hooks/useAdminPushNotifications'
import { supabase } from '@/lib/supabase'

interface NavItem {
  label: string
  to?: string
  icon?: React.ElementType
  children?: { label: string; to: string }[]
}

const NAV: NavItem[] = [
  { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
  {
    label: 'Conteúdos', icon: FileText,
    children: [
      { label: 'Artigos', to: '/conteudos/artigos' },
      { label: 'Cards', to: '/conteudos/cards' },
      { label: 'Produtos', to: '/conteudos/produtos' },
      { label: 'Ativos disponíveis para IA', to: '/conteudos/ativos-ia' },
    ],
  },
  { label: 'Usuários', to: '/usuarios', icon: Users },
  { label: 'CRM', to: '/crm', icon: HeartHandshake },
  {
    label: 'Assinaturas', icon: CreditCard,
    children: [
      { label: 'Assinaturas', to: '/assinaturas' },
      { label: 'Planos', to: '/assinaturas/planos' },
    ],
  },
  { label: 'Financeiro', to: '/financeiro', icon: Wallet },
  { label: 'Automações', to: '/automacoes', icon: Zap },
  {
    label: 'Configurações', icon: Settings,
    children: [
      { label: 'Geral', to: '/configuracoes' },
      { label: 'Perfil', to: '/configuracoes/perfil' },
      { label: 'Notificações', to: '/configuracoes/notificacoes' },
      { label: 'Permissões', to: '/configuracoes/permissoes' },
      { label: 'Regras do método', to: '/configuracoes/regras-metodo' },
    ],
  },
]

export function AppLayout() {
  const { profile, signOut } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()

  const { data: branding } = useQuery({
    queryKey: ['app_settings_branding'],
    queryFn: async () => {
      const { data } = await supabase.from('app_settings').select('key, value').in('key', ['logo_url', 'favicon_url'])
      const get = (key: string) => {
        const value = data?.find((item) => item.key === key)?.value
        return typeof value === 'string' ? value : ''
      }
      return { logoUrl: get('logo_url'), faviconUrl: get('favicon_url') }
    },
  })

  const logoUrl = branding?.logoUrl ?? ''
  const faviconUrl = branding?.faviconUrl ?? ''

  useAdminPushNotifications(logoUrl)

  useEffect(() => {
    const fallbackFavicon = `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/public/platform-assets/favicon.png`
    const iconUrl = faviconUrl || fallbackFavicon
    const cacheBustedUrl = `${iconUrl}${iconUrl.includes('?') ? '&' : '?'}v=${Date.now()}`

    const setIcon = (rel: string) => {
      let link = document.querySelector<HTMLLinkElement>(`link[rel='${rel}']`)
      if (!link) {
        link = document.createElement('link')
        link.rel = rel
        document.head.appendChild(link)
      }
      link.type = 'image/png'
      link.href = cacheBustedUrl
    }

    setIcon('icon')
    setIcon('apple-touch-icon')
  }, [faviconUrl])

  const defaultOpen: Record<string, boolean> = {}
  NAV.forEach((item) => {
    if (item.children) {
      defaultOpen[item.label] = item.children.some((c) => pathname.startsWith(c.to))
    }
  })
  const [openMenus, setOpenMenus] = useState<Record<string, boolean>>(defaultOpen)

  return (
    <div className="min-h-screen bg-background">
      <aside className="fixed left-0 top-0 z-30 h-screen w-52 border-r border-border bg-surface flex flex-col">
        <div className="flex items-center gap-2 px-3 py-3 border-b border-border">
          {logoUrl ? (
            <img src={logoUrl} alt="Logo" className="h-10 max-w-[9rem] object-contain" />
          ) : (
            <>
              <Leaf size={20} className="text-primary" />
              <div className="leading-tight">
                <div className="font-display font-semibold text-small text-text-primary">MÉTODO</div>
                <div className="font-display text-caption text-text-secondary">ENERGIA VITAL</div>
              </div>
            </>
          )}
        </div>
        <nav className="flex-1 overflow-y-auto p-2">
          {NAV.map((item) => {
            const isParent = !!item.children
            const parentActive = isParent && item.children!.some((c) => pathname === c.to || pathname.startsWith(c.to + '/'))
            const isOpen = openMenus[item.label]
            return isParent ? (
              <div key={item.label}>
                <button
                  onClick={() => setOpenMenus((m) => ({ ...m, [item.label]: !m[item.label] }))}
                  className={clsx(
                    'flex w-full items-center gap-2 rounded-md px-3 py-2 text-body transition-colors',
                    parentActive ? 'bg-primary text-white' : 'text-text-primary hover:bg-background',
                  )}
                >
                  {item.icon && <item.icon size={16} />}
                  <span className="flex-1 text-left">{item.label}</span>
                  {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                </button>
                {isOpen && (
                  <div className="ml-6 mt-1 flex flex-col">
                    {item.children!.map((c) => (
                      <NavLink
                        key={c.to}
                        to={c.to}
                        className={({ isActive }) =>
                          clsx('rounded-md px-3 py-1.5 text-body', isActive ? 'bg-primary/10 text-primary font-medium' : 'text-text-secondary hover:text-text-primary hover:bg-background/60')
                        }
                      >
                        {c.label}
                      </NavLink>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <NavLink
                key={item.to}
                to={item.to!}
                className={({ isActive }) =>
                  clsx('flex items-center gap-2 rounded-md px-3 py-2 text-body', isActive ? 'bg-primary text-white' : 'text-text-primary hover:bg-background')
                }
              >
                {item.icon && <item.icon size={16} />}
                {item.label}
              </NavLink>
            )
          })}
        </nav>
        <div className="border-t border-border p-2 flex items-center gap-2">
          {profile?.avatar_url ? (
            <img src={profile.avatar_url} className="h-7 w-7 rounded-pill object-cover" />
          ) : (
            <span className="flex h-7 w-7 items-center justify-center rounded-pill bg-primary text-white text-caption font-medium">
              {(profile?.full_name ?? 'A').slice(0, 1).toUpperCase()}
            </span>
          )}
          <div className="flex-1 min-w-0">
            <div className="text-small font-medium truncate">{profile?.full_name ?? 'Admin'}</div>
            <div className="text-caption text-text-secondary">Sair / Login</div>
          </div>
          <button
            title="Sair"
            onClick={async () => { await signOut(); navigate('/login') }}
            className="p-1 rounded-sm hover:bg-border/60 text-text-secondary"
          >
            <LogOut size={16} />
          </button>
        </div>
      </aside>
      <main className="ml-52 min-h-screen overflow-y-auto">
        <div className="mx-auto max-w-container p-4">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
