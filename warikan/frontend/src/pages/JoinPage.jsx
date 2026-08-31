/**
 * /join : 招待コード or 招待URL(?code=XXXX)で旅行に参加する。
 * ログイン済みのアカウントが対象(未ログインなら/loginへ誘導)。
 *  1. コード入力 → 旅行情報とメンバー一覧を表示
 *  2. 「新しいメンバーとして参加」or「代理登録されたメンバーを引き継ぐ」を選ぶ
 *     ※ 名前の一意性は同じ旅行グループ内のみ(trip_id単位。バックエンド trips/join.php 側で判定)
 */
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../hooks/useAuth';
import { MEMBER_COLORS, shortDate } from '../utils/format';
import { useToast } from '../hooks/useToast';
import MemberBadge from '../components/MemberBadge';

export default function JoinPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { refresh: refreshAuth } = useAuth();

  const [code, setCode] = useState(searchParams.get('code') || '');
  const [inviteInfo, setInviteInfo] = useState(null);
  const [loadingInfo, setLoadingInfo] = useState(false);
  const [error, setError] = useState(null);

  const [mode, setMode] = useState('new'); // new | claim
  const [name, setName] = useState('');
  const [color, setColor] = useState(MEMBER_COLORS[0]);
  const [claimMemberId, setClaimMemberId] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const unclaimedMembers = inviteInfo?.members.filter((m) => m.user_id === null) || [];

  const lookup = async (codeValue) => {
    const c = (codeValue || '').trim().toUpperCase();
    if (!c) return;
    setLoadingInfo(true);
    setError(null);
    try {
      const data = await api.getInviteInfo(c);
      setInviteInfo(data);
    } catch (e) {
      setInviteInfo(null);
      setError(e.message);
    } finally {
      setLoadingInfo(false);
    }
  };

  // URLにコードが付いていれば自動で照会
  useEffect(() => {
    if (searchParams.get('code')) lookup(searchParams.get('code'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const join = async () => {
    if (submitting || !inviteInfo) return;
    setError(null);

    const payload = { invite_code: inviteInfo.trip.invite_code };
    if (mode === 'claim') {
      if (!claimMemberId) {
        setError('引き継ぐメンバーを選択してください。');
        return;
      }
      payload.member_id = claimMemberId;
    } else {
      if (!name.trim()) {
        setError('表示名を入力してください。');
        return;
      }
      payload.member_name = name.trim();
      payload.member_color = color;
    }

    setSubmitting(true);
    try {
      const data = await api.joinTrip(payload);
      await refreshAuth();
      toast.show(`「${data.trip.name}」に参加しました`, 'success');
      navigate(`/trips/${data.trip.id}`);
    } catch (e) {
      if (e.code === 'DUPLICATE_NAME') {
        setError(e.message);
      } else if (e.code === 'ALREADY_CLAIMED') {
        setError(e.message);
      } else {
        setError(e.message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="page-simple">
      <header className="simple-header">
        <h1>旅の割り勘</h1>
        <p>招待コードを入力して旅行に参加しましょう</p>
      </header>

      <div className="card">
        <label className="field">
          <span className="field-label">招待コード</span>
          <div className="code-input-row">
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="例: ABCD2345"
              maxLength={8}
              autoCapitalize="characters"
              autoComplete="off"
              className="input input-code"
            />
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => lookup(code)}
              disabled={loadingInfo || !code.trim()}
            >
              {loadingInfo ? '確認中…' : '確認'}
            </button>
          </div>
        </label>
        {error && <p className="field-error">{error}</p>}
      </div>

      {inviteInfo && (
        <div className="card">
          <h2 className="card-title">{inviteInfo.trip.name}</h2>
          <p className="muted">
            {shortDate(inviteInfo.trip.start_date)} 〜 {shortDate(inviteInfo.trip.end_date)}
          </p>

          {unclaimedMembers.length > 0 && (
            <div className="segmented">
              <button
                type="button"
                className={mode === 'new' ? 'active' : ''}
                onClick={() => { setMode('new'); setError(null); }}
              >
                新しく参加
              </button>
              <button
                type="button"
                className={mode === 'claim' ? 'active' : ''}
                onClick={() => { setMode('claim'); setError(null); }}
              >
                代理登録されたメンバーを引き継ぐ
              </button>
            </div>
          )}

          {mode === 'new' ? (
            <>
              <label className="field">
                <span className="field-label">表示名(ニックネーム)</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="例: たろう"
                  maxLength={50}
                  className="input"
                />
                <p className="muted small">
                  ※ この旅行グループ内で同じ名前はすでに登録できません(別の旅行グループなら同じ名前でもOKです)。
                </p>
              </label>
              <div className="field">
                <span className="field-label">自分の色</span>
                <div className="color-picker">
                  {MEMBER_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`color-swatch ${color === c ? 'selected' : ''}`}
                      style={{ backgroundColor: c }}
                      onClick={() => setColor(c)}
                      aria-label={`色 ${c}`}
                    />
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="field">
              <span className="field-label">自分の名前を選択</span>
              <div className="member-select-list">
                {unclaimedMembers.map((m) => (
                  <label
                    key={m.id}
                    className={`member-check ${claimMemberId === m.id ? 'checked' : ''}`}
                  >
                    <input
                      type="radio"
                      name="claim-member"
                      checked={claimMemberId === m.id}
                      onChange={() => setClaimMemberId(m.id)}
                    />
                    <MemberBadge member={m} size="sm" />
                    <span className="member-check-name">{m.name}</span>
                  </label>
                ))}
              </div>
              <p className="muted small">
                ※ 管理者が代理で追加した(まだ本人が使っていない)メンバー名だけが選べます。
              </p>
            </div>
          )}

          <button
            type="button"
            className="btn btn-primary btn-block"
            onClick={join}
            disabled={submitting}
          >
            {submitting ? '参加中…' : 'この旅行に参加する'}
          </button>
        </div>
      )}

      <p className="center muted">
        旅行をつくる場合は <Link to="/trips">旅行一覧</Link> から
      </p>
    </div>
  );
}
