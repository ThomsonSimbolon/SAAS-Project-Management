import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import ProtectedRoute from './components/ProtectedRoute';

// Lazy loading route imports (SOP Code-Splitting optimization)
const Home = lazy(() => import('./pages/Home'));
const Register = lazy(() => import('./pages/Register'));
const Login = lazy(() => import('./pages/Login'));
const VerifyEmail = lazy(() => import('./pages/VerifyEmail'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));
const CreateOrganization = lazy(() => import('./pages/CreateOrganization'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const ProjectBoard = lazy(() => import('./pages/ProjectBoard'));
const SettingsMembers = lazy(() => import('./pages/SettingsMembers'));
const SettingsProfile = lazy(() => import('./pages/SettingsProfile'));
const SettingsAISettings = lazy(() => import('./pages/SettingsAISettings'));
const MemberPerformance = lazy(() => import('./pages/MemberPerformance'));
const AcceptInvitation = lazy(() => import('./pages/AcceptInvitation'));

function PageFallback() {
  return (
    <div className="flex min-h-svh items-center justify-center bg-bg text-text">
      <div className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-surface border border-border shadow-lg">
        <Loader2 size={22} className="animate-spin text-accent" />
        <span className="text-sm font-semibold text-text-heading">Memuat halaman...</span>
      </div>
    </div>
  );
}

function NotFound() {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-2 bg-bg text-text">
      <h1 className="text-2xl font-semibold text-text-heading">404</h1>
      <p className="text-text-muted">Halaman tidak ditemukan.</p>
    </main>
  );
}

function App() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        <Route path="/" element={<Home />} />

        <Route path="/register" element={<Register />} />
        <Route path="/login" element={<Login />} />
        <Route path="/verify-email" element={<VerifyEmail />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />

        <Route
          path="/onboarding/organization"
          element={
            <ProtectedRoute>
              <CreateOrganization />
            </ProtectedRoute>
          }
        />

        {/* PRD Fitur 02 — project list + Kanban board */}
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <Dashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/projects/:projectId"
          element={
            <ProtectedRoute>
              <ProjectBoard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/performance"
          element={
            <ProtectedRoute>
              <MemberPerformance />
            </ProtectedRoute>
          }
        />
        {/* PRD Fitur 04 — RBAC & Member Management */}
        <Route
          path="/settings/members"
          element={
            <ProtectedRoute>
              <SettingsMembers />
            </ProtectedRoute>
          }
        />
        <Route
          path="/settings/profile"
          element={
            <ProtectedRoute>
              <SettingsProfile />
            </ProtectedRoute>
          }
        />
        <Route
          path="/settings/ai"
          element={
            <ProtectedRoute>
              <SettingsAISettings />
            </ProtectedRoute>
          }
        />
        {/* Public: reachable while logged out per §4.2's 3-branch accept flow. */}
        <Route path="/invitations/:token" element={<AcceptInvitation />} />

        <Route path="/404" element={<NotFound />} />
        <Route path="*" element={<Navigate to="/404" replace />} />
      </Routes>
    </Suspense>
  );
}

export default App;
