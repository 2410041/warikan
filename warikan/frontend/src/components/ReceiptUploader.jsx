/**
 * レシート添付コンポーネント
 *  1. 「レシートなし / レシートあり」をまず選択
 *  2. あり → 「撮影する」「画像を選択」の2ボタン
 *  3. 選択後: 圧縮 → アップロードとOCRを並行実行 → プレビュー表示
 *  4. OCR結果は候補としてのみ表示し、ユーザーが選んで初めて金額に反映
 *  5. OCR失敗時・レシートなしでも手入力で登録できる
 */
import { useRef, useState } from 'react';
import { api } from '../api/client';
import { compressImage } from '../utils/imageCompress';
import { runReceiptOcr } from '../utils/ocr';
import { receiptUrl } from '../utils/format';
import OcrCandidates from './OcrCandidates';

export default function ReceiptUploader({
  tripId, receiptPath, ocrCandidates, ocrStatus, selectedAmount,
  onUploaded, onOcrResult, onSelectAmount, onRemove, onError,
}) {
  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);
  const [mode, setMode] = useState(receiptPath ? 'with' : 'none'); // none | with
  const [uploading, setUploading] = useState(false);
  const [ocrRunning, setOcrRunning] = useState(false);
  const [fileMeta, setFileMeta] = useState(null); // {name, sizeText}
  const [previewUrl, setPreviewUrl] = useState(
    receiptPath ? receiptUrl(receiptPath) : null
  );
  const [uploadError, setUploadError] = useState(null);

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // 同じファイルの再選択を許可
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setUploadError('画像ファイルを選択してください。');
      return;
    }

    setUploadError(null);
    const compressed = await compressImage(file);
    setPreviewUrl(URL.createObjectURL(compressed));
    setFileMeta({
      name: file.name || 'receipt.jpg',
      sizeText: (compressed.size / 1024 / 1024).toFixed(2) + 'MB',
    });

    // ① アップロード
    setUploading(true);
    const uploadPromise = api
      .uploadReceipt(tripId, compressed)
      .then((data) => {
        onUploaded?.(data.path);
        return data;
      })
      .catch((err) => {
        setUploadError(err.message || '画像のアップロードに失敗しました。');
        onError?.(err);
        return null;
      })
      .finally(() => setUploading(false));

    // ② OCR (並行実行・失敗しても手入力可能)
    setOcrRunning(true);
    onOcrResult?.({ status: 'pending' });
    try {
      const { text, candidates } = await runReceiptOcr(compressed);
      onOcrResult?.({
        status: candidates.length > 0 ? 'success' : 'failed',
        text,
        candidates,
      });
    } catch {
      onOcrResult?.({ status: 'failed', text: null, candidates: [] });
    } finally {
      setOcrRunning(false);
    }

    await uploadPromise;
  };

  const removeReceipt = () => {
    setPreviewUrl(null);
    setFileMeta(null);
    setUploadError(null);
    onRemove?.();
  };

  const selectNone = () => {
    setMode('none');
    if (previewUrl) removeReceipt();
  };

  return (
    <div className="receipt-uploader">
      <input
        ref={cameraInputRef} type="file" accept="image/*"
        capture="environment" onChange={handleFile} hidden
      />
      <input
        ref={galleryInputRef} type="file" accept="image/*"
        onChange={handleFile} hidden
      />

      <span className="field-label">レシート</span>

      {/* レシートの有無を選択 */}
      <div className="receipt-mode">
        <button
          type="button"
          className={`receipt-mode-btn ${mode === 'none' ? 'selected' : ''}`}
          onClick={selectNone}
        >
          <span className="rm-title">➖ レシートなし</span>
          <span className="rm-sub">レシートがありません</span>
        </button>
        <button
          type="button"
          className={`receipt-mode-btn ${mode === 'with' ? 'selected' : ''}`}
          onClick={() => setMode('with')}
        >
          <span className="rm-title">📷 レシートあり</span>
          <span className="rm-sub">レシートを撮る／選択</span>
        </button>
      </div>

      {mode === 'none' ? (
        <div className="receipt-none-note">
          ✓ レシートなしで登録します（金額は手入力となります）
        </div>
      ) : (
        <>
          <div className="receipt-add-row">
            <button
              type="button" className="btn btn-outline"
              onClick={() => cameraInputRef.current?.click()}
              disabled={uploading}
            >
              📷 撮影する
            </button>
            <button
              type="button" className="btn btn-outline"
              onClick={() => galleryInputRef.current?.click()}
              disabled={uploading}
            >
              🖼️ 画像を選択
            </button>
          </div>

          {uploadError && (
            <p className="field-error">
              {uploadError}{' '}
              <button type="button" className="link-button" onClick={() => galleryInputRef.current?.click()}>
                再試行
              </button>
            </p>
          )}

          {previewUrl && (
            <div className="receipt-file-row">
              <img src={previewUrl} alt="レシートプレビュー" />
              <div className="receipt-file-info">
                <div className="receipt-file-name">{fileMeta?.name || 'レシート画像'}</div>
                <div>
                  {uploading ? 'アップロード中…' : fileMeta ? `サイズ: ${fileMeta.sizeText}` : '登録済み'}
                </div>
              </div>
              <button
                type="button" className="receipt-delete"
                onClick={removeReceipt} aria-label="レシートを削除"
              >
                🗑 削除
              </button>
            </div>
          )}

          <OcrCandidates
            candidates={ocrCandidates}
            selectedAmount={selectedAmount}
            onSelect={onSelectAmount}
            status={ocrRunning ? 'running' : ocrStatus}
          />
        </>
      )}
    </div>
  );
}
