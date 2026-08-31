/**
 * /trips/:tripId : メイン画面
 * 旅行名・期間 / 総支出 / 1人あたりの目安 / クイックアクション /
 * 最近の支払い / 同期状態(ヘッダー)
 * ※ メンバー一覧はメイン画面には表示しない(自分の情報はマイページへ)
 */
import { Link, useNavigate, useParams } from 'react-router-dom';
import Layout from '../components/Layout';
import Fab from '../components/Fab';
import ExpenseCard from '../components/ExpenseCard';
import Loading from '../components/Loading';
import ReceiptPreviewModal from '../components/ReceiptPreviewModal';
import { useTripStore } from '../hooks/useTripStore';
import { yen, shortDate } from '../utils/format';
import { useState } from 'react';

export default function TripHomePage() {
  const { tripId } = useParams();
  const navigate = useNavigate();
  const { trip, members, expenses, initialLoaded, syncState, refreshFull } = useTripStore();
  const [previewExpense, setPreviewExpense] = useState(null);

  if (!initialLoaded && syncState !== 'error') {
    return (
      <Layout><Loading /></Layout>
    );
  }

  const total = expenses.reduce((sum, e) => sum + Number(e.amount), 0);
  const perPerson = members.length > 0 ? Math.round(total / members.length) : 0;
  const recent = [...expenses]
    .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))
    .slice(0, 5);
  const memberMap = Object.fromEntries(members.map((m) => [m.id, m]));

  return (
    <Layout>
      {!initialLoaded && syncState === 'error' ? (
        <div className="card error-card">
          <p>データを取得できませんでした。通信環境を確認してください。</p>
          <button type="button" className="btn btn-outline" onClick={refreshFull} style={{ marginTop: 10 }}>
            もう一度試す
          </button>
        </div>
      ) : (
        <>
          <section className="hero card">
            <div className="hero-trip">
              <h2 className="hero-trip-name">{trip?.name}</h2>
              {trip && (
                <p className="muted small">
                  {shortDate(trip.start_date)} 〜 {shortDate(trip.end_date)}
                </p>
              )}
            </div>
            <div className="hero-total">
              <span className="hero-total-label">総支出</span>
              <span className="hero-total-amount">{yen(total)}</span>
              <span className="muted small">
                1人あたり {yen(perPerson)} ・ {expenses.length}件の支払い
              </span>
            </div>

            <div className="quick-actions">
              <button
                type="button" className="quick-action"
                onClick={() => navigate(`/trips/${tripId}/expenses/new`)}
              >
                <span className="quick-action-icon qa-add" aria-hidden="true">＋</span>
                支払い追加
              </button>
              <button
                type="button" className="quick-action"
                onClick={() => navigate(`/trips/${tripId}/settlement`)}
              >
                <span className="quick-action-icon qa-settle" aria-hidden="true">🤝</span>
                精算結果
              </button>
              <button
                type="button" className="quick-action"
                onClick={() => navigate(`/trips/${tripId}/summary`)}
              >
                <span className="quick-action-icon qa-summary" aria-hidden="true">📊</span>
                集計
              </button>
              <button
                type="button" className="quick-action"
                onClick={() => navigate(`/trips/${tripId}/mypage`)}
              >
                <span className="quick-action-icon qa-mypage" aria-hidden="true">👤</span>
                マイページ
              </button>
            </div>
          </section>

          <section className="card">
            <div className="card-header-row">
              <h3 className="card-title">最近の支払い</h3>
              <Link to={`/trips/${tripId}/expenses`} className="link-button">すべて見る ›</Link>
            </div>
            {recent.length === 0 ? (
              <p className="muted center empty-note">
                まだ支払いがありません。<br />下のボタンから最初の支払いを登録しましょう。
              </p>
            ) : (
              <div className="expense-list">
                {recent.map((e) => (
                  <ExpenseCard
                    key={e.id}
                    expense={e}
                    memberMap={memberMap}
                    onPreviewReceipt={setPreviewExpense}
                  />
                ))}
              </div>
            )}
          </section>
        </>
      )}

      <Fab />
      <ReceiptPreviewModal
        expense={previewExpense}
        onClose={() => setPreviewExpense(null)}
      />
    </Layout>
  );
}
