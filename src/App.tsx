import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider, RequireAdmin } from '@/hooks/useAuth'
import { ToastProvider } from '@/components/ui/Toast'
import { AppLayout } from '@/components/layout/AppLayout'
import Login from '@/pages/Login'
import Dashboard from '@/pages/Dashboard'
import Artigos from '@/pages/conteudos/Artigos'
import ArtigoForm from '@/pages/conteudos/ArtigoForm'
import ArtigoPreview from '@/pages/conteudos/ArtigoPreview'
import Cards from '@/pages/conteudos/Cards'
import CardForm from '@/pages/conteudos/CardForm'
import AtivosIA from '@/pages/conteudos/AtivosIA'
import Produtos from '@/pages/conteudos/Produtos'
import ProdutoForm from '@/pages/conteudos/ProdutoForm'
import Usuarios from '@/pages/usuarios/Usuarios'
import UsuarioDetalhe from '@/pages/usuarios/UsuarioDetalhe'
import UsuarioEdit from '@/pages/usuarios/UsuarioEdit'
import UsuarioForm from '@/pages/usuarios/UsuarioForm'
import Crm from '@/pages/crm/Crm'
import CrmFunil from '@/pages/crm/CrmFunil'
import CrmRelatorios from '@/pages/crm/CrmRelatorios'
import LeadDetalhe from '@/pages/crm/LeadDetalhe'
import AssinaturasDashboard from '@/pages/assinaturas/AssinaturasDashboard'
import AssinaturasLista from '@/pages/assinaturas/AssinaturasLista'
import Planos from '@/pages/assinaturas/Planos'
import PlanoForm from '@/pages/assinaturas/PlanoForm'
import PlanosPermissoes from '@/pages/assinaturas/PlanosPermissoes'
import Financeiro from '@/pages/Financeiro'
import RelatorioAssinaturas from '@/pages/financeiro/RelatorioAssinaturas'
import IndicadoresFaturamento from '@/pages/financeiro/IndicadoresFaturamento'
import RelatorioUsuarios from '@/pages/financeiro/RelatorioUsuarios'
import AutomacoesDashboard from '@/pages/automacoes/AutomacoesDashboard'
import AutomacoesHistorico from '@/pages/automacoes/AutomacoesHistorico'
import EmailsTransacionais from '@/pages/automacoes/EmailsTransacionais'
import ConfiguracaoEmail from '@/pages/automacoes/ConfiguracaoEmail'
import ReativacaoAssinaturas from '@/pages/automacoes/ReativacaoAssinaturas'
import WhatsappRecuperacao from '@/pages/automacoes/WhatsappRecuperacao'
import Configuracoes from '@/pages/Configuracoes'
import PerfilAdministrativo from '@/pages/configuracoes/PerfilAdministrativo'
import Notificacoes from '@/pages/configuracoes/Notificacoes'
import Permissoes from '@/pages/configuracoes/Permissoes'
import RegrasMetodo from '@/pages/configuracoes/RegrasMetodo'

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 30_000 } },
})

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ToastProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route
                element={
                  <RequireAdmin>
                    <AppLayout />
                  </RequireAdmin>
                }
              >
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/conteudos/artigos" element={<Artigos />} />
                <Route path="/conteudos/artigos/:id/preview" element={<ArtigoPreview />} />
                <Route path="/conteudos/artigos/:id" element={<ArtigoForm />} />
                <Route path="/conteudos/cards" element={<Cards />} />
                <Route path="/conteudos/cards/:id" element={<CardForm />} />
                <Route path="/conteudos/produtos" element={<Produtos />} />
                <Route path="/conteudos/produtos/:id" element={<ProdutoForm />} />
                <Route path="/conteudos/ativos-ia" element={<AtivosIA />} />
                <Route path="/usuarios" element={<Usuarios />} />
                <Route path="/usuarios/novo" element={<UsuarioForm />} />
                <Route path="/usuarios/:id" element={<UsuarioDetalhe />} />
                <Route path="/usuarios/:id/editar" element={<UsuarioEdit />} />
                <Route path="/crm" element={<Crm />} />
                <Route path="/crm/funil" element={<CrmFunil />} />
                <Route path="/crm/relatorios" element={<CrmRelatorios />} />
                <Route path="/crm/:id" element={<LeadDetalhe />} />
                <Route path="/assinaturas" element={<AssinaturasDashboard />} />
                <Route path="/assinaturas/lista" element={<AssinaturasLista />} />
                <Route path="/assinaturas/planos/novo" element={<Navigate to="/assinaturas/planos" replace />} />
                <Route path="/assinaturas/planos/:id/editar" element={<PlanoForm />} />
                <Route path="/assinaturas/planos" element={<Planos />} />
                <Route path="/assinaturas/permissoes" element={<PlanosPermissoes />} />
                <Route path="/financeiro" element={<Financeiro />} />
                <Route path="/financeiro/relatorio-assinaturas" element={<RelatorioAssinaturas />} />
                <Route path="/financeiro/indicadores" element={<IndicadoresFaturamento />} />
                <Route path="/financeiro/relatorio-usuarios" element={<RelatorioUsuarios />} />
                <Route path="/automacoes" element={<AutomacoesDashboard />} />
                <Route path="/automacoes/historico" element={<AutomacoesHistorico />} />
                <Route path="/automacoes/emails" element={<EmailsTransacionais />} />
                <Route path="/automacoes/emails/novo" element={<ConfiguracaoEmail />} />
                <Route path="/automacoes/emails/:id/editar" element={<ConfiguracaoEmail />} />
                <Route path="/automacoes/reativacao" element={<ReativacaoAssinaturas />} />
                <Route path="/automacoes/recuperacao" element={<WhatsappRecuperacao />} />
                <Route path="/configuracoes" element={<Configuracoes />} />
                <Route path="/configuracoes/perfil" element={<PerfilAdministrativo />} />
                <Route path="/configuracoes/notificacoes" element={<Notificacoes />} />
                <Route path="/configuracoes/permissoes" element={<Permissoes />} />
                <Route path="/configuracoes/regras-metodo" element={<RegrasMetodo />} />
                <Route path="/" element={<Navigate to="/dashboard" replace />} />
              </Route>
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </BrowserRouter>
        </ToastProvider>
      </AuthProvider>
    </QueryClientProvider>
  )
}
