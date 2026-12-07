import React, { useEffect, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import AuthGuard from './components/auth/AuthGuard';
import { AuthProvider } from './context/AuthContext';
import { NotificationProvider } from './context/NotificationContext';
import { SmoothScroll } from './components/systems/SmoothScroll';
import PwaSplashScreen from './components/systems/PwaSplashScreen';
import SiteShell from './components/site/SiteShell';

// Lazy loading de vistas para evitar cargar 4MB de golpe en dispositivos móviles
const ServicePage = React.lazy(() => import('./components/site/ServicePage'));
const Home = React.lazy(() => import('./pages/LabPrototype'));
const ProposalView = React.lazy(() => import('./pages/ProposalView'));
const ContractView = React.lazy(() => import('./pages/ContractView'));
const AdminLogin = React.lazy(() => import('./pages/admin/AdminLogin'));
const AdminPanel = React.lazy(() => import('./pages/admin/AdminPanel'));
const ControlCenter = React.lazy(() => import('./pages/admin/ControlCenter'));
const SetPasswordPage = React.lazy(() => import('./pages/admin/SetPasswordPage'));
const PortalPreview = React.lazy(() => import('./pages/admin/PortalPreview'));
const PortalView = React.lazy(() => import('./pages/PortalView'));
const PortalLogin = React.lazy(() => import('./pages/portal/PortalLogin'));
const PortalActivate = React.lazy(() => import('./pages/portal/PortalActivate'));
import PortalGuard from './components/auth/PortalGuard';
import PortalLoader from './components/portal/PortalLoader';
import { PortalBoot } from './components/portal/PortalBoot';

// Páginas públicas del sitio (home + servicios): comparten estética, cursor y
// smooth-scroll; se distinguen de admin/portal.
const SITE_GROUPS = ['desarrollo', 'seguridad', 'marketing'];
const isSitePath = (pathname: string) =>
  pathname === '/' || SITE_GROUPS.some((g) => pathname.startsWith(`/${g}/`));

// Ruta dinámica de servicio: pasa group/slug a ServicePage, que resuelve el
// servicio y redirige a / si el slug no existe.
const ServicePageRoute: React.FC = () => {
  const { group = '', slug = '' } = useParams();
  return <ServicePage group={group} slug={slug} />;
};

// Detectar y redirigir invitaciones y recuperaciones de auth de Supabase a /admin/set-password
const AuthRedirectHandler: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const hash = window.location.hash;
    if ((
      hash.includes('type=invite') ||
      hash.includes('type=recovery') ||
      hash.includes('error_code=otp_expired')
    ) && !location.pathname.startsWith('/portal')) {
      if (location.pathname !== '/admin/set-password') {
        navigate('/admin/set-password' + hash, { replace: true });
      }
    }
  }, [navigate, location]);

  return null;
};

// Fallback de carga visual elegante (evita pantalla en negro total)
const RouteLoadingFallback: React.FC = () => (
  <div className="min-h-screen bg-[#070709] flex flex-col items-center justify-center gap-4 text-white">
    <div className="relative flex items-center justify-center">
      <div className="w-10 h-10 border-2 border-purple-500/20 border-t-pink-500 rounded-full animate-spin" />
    </div>
    <span className="text-xs font-mono text-zinc-500 uppercase tracking-widest">
      Cargando CreAPP OS...
    </span>
  </div>
);

// Error Boundary para evitar que un fallo de render deje la pantalla 100% en negro
interface ErrorBoundaryState {
  hasError: boolean;
  error?: Error;
}

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('[CreAPP App ErrorBoundary]', error, errorInfo);
  }

  handleReset = () => {
    try {
      localStorage.removeItem('creapp-os-v1');
    } catch (e) {}
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#070709] text-white flex flex-col items-center justify-center p-6 text-center">
          <div className="w-14 h-14 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400 mb-4 text-2xl font-bold">
            !
          </div>
          <h2 className="text-lg font-bold text-white mb-2">Hubo un problema al cargar esta sección</h2>
          <p className="text-xs text-zinc-400 max-w-sm mb-6 leading-relaxed">
            {this.state.error?.message || 'Error de inicialización del entorno o caché residual.'}
          </p>
          <div className="flex gap-3">
            <button
              onClick={this.handleReset}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 text-white text-xs font-semibold uppercase tracking-wider shadow-lg active:scale-95 transition-all"
            >
              Recargar Aplicación
            </button>
            <a
              href="/"
              className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold uppercase tracking-wider transition-all"
            >
              Ir al Inicio
            </a>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// Restore native cursor on non-landing pages
const CursorRestorer: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();

  useEffect(() => {
    const isLanding = isSitePath(location.pathname);
    if (!isLanding) {
      document.body.classList.add('admin-cursor');
    } else {
      document.body.classList.remove('admin-cursor');
    }
    return () => {
      document.body.classList.remove('admin-cursor');
    };
  }, [location.pathname]);

  return <>{children}</>;
};

