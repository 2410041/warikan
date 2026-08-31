import { Link, useLocation, useParams } from 'react-router-dom';
import SyncStatus from './SyncStatus';
import { useTripStore } from '../hooks/useTripStore';

const NAV_ITEMS = [
  { path: '', label: 'ホーム', icon: '🏠' },
  { path: 'expenses', label: '支払い', icon: '🧾' },
  { path: 'settlement', label: '精算', icon: '🤝' },
  { path: 'summary', label: '集計', icon: '📊' },
  { path: 'mypage', label: 'マイページ', icon: '👤' },
];

export default function Layout({ children, title }) {
  const { tripId } = useParams();
  const { trip } = useTripStore();
  const location = useLocation();

  return (
    <div className="layout">
      <header className="app-header">
        <div className="app-header-row">
          <Link to="/trips" className="header-back" aria-label="旅行一覧へ">☰</Link>
          <h1 className="header-title">{title || trip?.name || '旅の割り勘'}</h1>
          <SyncStatus />
        </div>
      </header>
      <main className="app-main">{children}</main>
      <nav className="bottom-nav">
        {NAV_ITEMS.map((item) => {
          const to = `/trips/${tripId}${item.path ? '/' + item.path : ''}`;
          const active =
            item.path === ''
              ? location.pathname === `/trips/${tripId}`
              : location.pathname.startsWith(to);
          return (
            <Link key={item.path} to={to} className={`nav-item ${active ? 'active' : ''}`}>
              <span className="nav-icon" aria-hidden="true">{item.icon}</span>
              <span className="nav-label">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
