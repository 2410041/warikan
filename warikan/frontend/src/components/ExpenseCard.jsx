import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import MemberBadge from './MemberBadge';
import { yen, shortDate, CATEGORY_ICONS } from '../utils/format';

export default function ExpenseCard({ expense, memberMap, onPreviewReceipt }) {
  const { tripId } = useParams();
  const payer = memberMap[expense.paid_by_member_id];
  const participants = expense.participants || [];
  const participantCount = participants.length;
  const [showBreakdown, setShowBreakdown] = useState(false);

  return (
    <div className="expense-card">
      <Link to={`/trips/${tripId}/expenses/${expense.id}/edit`} className="expense-card-main">
        <div className="expense-card-icon" aria-hidden="true">
          {CATEGORY_ICONS[expense.category] || '💰'}
        </div>
        <div className="expense-card-body">
          <div className="expense-card-title">{expense.title}</div>
          <div className="expense-card-meta">
            <span>{shortDate(expense.expense_date)}</span>
            <span>{expense.category}</span>
            {/* <span>{participantCount}人で割る</span> */}
          </div>
        </div>
        <div className="expense-card-right">
          <div className="expense-card-amount">{yen(expense.amount)}</div>
          <div className="expense-card-payer">
            <MemberBadge member={payer} size="sm" />
            <span className="payer-name">{payer?.name || '?'}</span>
          </div>
        </div>
      </Link>

      {/* 内訳表示を一時的に非表示にしています(削除ではなくコメントアウト) */}
      {participantCount > 0 && (
        <button
          type="button"
          className="expense-breakdown-toggle"
          onClick={() => setShowBreakdown((v) => !v)}
        >
          {showBreakdown ? '内訳を閉じる ▲' : '内訳を見る(誰がいくら) ▼'}
        </button>
      )}
      {showBreakdown && (
        <ul className="expense-breakdown-list">
          {participants.map((p) => {
            const m = memberMap[p.member_id];
            return (
              <li key={p.member_id} className="expense-breakdown-item">
                <MemberBadge member={m} size="sm" />
                <span className="expense-breakdown-name">{m?.name || '?'}</span>
                <span className="expense-breakdown-amount">{yen(p.share_amount)}</span>
              </li>
            );
          })}
        </ul>
      )}
     

      {expense.has_receipt && (
        <button
          type="button"
          className="expense-receipt-chip"
          onClick={() => onPreviewReceipt?.(expense)}
        >
          📷 レシート
        </button>
      )}
    </div>
  );
}