// SmoothScroll solo debe envolver la Landing Page
const LandingSmoothScrollWrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const isLanding = isSitePath(location.pathname);

  if (!isLanding) {
    return <>{children}</>;
  }

  return <SmoothScroll>{children}</SmoothScroll>;
};

// El splash de arranque de CreAPP (cohete) NO debe mostrarse en el portal del
// cliente: ahí manda la estética de la campaña y su propio loader.
const GlobalSplash: React.FC = () => {
  const location = useLocation();
  // En portal y en la vista previa del equipo no se muestra el cohete, pero
  // PwaSplashScreen DEBE montar igual para descartar el splash estático del
  // index.html (si no monta, en una pestaña nueva queda cargando para siempre).
  const skip = location.pathname.startsWith('/portal') || location.pathname.startsWith('/admin/portal-preview');
  return <PwaSplashScreen skipOnRoute={skip} />;
};

const App: React.FC = () => {
  return (
    <BrowserRouter>
      <GlobalSplash />
      <AuthRedirectHandler />
      <AuthProvider>
        <NotificationProvider>
          <ErrorBoundary>
            <CursorRestorer>
              <LandingSmoothScrollWrapper>
                <Suspense fallback={<RouteLoadingFallback />}>
                  <Routes>
                    {/* Public Routes — sitio con shell persistente + transición de ruta */}
                    <Route element={<SiteShell />}>
                      <Route path="/lab/soc" element={<Navigate to="/seguridad/soc" replace />} />
                      <Route path="/lab/audit" element={<Navigate to="/seguridad/auditorias" replace />} />
                      <Route path="/lab/community" element={<Navigate to="/marketing/community" replace />} />
                      <Route path="/lab/ads" element={<Navigate to="/marketing/publicidad" replace />} />
                      <Route path="/:group/:slug" element={<ServicePageRoute />} />
                    </Route>
                    <Route path="/" element={<Home />} />
                    <Route path="/lab" element={<Navigate to="/" replace />} />
                    <Route path="/propuesta/:slug" element={<ProposalView />} />
                    <Route path="/contrato/:id" element={<ContractView />} />

                    {/* Admin & Activation Routes */}
                    <Route path="/admin/login" element={<AdminLogin />} />
                    <Route path="/admin/set-password" element={<SetPasswordPage />} />
                    <Route path="/admin/activar" element={<SetPasswordPage />} />
                    <Route path="/admin" element={<AuthGuard><AdminPanel /></AuthGuard>} />
                    <Route
                      path="/admin/control-center"
                      element={<AuthGuard allowedRoles={['admin']}><ControlCenter /></AuthGuard>}
                    />
                    <Route path="/admin/portal-preview/:clientId" element={<AuthGuard allowedRoles={['admin', 'vendedor']}><PortalPreview /></AuthGuard>} />
                    <Route path="/portal/login" element={<Suspense fallback={<PortalLoader />}><PortalLogin /></Suspense>} />
                    <Route path="/portal/activar" element={<Suspense fallback={<PortalLoader />}><PortalActivate /></Suspense>} />
                    <Route path="/portal" element={<PortalBoot><PortalGuard><Suspense fallback={<PortalLoader />}><PortalView /></Suspense></PortalGuard></PortalBoot>} />

                    {/* Cualquier ruta no reconocida (grupo pelado /desarrollo, typos) vuelve al inicio, nunca pantalla en blanco. */}
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </Suspense>
              </LandingSmoothScrollWrapper>
            </CursorRestorer>
          </ErrorBoundary>
        </NotificationProvider>
      </AuthProvider>
    </BrowserRouter>
  );
};

export default App;
