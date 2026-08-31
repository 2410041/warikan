/**
 * /trips/:tripId/expenses : 支払い一覧 (絞り込み/検索/ソート/レシートプレビュー)
 * データはストア(ポーリング同期)から取得し、絞り込みはクライアント側で行う。
 */
import { useMemo, useState } from 'react';
import Layout from '../components/Layout';
import Fab from '../components/Fab';
import ExpenseCard from '../components/ExpenseCard';
import Loading from '../components/Loading';
import ReceiptPreviewModal from '../components/ReceiptPreviewModal';
import { useTripStore } from '../hooks/useTripStore';
import { CATEGORIES, yen } from '../utils/format';

export default function ExpensesPage() {
  const { expenses, members, memberMap, initialLoaded } = useTripStore();
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [payerId, setPayerId] = useState('');
  const [date, setDate] = useState('');
  const [sort, setSort] = useState('created_desc');
  const [previewExpense, setPreviewExpense] = useState(null);
  const [showFilters, setShowFilters] = useState(false);

  const filtered = useMemo(() => {
    let list = [...expenses];
    if (q.trim()) {
      const key = q.trim().toLowerCase();
      list = list.filter(
        (e) =>
          (e.title || '').toLowerCase().includes(key) ||
          (e.memo || '').toLowerCase().includes(key)
      );
    }
    if (category) list = list.filter((e) => e.category === category);
    if (payerId) list = list.filter((e) => Number(e.paid_by_member_id) === Number(payerId));
    if (date) list = list.filter((e) => e.expense_date === date);

    const sorters = {
      created_desc: (a, b) => (b.created_at || '').localeCompare(a.created_at || ''),
      created_asc: (a, b) => (a.created_at || '').localeCompare(b.created_at || ''),
      amount_desc: (a, b) => b.amount - a.amount,
      amount_asc: (a, b) => a.amount - b.amount,
      date_desc: (a, b) => (b.expense_date || '').localeCompare(a.expense_date || ''),
      date_asc: (a, b) => (a.expense_date || '').localeCompare(b.expense_date || ''),
    };
    list.sort(sorters[sort] || sorters.created_desc);
    return list;
  }, [expenses, q, category, payerId, date, sort]);

  const filteredTotal = filtered.reduce((sum, e) => sum + Number(e.amount), 0);
  const hasFilter = q || category || payerId || date;

  if (!initialLoaded) {
    return <Layout title="支払い一覧"><Loading /></Layout>;
  }

  return (
    <Layout title="支払い一覧">
      <div className="filters-bar">
        <input
          type="search"
          className="input input-search"
          placeholder="🔍 タイトル・メモを検索"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <button
          type="button"
          className={`btn btn-small ${showFilters || hasFilter ? 'btn-primary' : 'btn-ghost'}`}
          onClick={() => setShowFilters((v) => !v)}
        >
          絞り込み
        </button>
      </div>

      {showFilters && (
        <div className="card filters-panel">
          <div className="field-row">
            <label className="field">
              <span className="field-label">カテゴリ</span>
              <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">すべて</option>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label className="field">
              <span className="field-label">支払った人</span>
              <select className="input" value={payerId} onChange={(e) => setPayerId(e.target.value)}>
                <option value="">すべて</option>
                {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </label>
          </div>
          <div className="field-row">
            <label className="field">
              <span className="field-label">日付</span>
              <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
            <label className="field">
              <span className="field-label">並び順</span>
              <select className="input" value={sort} onChange={(e) => setSort(e.target.value)}>
                <option value="created_desc">登録が新しい順</option>
                <option value="created_asc">登録が古い順</option>
                <option value="amount_desc">金額が大きい順</option>
                <option value="amount_asc">金額が小さい順</option>
                <option value="date_desc">支払い日が新しい順</option>
                <option value="date_asc">支払い日が古い順</option>
              </select>
            </label>
          </div>
          {hasFilter && (
            <button
              type="button"
              className="btn btn-small btn-ghost"
              onClick={() => { setQ(''); setCategory(''); setPayerId(''); setDate(''); }}
            >
              条件をクリア
            </button>
          )}
        </div>
      )}

      <p className="list-summary muted">
        {filtered.length}件{hasFilter ? '（絞り込み中）' : ''}・合計 {yen(filteredTotal)}
      </p>

      {filtered.length === 0 ? (
        <p className="muted center empty-note">該当する支払いがありません。</p>
      ) : (
        <div className="expense-list">
          {filtered.map((e) => (
            <ExpenseCard
              key={e.id}
              expense={e}
              memberMap={memberMap}
              onPreviewReceipt={setPreviewExpense}
            />
          ))}
        </div>
      )}

      <Fab />
      <ReceiptPreviewModal expense={previewExpense} onClose={() => setPreviewExpense(null)} />
    </Layout>
  );
}
