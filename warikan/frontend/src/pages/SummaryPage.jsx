/**
 * /trips/:tripId/summary : 集計画面
 * 総支出 / 1人あたり / カテゴリ別 / 日付別 / 支払者別 / 未精算 / レシート・OCR件数
 */
import { useCallback, useEffect, useState } from 'react';
import Layout from '../components/Layout';
import Loading from '../components/Loading';
import MemberBadge from '../components/MemberBadge';
import { api } from '../api/client';
import { useTripStore } from '../hooks/useTripStore';
import { yen, shortDate, CATEGORY_ICONS } from '../utils/format';

function BarRow({ icon, label, value, total, sub }) {
  const pct = total > 0 ? Math.round((value / total) * 100) : 0;
  return (
    <div className="bar-row">
      <div className="bar-row-header">
        <span>{icon} {label}</span>
        <span className="bar-row-value">{yen(value)}{sub ? ` ・ ${sub}` : ''}</span>
      </div>
      <div className="bar-track">
        <div className="bar-fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export default function SummaryPage() {
  const { tripId, memberMap, expenses } = useTripStore();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await api.getSummary(tripId));
    } catch (e) {
      setError(e.message);
    }
  }, [tripId]);

  useEffect(() => { load(); }, [load, expenses.length]);

  if (error) {
    return (
      <Layout title="集計">
        <div className="card error-card">
          <p>{error}</p>
          <button type="button" className="btn btn-primary" onClick={load}>再試行</button>
        </div>
      </Layout>
    );
  }
  if (!data) return <Layout title="集計"><Loading /></Layout>;

  const maxCategory = Math.max(1, ...data.by_category.map((c) => Number(c.total)));
  const maxDate = Math.max(1, ...data.by_date.map((d) => Number(d.total)));
  const maxPayer = Math.max(1, ...data.by_payer.map((p) => Number(p.total)));

  return (
    <Layout title="集計">
      <section className="stat-grid">
        <div className="stat-tile card">
          <span className="stat-label">総支出</span>
          <span className="stat-value">{yen(data.total_amount)}</span>
          <span className="muted small">{data.expense_count}件</span>
        </div>
        <div className="stat-tile card">
          <span className="stat-label">1人あたり</span>
          <span className="stat-value">{yen(data.per_person)}</span>
          <span className="muted small">{data.member_count}人で計算</span>
        </div>
        <div className="stat-tile card">
          <span className="stat-label">レシート登録</span>
          <span className="stat-value">{data.receipt_count}件</span>
        </div>
        <div className="stat-tile card">
          <span className="stat-label">OCR利用</span>
          <span className="stat-value">{data.ocr_count}件</span>
        </div>
      </section>

      {data.by_category.length > 0 && (
        <section className="card">
          <h3 className="card-title">カテゴリ別</h3>
          {data.by_category.map((c) => (
            <BarRow
              key={c.category}
              icon={CATEGORY_ICONS[c.category] || '💰'}
              label={c.category}
              value={Number(c.total)}
              total={maxCategory}
              sub={`${c.cnt}件`}
            />
          ))}
        </section>
      )}

      {data.by_date.length > 0 && (
        <section className="card">
          <h3 className="card-title">日付別</h3>
          {data.by_date.map((d) => (
            <BarRow
              key={d.expense_date}
              icon="📅"
              label={shortDate(d.expense_date)}
              value={Number(d.total)}
              total={maxDate}
              sub={`${d.cnt}件`}
            />
          ))}
        </section>
      )}

      {data.by_payer.length > 0 && (
        <section className="card">
          <h3 className="card-title">支払った人別</h3>
          {data.by_payer.map((p) => (
            <BarRow
              key={p.member_id}
              icon=""
              label={p.name}
              value={Number(p.total)}
              total={maxPayer}
              sub={`${p.cnt}件`}
            />
          ))}
        </section>
      )}

      <section className="card">
        <h3 className="card-title">未精算</h3>
        {data.unpaid.length === 0 ? (
          <p className="muted center empty-note">未精算はありません 🎉</p>
        ) : (
          <div className="settlement-list">
            {data.unpaid.map((s) => (
              <div key={s.id} className="settlement-item">
                <div className="settlement-flow">
                  <span className="settlement-member">
                    <MemberBadge member={memberMap[s.from_member_id]} size="sm" />
                    {memberMap[s.from_member_id]?.name || '?'}
                  </span>
                  <span className="settlement-arrow" aria-hidden="true">→</span>
                  <span className="settlement-member">
                    <MemberBadge member={memberMap[s.to_member_id]} size="sm" />
                    {memberMap[s.to_member_id]?.name || '?'}
                  </span>
                </div>
                <span className="settlement-amount">{yen(s.amount)}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </Layout>
  );
}
