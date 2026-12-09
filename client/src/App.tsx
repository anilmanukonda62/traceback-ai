import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { AuthPage } from './pages/AuthPage';
import { ClaimVerificationPage } from './pages/ClaimVerificationPage';
import { CommandCentrePage } from './pages/CommandCentrePage';
import { NotificationsPage } from './pages/NotificationsPage';
import { ReportDetailPage } from './pages/ReportDetailPage';
import { ReportFoundPage } from './pages/ReportFoundPage';
import { ReportLostPage } from './pages/ReportLostPage';
import { ReportsExplorerPage } from './pages/ReportsExplorerPage';
import { ReviewerQueuePage } from './pages/ReviewerQueuePage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15000,
      retry: 1
    }
  }
});

function RequireAuthRoute({ children }: { children: JSX.Element }) {
  const { user, isLoading } = useAuth();
  if (isLoading) {
    return <div className="py-12 text-center text-sm text-slate-400">Checking session...</div>;
  }
  if (!user) {
    return <Navigate to="/auth" replace />;
  }
  return children;
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <AppShell>
            <Routes>
              <Route path="/" element={<ReportsExplorerPage />} />
              <Route path="/command-centre" element={<CommandCentrePage />} />
              <Route path="/auth" element={<AuthPage />} />
              <Route
                path="/notifications"
                element={
                  <RequireAuthRoute>
                    <NotificationsPage />
                  </RequireAuthRoute>
                }
              />
              <Route
                path="/report/lost"
                element={
                  <RequireAuthRoute>
                    <ReportLostPage />
                  </RequireAuthRoute>
                }
              />
              <Route
                path="/report/found"
                element={
                  <RequireAuthRoute>
                    <ReportFoundPage />
                  </RequireAuthRoute>
                }
              />
              <Route path="/reports/:type/:id" element={<ReportDetailPage />} />
              <Route
                path="/claims"
                element={
                  <RequireAuthRoute>
                    <ClaimVerificationPage />
                  </RequireAuthRoute>
                }
              />
              <Route
                path="/claims/:id"
                element={
                  <RequireAuthRoute>
                    <ClaimVerificationPage />
                  </RequireAuthRoute>
                }
              />
              <Route
                path="/reviewer"
                element={
                  <RequireAuthRoute>
                    <ReviewerQueuePage />
                  </RequireAuthRoute>
                }
              />
            </Routes>
          </AppShell>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
