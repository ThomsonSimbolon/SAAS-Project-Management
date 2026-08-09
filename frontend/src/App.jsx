import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import Home from './pages/Home';
import Register from './pages/Register';
import Login from './pages/Login';
import VerifyEmail from './pages/VerifyEmail';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import CreateOrganization from './pages/CreateOrganization';
import Dashboard from './pages/Dashboard';
import ProjectBoard from './pages/ProjectBoard';
import SettingsMembers from './pages/SettingsMembers';
import SettingsProfile from './pages/SettingsProfile';
import AcceptInvitation from './pages/AcceptInvitation';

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
      {/* Public: reachable while logged out per §4.2's 3-branch accept flow. */}
      <Route path="/invitations/:token" element={<AcceptInvitation />} />

      <Route path="/404" element={<NotFound />} />
      <Route path="*" element={<Navigate to="/404" replace />} />
    </Routes>
  );
}

export default App;
