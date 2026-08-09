import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

/**
 * Gate for routes that require an authenticated session (e.g. the
 * create-organization wizard). While the initial silent refresh
 * (POST /api/auth/refresh) is in flight we show a lightweight skeleton
 * instead of flashing a redirect to /login for users with a valid cookie.
 */
export default function ProtectedRoute({ children }) {
  const { isAuthenticated, isInitializing } = useAuth();
  const location = useLocation();

  if (isInitializing) {
    return (
      <main className="flex min-h-svh items-center justify-center bg-bg">
        <div className="h-8 w-8 animate-pulse rounded-full bg-bg-subtle" aria-hidden="true" />
      </main>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return children;
}
