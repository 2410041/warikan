import { yen } from '../utils/format';

/**
 * OCR金額候補の表示。ユーザーがタップして初めて金額欄に反映される。
 */
export default function OcrCandidates({ candidates, selectedAmount, onSelect, status }) {
  if (status === 'running') {
    return (
      <div className="ocr-panel ocr-running">
        <div className="spinner spinner-sm" aria-hidden="true" />
        <span>レシートを解析中…（そのまま入力もできます）</span>
      </div>
    );
  }

  if (status === 'failed') {
    return (
      <div className="ocr-panel ocr-failed">
        金額を読み取れませんでした。お手数ですが金額を手入力してください。
      </div>
    );
  }

  if (!candidates || candidates.length === 0) return null;

  return (
    <div className="ocr-panel">
      <p className="ocr-panel-title">
        📷 読み取った金額候補（タップで金額欄に反映されます）
      </p>
      <div className="ocr-candidates">
        {candidates.map((c) => (
          <button
            key={`${c.amount}-${c.label}`}
            type="button"
            className={`ocr-candidate ${selectedAmount === c.amount ? 'selected' : ''}`}
            onClick={() => onSelect(c.amount)}
          >
            <span className="ocr-amount">{yen(c.amount)}</span>
            <span className="ocr-label">{c.label}</span>
          </button>
        ))}
      </div>
      <p className="ocr-note">候補が違う場合は、金額欄に直接入力してください。</p>
    </div>
  );
}
