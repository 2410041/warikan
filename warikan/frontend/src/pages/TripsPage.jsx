/**
 * /trips : ログイン中アカウントが参加している旅行の一覧 + 新規旅行作成
 */
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../hooks/useAuth';
import { MEMBER_COLORS, shortDate, today } from '../utils/format';
import { useToast } from '../hooks/useToast';

export default function TripsPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const { trips, refresh: refreshAuth } = useAuth();

  const [showForm, setShowForm] = useState(trips.length === 0);
  const [form, setForm] = useState({
    name: '',
    start_date: today(),
    end_date: today(),
    member_name: '',
    member_color: MEMBER_COLORS[0],
  });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const create = async () => {
    if (submitting) return;
    setErrors({});
    setSubmitting(true);
    try {
      const data = await api.createTrip(form);
      await refreshAuth();
      toast.show('旅行を作成しました', 'success');
      navigate(`/trips/${data.trip.id}`);
    } catch (e) {
      if (e.fields) setErrors(e.fields);
      else setErrors({ _global: e.message });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="page-simple">
      <header className="simple-header">
        <h1>旅の割り勘</h1>
        <p>旅行を選ぶか、新しくつくりましょう</p>
      </header>

      {trips.length > 0 && (
        <div className="card">
          <h2 className="card-title">参加中の旅行</h2>
          <div className="trip-list">
            {trips.map((t) => (
              <Link key={t.id} to={`/trips/${t.id}`} className="trip-list-item">
                <div>
                  <div className="trip-list-name">{t.name}</div>
                  <div className="muted small">
                    {shortDate(t.start_date)} 〜 {shortDate(t.end_date)}・{t.member.name}として参加
                  </div>
                </div>
                <span className="chevron" aria-hidden="true">›</span>
              </Link>
            ))}
          </div>
        </div>
      )}

      <div className="card">
        <button
          type="button"
          className="card-toggle"
          onClick={() => setShowForm((v) => !v)}
        >
          <h2 className="card-title">＋ 新しい旅行をつくる</h2>
        </button>

        {showForm && (
          <div className="trip-form">
            {errors._global && <p className="field-error">{errors._global}</p>}
            <label className="field">
              <span className="field-label">旅行名</span>
              <input
                type="text" className="input" placeholder="例: 白浜旅行"
                value={form.name} onChange={(e) => set('name', e.target.value)} maxLength={100}
              />
              {errors.name && <p className="field-error">{errors.name}</p>}
            </label>
            <div className="field-row">
              <label className="field">
                <span className="field-label">開始日</span>
                <input
                  type="date" className="input"
                  value={form.start_date} onChange={(e) => set('start_date', e.target.value)}
                />
                {errors.start_date && <p className="field-error">{errors.start_date}</p>}
              </label>
              <label className="field">
                <span className="field-label">終了日</span>
                <input
                  type="date" className="input"
                  value={form.end_date} onChange={(e) => set('end_date', e.target.value)}
                />
                {errors.end_date && <p className="field-error">{errors.end_date}</p>}
              </label>
            </div>
            <label className="field">
              <span className="field-label">あなたの表示名</span>
              <input
                type="text" className="input" placeholder="例: たろう"
                value={form.member_name} onChange={(e) => set('member_name', e.target.value)} maxLength={50}
              />
              {errors.member_name && <p className="field-error">{errors.member_name}</p>}
            </label>
            <div className="field">
              <span className="field-label">自分の色</span>
              <div className="color-picker">
                {MEMBER_COLORS.map((c) => (
                  <button
                    key={c} type="button"
                    className={`color-swatch ${form.member_color === c ? 'selected' : ''}`}
                    style={{ backgroundColor: c }}
                    onClick={() => set('member_color', c)}
                    aria-label={`色 ${c}`}
                  />
                ))}
              </div>
            </div>
            <button
              type="button" className="btn btn-primary btn-block"
              onClick={create} disabled={submitting}
            >
              {submitting ? '作成中…' : '旅行を作成'}
            </button>
          </div>
        )}
      </div>

      <p className="center muted">
        招待コードをもらった人は <Link to="/join">こちらから参加</Link>
      </p>
    </div>
  );
}
