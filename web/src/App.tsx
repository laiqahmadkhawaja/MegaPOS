import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { AppShell } from './layouts/AppShell';
import { AuthPage } from './pages/AuthPage';
import { CategoriesPage } from './pages/CategoriesPage';
import { DashboardPage } from './pages/DashboardPage';
import { ExpensesPage, ManualProfitsPage, ReportsPage } from './pages/FinancePages';
import { OperationsBoardPage } from './pages/OperationsBoardPage';
import { PartiesPage } from './pages/PartiesPage';
import { ProductsPage } from './pages/ProductsPage';
import { PurchaseCounterPage } from './pages/PurchaseCounterPage';
import { PurchasesPage } from './pages/PurchasesPage';
import { ReceiptPrintView } from './pages/ReceiptPrintView';
import { ReturnsPage } from './pages/ReturnsPage';
import { SaleCounterPage } from './pages/SaleCounterPage';
import { SalesPage } from './pages/SalesPage';
import {
  BranchesPage,
  BusinessSettingsPage,
  StaffPage,
  SuperAdminPage,
} from './pages/SettingsAndAdminPages';
import { ShiftsPage } from './pages/ShiftsPage';
import { StockManagementPage } from './pages/StockManagementPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 15_000,
    },
  },
});

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">Loading MegaPOS...</div>;
  }
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function GuestRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user) return <Navigate to={user.is_super_admin && !user.business_id ? '/admin' : '/dashboard'} replace />;
  return <>{children}</>;
}

export function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <AuthProvider>
            <BrowserRouter>
              <Routes>
                <Route path="/login" element={<GuestRoute><AuthPage mode="login" /></GuestRoute>} />
                <Route path="/register" element={<GuestRoute><AuthPage mode="register" /></GuestRoute>} />

                <Route
                  path="/"
                  element={
                    <ProtectedRoute>
                      <AppShell />
                    </ProtectedRoute>
                  }
                >
                  <Route index element={<Navigate to="/dashboard" replace />} />
                  <Route path="dashboard" element={<DashboardPage />} />
                  <Route path="counter" element={<SaleCounterPage />} />
                  <Route path="operations" element={<OperationsBoardPage />} />
                  <Route path="shifts" element={<ShiftsPage />} />
                  <Route path="sales" element={<SalesPage />} />
                  <Route path="sales/:id" element={<ReceiptPrintView />} />
                  <Route path="returns" element={<ReturnsPage />} />
                  <Route path="purchase-counter" element={<PurchaseCounterPage />} />
                  <Route path="purchases" element={<PurchasesPage />} />
                  <Route path="products" element={<ProductsPage />} />
                  <Route path="categories" element={<CategoriesPage />} />
                  <Route path="stock" element={<StockManagementPage />} />
                  <Route path="customers" element={<PartiesPage kind="customer" />} />
                  <Route path="customers/ledger" element={<PartiesPage kind="customer" ledgerMode />} />
                  <Route path="suppliers" element={<PartiesPage kind="supplier" />} />
                  <Route path="suppliers/ledger" element={<PartiesPage kind="supplier" ledgerMode />} />
                  <Route path="expenses" element={<ExpensesPage />} />
                  <Route path="manual-profits" element={<ManualProfitsPage />} />
                  <Route path="reports" element={<ReportsPage />} />
                  <Route path="staff" element={<StaffPage />} />
                  <Route path="branches" element={<BranchesPage />} />
                  <Route path="settings" element={<BusinessSettingsPage />} />
                  <Route path="admin" element={<SuperAdminPage />} />
                </Route>

                <Route path="*" element={<Navigate to="/dashboard" replace />} />
              </Routes>
            </BrowserRouter>
          </AuthProvider>
        </ToastProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
