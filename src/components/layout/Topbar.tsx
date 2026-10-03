import { useState, useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, Inbox, ChevronDown, LogOut, User } from 'lucide-react'
import clsx from 'clsx'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/hooks/useAuth'
import { fmtCurrency } from '@/lib/format'

function useOutside(ref: React.RefObject<HTMLElement>, onClick: () => void) {
  useEffect(() => {
    function handle(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onClick()
    }
    document.addEventListener('mousedown', handle)
    return () => document.removeEventListener('mousedown', handle)
  }, [ref, onClick])
}

export function Topbar() {
  const { profile, signOut } = useAuth()
  const navigate = useNavigate()
  const [userOpen, setUserOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const userRef = useRef<HTMLDivElement>(null)
  const notifRef = useRef<HTMLDivElement>(null)
  useOutside(userRef, () => setUserOpen(false))
  useOutside(notifRef, () => setNotifOpen(false))

  const { data: notifCount = 0 } = useQuery({
    queryKey: ['notif-count'],
    queryFn: async () => {
      const { count } = await supabase
        .from('notifications')
        .select('*', { count: 'exact', head: true })
        .eq('read', false)
      return count ?? 0
    },
  })

  const { data: recentPayments = [] } = useQuery({
    queryKey: ['recent-payments-topbar'],
    queryFn: async () => {
      const { data } = await supabase.from('payments').select('amount_cents, status, created_at').order('created_at', { ascending: false }).limit(5)
      return (data ?? []) as { amount_cents: number; status: string; created_at: string }[]
    },
  })

  const firstName = (profile?.full_name ?? 'Admin').split(' ')[0]

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-end gap-3 border-b border-border bg-surface/95 px-4 backdrop-blur-sm">
      <div className="flex items-center gap-2">
        <div className="relative" ref={notifRef}>
          <button
            onClick={() => setNotifOpen(!notifOpen)}
            className="relative flex h-10 w-10 items-center justify-center rounded-md text-text-secondary hover:bg-background"
          >
            <Bell size={18} />
            {notifCount > 0 && (
              <span className="absolute right-1.5 top-1.5 h-4 w-4 rounded-pill bg-red-500 text-[10px] font-semibold text-white flex items-center justify-center border-2 border-surface">
                {notifCount > 9 ? '9+' : notifCount}
              </span>
            )}
          </button>
          {notifOpen && (
            <div className="absolute right-0 mt-1 w-72 rounded-md border border-border bg-surface shadow-md p-2">
              <p className="text-small font-medium text-text-primary px-2 py-1">Notificações</p>
              <div className="max-h-64 overflow-auto">
                {recentPayments.length === 0 ? (
                  <p className="px-2 py-3 text-small text-text-secondary">Sem notificações recentes</p>
                ) : (
                  recentPayments.map((p, i) => (
                    <div key={i} className="flex items-center gap-2 rounded-sm px-2 py-2 text-body hover:bg-background">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-pill bg-primary/10 text-primary">
                        <Inbox size={12} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-small">{p.status === 'paid' || p.status === 'succeeded' ? 'Pagamento recebido' : 'Pagamento atualizado'}</p>
                        <p className="text-caption text-text-secondary">{fmtCurrency(p.amount_cents)} · {p.created_at ? new Date(p.created_at).toLocaleDateString('pt-BR') : '—'}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <button className="flex h-10 w-10 items-center justify-center rounded-md text-text-secondary hover:bg-background" title="Mensagens (em breve)">
          <Inbox size={18} />
        </button>

        <div className="relative" ref={userRef}>
          <button
            onClick={() => setUserOpen(!userOpen)}
            className="flex items-center gap-2 rounded-md border border-border bg-background px-2 py-1.5 hover:bg-background/80"
          >
            {profile?.avatar_url ? (
              <img src={profile.avatar_url} className="h-8 w-8 rounded-pill object-cover" />
            ) : (
              <span className="flex h-8 w-8 items-center justify-center rounded-pill bg-primary text-white text-caption font-medium">
                {(firstName ?? 'A').slice(0, 1).toUpperCase()}
              </span>
            )}
            <div className="hidden text-left sm:block">
              <div className="text-small font-medium leading-tight">{firstName}</div>
              <div className="text-caption text-text-secondary leading-tight">Administradora</div>
            </div>
            <ChevronDown size={14} className={clsx('text-text-secondary transition-transform', userOpen && 'rotate-180')} />
          </button>
          {userOpen && (
            <div className="absolute right-0 mt-1 w-44 rounded-md border border-border bg-surface shadow-md py-1">
              <button onClick={() => { setUserOpen(false); navigate('/configuracoes') }} className="flex w-full items-center gap-2 px-3 py-2 text-body text-text-primary hover:bg-background">
                <User size={14} /> Perfil
              </button>
              <button onClick={async () => { await signOut(); navigate('/login') }} className="flex w-full items-center gap-2 px-3 py-2 text-body text-text-primary hover:bg-background">
                <LogOut size={14} /> Sair
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
