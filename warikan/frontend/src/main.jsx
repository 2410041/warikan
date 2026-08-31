import React from 'react';
import ReactDOM from 'react-dom/client';
import { createBrowserRouter, RouterProvider, Outlet, useParams, useLocation, Navigate } from 'react-router-dom';
import { ToastProvider } from './hooks/useToast';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { TripStoreProvider } from './hooks/useTripStore';
import Loading from './components/Loading';
import LoginPage from './pages/LoginPage';
import JoinPage from './pages/JoinPage';
import TripsPage from './pages/TripsPage';
import TripHomePage from './pages/TripHomePage';
import ExpensesPage from './pages/ExpensesPage';
import ExpenseFormPage from './pages/ExpenseFormPage';
import SettlementPage from './pages/SettlementPage';
import SummaryPage from './pages/SummaryPage';
import MembersPage from './pages/MembersPage';
import MyPage from './pages/MyPage';
import './styles/app.css';

/**
 * ログイン必須のルート群。未ログインなら/loginへ。
 * 招待リンク(/join?code=...)などから来た場合、ログイン後に元の場所へ戻れるよう
 * 現在地をstateに乗せておく。
 */
function RequireAuth() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Loading />;
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  return <Outlet />;
}

/** ログイン済みなら/loginを見せず、元の行き先(なければ/trips)へ */
function RedirectIfLoggedIn() {
  const { user, loading } = useAuth();
  const location = useLocation();
  const from = location.state?.from || '/trips';
  if (loading) return <Loading />;
  if (user) return <Navigate to={from} replace />;
  return <LoginPage from={from} />;
}

/** 旅行配下のルートをTripStoreProviderで包む */
function TripShell() {
  const { tripId } = useParams();
  return (
    <TripStoreProvider tripId={Number(tripId)}>
      <Outlet />
    </TripStoreProvider>
  );
}

// /deploy/ などサブディレクトリ公開時もルーティングが機能するよう basename を設定
const BASENAME = import.meta.env.BASE_URL.replace(/\/$/, '');

const router = createBrowserRouter([
  { path: '/', element: <Navigate to="/trips" replace /> },
  { path: '/login', element: <RedirectIfLoggedIn /> },
  {
    element: <RequireAuth />,
    children: [
      { path: '/join', element: <JoinPage /> },
      { path: '/trips', element: <TripsPage /> },
      {
        path: '/trips/:tripId',
        element: <TripShell />,
        children: [
          { index: true, element: <TripHomePage /> },
          { path: 'expenses', element: <ExpensesPage /> },
          { path: 'expenses/new', element: <ExpenseFormPage /> },
          { path: 'expenses/:expenseId/edit', element: <ExpenseFormPage /> },
          { path: 'settlement', element: <SettlementPage /> },
          { path: 'summary', element: <SummaryPage /> },
          { path: 'members', element: <MembersPage /> },
          { path: 'mypage', element: <MyPage /> },
        ],
      },
    ],
  },
], { basename: BASENAME });

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ToastProvider>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </ToastProvider>
  </React.StrictMode>
);
