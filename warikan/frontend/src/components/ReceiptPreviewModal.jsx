import { yen, receiptUrl } from '../utils/format';

export default function ReceiptPreviewModal({ expense, onClose }) {
  if (!expense || !expense.receipt_image_path) return null;
  return (
    <div className="dialog-overlay" onClick={onClose}>
      <div className="receipt-modal" onClick={(e) => e.stopPropagation()}>
        <div className="receipt-modal-header">
          <span>{expense.title}（{yen(expense.amount)}）</span>
          <button type="button" className="receipt-modal-close" onClick={onClose} aria-label="閉じる">✕</button>
        </div>
        <img
          src={receiptUrl(expense.receipt_image_path)}
          alt={`${expense.title}のレシート`}
        />
      </div>
    </div>
  );
}
