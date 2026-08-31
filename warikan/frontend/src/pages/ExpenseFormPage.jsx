/**
 * /trips/:tripId/expenses/new  : 支払い登録
 * /trips/:tripId/expenses/:id/edit : 支払い編集・削除
 * レシート撮影 → OCR候補表示 → ユーザーが選択して金額に反映(自動登録はしない)
 */
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Layout from '../components/Layout';
import Loading from '../components/Loading';
import MemberCheckList from '../components/MemberCheckList';
import ReceiptUploader from '../components/ReceiptUploader';
import ConfirmDialog from '../components/ConfirmDialog';
import { api } from '../api/client';
import { useTripStore } from '../hooks/useTripStore';
import { CATEGORIES, today, yen } from '../utils/format';
import { extractAmountCandidates } from '../utils/ocr';
import { useToast } from '../hooks/useToast';

export default function ExpenseFormPage() {
  const { tripId, expenseId } = useParams();
  const isEdit = Boolean(expenseId);
  const navigate = useNavigate();
  const toast = useToast();
  const { members, memberMap, initialLoaded, refresh, me, trip } = useTripStore();

  const [form, setForm] = useState({
    title: '',
    amount: '',
    category: '食費',
    memo: '',
    expense_date: today(),
    paid_by_member_id: me?.id || '',
    participant_member_ids: [],
  });
  const [receipt, setReceipt] = useState({
    path: null, ocrText: null, candidates: [], selectedAmount: null, status: null,
  });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [loadingExpense, setLoadingExpense] = useState(isEdit);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [logs, setLogs] = useState([]);

  // 旅行期間内なら支払い日の初期値を調整(旅行前に登録する場合は開始日)
  useEffect(() => {
    if (!isEdit && trip && form.expense_date === today()) {
      const t = today();
      if (t < trip.start_date) setForm((f) => ({ ...f, expense_date: trip.start_date }));
      if (t > trip.end_date) setForm((f) => ({ ...f, expense_date: trip.end_date }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip]);

  // 新規登録時: メンバーが読み込まれたら全員を初期選択
  useEffect(() => {
    if (!isEdit && members.length > 0 && form.participant_member_ids.length === 0) {
      setForm((f) => ({
        ...f,
        participant_member_ids: members.map((m) => m.id),
        paid_by_member_id: f.paid_by_member_id || me?.id || members[0].id,
      }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [members, isEdit]);

  // 編集時: 支払いを取得してフォームへ
  useEffect(() => {
    if (!isEdit) return;
    let cancelled = false;
    (async () => {
      try {
        const data = await api.getExpense(tripId, expenseId);
        if (cancelled) return;
        const e = data.expense;
        setForm({
          title: e.title,
          amount: String(e.amount),
          category: e.category,
          memo: e.memo || '',
          expense_date: e.expense_date,
          paid_by_member_id: Number(e.paid_by_member_id),
          participant_member_ids: (e.participants || []).map((p) => p.member_id),
        });
        // 金額候補はDBに保存しないため、保存済みのOCRテキストから再計算する
        setReceipt({
          path: e.receipt_image_path,
          ocrText: e.ocr_text,
          candidates: e.ocr_text ? extractAmountCandidates(e.ocr_text) : [],
          selectedAmount: null,
          status: e.ocr_status === 'none' ? null : e.ocr_status,
        });
        setLogs(data.logs || []);
      } catch (err) {
        toast.show(err.message, 'error');
        navigate(`/trips/${tripId}/expenses`);
      } finally {
        if (!cancelled) setLoadingExpense(false);
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripId, expenseId]);

  const set = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const perPerson = useMemo(() => {
    const amount = parseInt(form.amount, 10);
    const n = form.participant_member_ids.length;
    if (!amount || amount < 1 || n < 1) return null;
    return Math.floor(amount / n);
  }, [form.amount, form.participant_member_ids]);

  const validate = () => {
    const errs = {};
    if (!form.title.trim()) errs.title = 'タイトルは必須です。';
    // Number()は "1e5" のような指数表記も数値として通してしまうため、
    // 半角数字のみの文字列かどうかを別途チェックする
    if (form.amount === '') errs.amount = '金額は必須です。';
    else if (!/^\d+$/.test(form.amount)) errs.amount = '金額は整数で入力してください。';
    else if (Number(form.amount) < 1) errs.amount = '金額は1円以上で入力してください。';
    if (!form.paid_by_member_id) errs.paid_by_member_id = '支払った人は必須です。';
    if (!form.expense_date) errs.expense_date = '支払い日は必須です。';
    if (!form.category) errs.category = 'カテゴリは必須です。';
    if (form.participant_member_ids.length < 1) {
      errs.participant_member_ids = '割り勘対象メンバーを1人以上選択してください。';
    }
    return errs;
  };

  const submit = async () => {
    if (submitting) return; // 二重送信防止
    const errs = validate();
    if (Object.keys(errs).length) {
      setErrors(errs);
      return;
    }
    setSubmitting(true);
    try {
      const amount = Number(form.amount);
      // OCRステータスの確定: 候補から選んだ金額と一致→success / 手入力→manual / レシートなし→none
      let ocrStatus = 'none';
      if (receipt.path) {
        if (receipt.selectedAmount != null && receipt.selectedAmount === amount) {
          ocrStatus = 'success';
        } else if (receipt.status === 'failed' || (receipt.candidates || []).length === 0) {
          ocrStatus = 'failed';
        } else {
          ocrStatus = 'manual';
        }
      }
      const payload = {
        title: form.title.trim(),
        amount,
        category: form.category,
        memo: form.memo || null,
        expense_date: form.expense_date,
        paid_by_member_id: Number(form.paid_by_member_id),
        participant_member_ids: form.participant_member_ids,
        receipt_image_path: receipt.path,
        ocr_text: receipt.ocrText,
        ocr_status: ocrStatus,
      };
      if (isEdit) {
        await api.updateExpense(tripId, { expense_id: Number(expenseId), ...payload });
        toast.show('支払いを更新しました', 'success');
      } else {
        await api.createExpense(tripId, payload);
        toast.show('支払いを登録しました', 'success');
      }
      // 遷移先のホーム画面が古いデータのまま一瞬表示されないよう、反映を待ってから移動する
      await refresh();
      navigate(`/trips/${tripId}`);
    } catch (e) {
      // 通信失敗してもフォーム内容は保持される
      if (e.fields) setErrors(e.fields);
      else setErrors({ _global: e.message });
      toast.show(e.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const doDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await api.deleteExpense(tripId, Number(expenseId));
      toast.show('支払いを削除しました', 'success');
      refresh();
      navigate(`/trips/${tripId}/expenses`);
    } catch (e) {
      toast.show(e.message, 'error');
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  if (!initialLoaded || loadingExpense) {
    return <Layout title={isEdit ? '支払いを編集' : '支払いを追加'}><Loading /></Layout>;
  }

  return (
    <Layout title={isEdit ? '支払いを編集' : '支払いを追加'}>
      <div className="expense-form">
        {errors._global && <p className="field-error card error-card">{errors._global}</p>}

        {/* レシート & OCR */}
        <section className="card">
          <ReceiptUploader
            tripId={tripId}
            receiptPath={receipt.path}
            ocrCandidates={receipt.candidates}
            ocrStatus={receipt.status}
            selectedAmount={receipt.selectedAmount}
            onUploaded={(path) => setReceipt((r) => ({ ...r, path }))}
            onOcrResult={({ status, text, candidates }) =>
              setReceipt((r) => ({
                ...r,
                status,
                ocrText: text !== undefined ? text : r.ocrText,
                candidates: candidates !== undefined ? candidates : r.candidates,
              }))
            }
            onSelectAmount={(amount) => {
              setReceipt((r) => ({ ...r, selectedAmount: amount }));
              set('amount', String(amount));
              toast.show(`金額欄に ${yen(amount)} を反映しました`, 'success');
            }}
            onRemove={() =>
              setReceipt({ path: null, ocrText: null, candidates: [], selectedAmount: null, status: null })
            }
          />
        </section>

        {/* 基本情報 */}
        <section className="card">
          <label className="field">
            <span className="field-label">金額（円）<em>必須</em></span>
            <input
              type="text" inputMode="numeric" pattern="[0-9]*"
              className="input input-amount"
              placeholder="0"
              value={form.amount ? Number(form.amount).toLocaleString('ja-JP') : ''}
              onChange={(e) => set('amount', e.target.value.replace(/[^0-9]/g, '').slice(0, 8))}
            />
            {errors.amount && <p className="field-error">{errors.amount}</p>}
          </label>

          <label className="field">
            <span className="field-label">タイトル<em>必須</em></span>
            <input
              type="text" className="input" placeholder="例: BBQ食材の買い出し"
              value={form.title} maxLength={100}
              onChange={(e) => set('title', e.target.value)}
            />
            {errors.title && <p className="field-error">{errors.title}</p>}
          </label>

          <div className="field">
            <span className="field-label">カテゴリ<em>必須</em></span>
            <div className="category-grid">
              {CATEGORIES.map((c) => (
                <button
                  key={c} type="button"
                  className={`category-chip ${form.category === c ? 'selected' : ''}`}
                  onClick={() => set('category', c)}
                >
                  {c}
                </button>
              ))}
            </div>
            {errors.category && <p className="field-error">{errors.category}</p>}
          </div>

          <div className="field-row">
            <label className="field">
              <span className="field-label">支払った人<em>必須</em></span>
              <select
                className="input"
                value={form.paid_by_member_id}
                onChange={(e) => set('paid_by_member_id', Number(e.target.value))}
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
              {errors.paid_by_member_id && <p className="field-error">{errors.paid_by_member_id}</p>}
            </label>
            <label className="field">
              <span className="field-label">支払い日<em>必須</em></span>
              <input
                type="date" className="input"
                value={form.expense_date}
                onChange={(e) => set('expense_date', e.target.value)}
              />
              {errors.expense_date && <p className="field-error">{errors.expense_date}</p>}
            </label>
          </div>

          <label className="field">
            <span className="field-label">メモ</span>
            <textarea
              className="input" rows={2} placeholder="任意"
              value={form.memo}
              onChange={(e) => set('memo', e.target.value)}
            />
          </label>
        </section>

        {/* 割り勘対象 */}
        <section className="card">
          <h3 className="card-title">誰の分？（割り勘対象）<em>必須</em></h3>
          <MemberCheckList
            members={members}
            selectedIds={form.participant_member_ids}
            onChange={(ids) => set('participant_member_ids', ids)}
            error={errors.participant_member_ids}
          />
          {perPerson != null && (
            <p className="muted small per-person-note">
              1人あたり約 {yen(perPerson)}（端数は自動調整されます）
            </p>
          )}
        </section>

        {/* 変更履歴 (編集時のみ) */}
        {isEdit && logs.length > 0 && (
          <section className="card">
            <h3 className="card-title">変更履歴</h3>
            <ul className="log-list">
              {logs.map((log) => (
                <li key={log.id} className="log-item">
                  <span className={`log-badge log-${log.action}`}>
                    {{ create: '作成', update: '更新', delete: '削除', restore: '復元',
                       ocr_save: 'OCR保存' }[log.action] || log.action}
                  </span>
                  <span>{memberMap[log.member_id]?.name || '不明'}</span>
                  <span className="muted small">{log.created_at}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="form-actions">
          <button
            type="button" className="btn btn-primary btn-block btn-lg"
            onClick={submit} disabled={submitting}
          >
            {submitting ? (isEdit ? '更新中…' : '登録中…') : (isEdit ? '更新する' : '登録する')}
          </button>
          {isEdit && (
            <button
              type="button" className="btn btn-danger-ghost btn-block"
              onClick={() => setConfirmDelete(true)}
            >
              この支払いを削除
            </button>
          )}
          <button
            type="button" className="btn btn-ghost btn-block"
            onClick={() => navigate(-1)} disabled={submitting}
          >
            キャンセル
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="支払いを削除しますか？"
        message={`「${form.title}」（${yen(Number(form.amount) || 0)}）を削除します。精算結果にも反映されます。`}
        confirmLabel="削除する"
        danger
        busy={deleting}
        onConfirm={doDelete}
        onCancel={() => setConfirmDelete(false)}
      />
    </Layout>
  );
}
