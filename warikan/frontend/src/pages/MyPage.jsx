/**
 * /trips/:tripId/mypage : マイページ(全メンバー共通)
 *  - 自分のプロフィール(表示名・アイコン色)の確認・編集
 *  - 自分の支払い履歴(支払った / 割り勘対象)
 *  - 参加中の旅行一覧
 *  - 招待リンク / メンバー管理(管理者) / ヘルプ / ログアウト
 *  ※ 「自分が受け取るもの」「自分が支払うもの」の内訳・確定操作は精算ページに集約している
 */
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Layout from '../components/Layout';
import Loading from '../components/Loading';
import ConfirmDialog from '../components/ConfirmDialog';
import { api } from '../api/client';
import { useTripStore } from '../hooks/useTripStore';
import { useAuth } from '../hooks/useAuth';
import { yen, shortDate, MEMBER_COLORS, CATEGORY_ICONS, inviteUrl } from '../utils/format';
import { copyText } from '../utils/settlementText';
import { useToast } from '../hooks/useToast';

export default function MyPage() {
  const { tripId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { trip, me, expenses, initialLoaded, refresh } = useTripStore();
  const { trips, logout: logoutAccount } = useAuth();

  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState(MEMBER_COLORS[0]);
  const [saving, setSaving] = useState(false);

  const [historyTab, setHistoryTab] = useState('all'); // all | paid | shared
  const [helpOpen, setHelpOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);

  const isOwner = Number(me?.is_admin) === 1;
  const otherTrips = trips.filter((t) => String(t.id) !== String(tripId));

  const myHistory = useMemo(() => {
    if (!me) return [];
    const mine = expenses
      .map((e) => {
        const paidByMe = Number(e.paid_by_member_id) === Number(me.id);
        const share = (e.participants || []).find((p) => Number(p.member_id) === Number(me.id));
        const isParticipant = Boolean(share);
        if (!paidByMe && !isParticipant) return null;
        return { expense: e, paidByMe, isParticipant, shareAmount: share ? Number(share.share_amount) : 0 };
      })
      .filter(Boolean)
      .sort((a, b) => (b.expense.expense_date || '').localeCompare(a.expense.expense_date || '')
        || Number(b.expense.id) - Number(a.expense.id));
    if (historyTab === 'paid') return mine.filter((x) => x.paidByMe);
    if (historyTab === 'shared') return mine.filter((x) => x.isParticipant);
    return mine;
  }, [expenses, me, historyTab]);

  if (!initialLoaded || !me) {
    return <Layout title="マイページ"><Loading /></Layout>;
  }

  const openEdit = () => {
    setEditName(me.name);
    setEditColor(me.icon_color);
    setEditOpen(true);
  };

  const saveProfile = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await api.updateMember(tripId, { member_id: me.id, name: editName, icon_color: editColor });
      toast.show('プロフィールを更新しました', 'success');
      setEditOpen(false);
      refresh();
    } catch (e) {
      toast.show(e.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const copyInvite = async () => {
    const ok = await copyText(
      `「${trip.name}」の割り勘に参加してください！\n${inviteUrl(trip.invite_code)}\n招待コード: ${trip.invite_code}`
    );
    toast.show(ok ? '招待リンクをコピーしました' : 'コピーに失敗しました', ok ? 'success' : 'error');
  };

  const logout = async () => {
    await logoutAccount();
    toast.show('ログアウトしました', 'success');
    navigate('/login');
  };

  return (
    <Layout title="マイページ">
      {/* プロフィール */}
      <section className="card">
        <div className="mypage-profile">
          <span className="mypage-avatar" style={{ backgroundColor: me.icon_color }}>
            {me.name?.slice(0, 2)}
          </span>
          <span className="mypage-name">
            {me.name}
            {isOwner && <span className="tag tag-owner" style={{ marginLeft: 6 }}>管理者</span>}
          </span>
          <button type="button" className="btn btn-small btn-ghost" onClick={openEdit}>
            プロフィールを編集
          </button>
        </div>
      </section>

      {/* 自分の支払い履歴 */}
      <section className="card">
        <h3 className="card-title">自分の支払い履歴</h3>
        <div className="history-tabs">
          <button type="button" className={`history-tab ${historyTab === 'all' ? 'active' : ''}`} onClick={() => setHistoryTab('all')}>すべて</button>
          <button type="button" className={`history-tab ${historyTab === 'paid' ? 'active' : ''}`} onClick={() => setHistoryTab('paid')}>支払った</button>
          <button type="button" className={`history-tab ${historyTab === 'shared' ? 'active' : ''}`} onClick={() => setHistoryTab('shared')}>割り勘対象</button>
        </div>
        {myHistory.length === 0 ? (
          <p className="muted center empty-note">該当する支払いがありません。</p>
        ) : (
          <div>
            {myHistory.map(({ expense: e, paidByMe, isParticipant, shareAmount }) => (
              <Link key={e.id} to={`/trips/${tripId}/expenses/${e.id}/edit`} className="history-item" style={{ color: 'inherit' }}>
                <div className="history-main">
                  <div className="history-title">
                    {CATEGORY_ICONS[e.category] || '💰'} {e.title}
                  </div>
                  <div className="muted small">{shortDate(e.expense_date)}・{e.category}</div>
                </div>
                <div className="history-right">
                  <div className="history-amount">{yen(e.amount)}</div>
                  <div className="small badge-group">
                    {paidByMe && <span className="badge badge-paid">支払った</span>}
                    {isParticipant && <span className="badge badge-unpaid">割り勘対象 {yen(shareAmount)}</span>}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* メニュー */}
      <section className="card">
        <div className="menu-list">
          <div className="menu-item">
            <span className="menu-icon" aria-hidden="true">🧳</span>
            <span className="menu-label">参加中の旅行</span>
            <span className="menu-value">{otherTrips.length + 1}件</span>
          </div>
          {otherTrips.map((t) => (
            <Link key={t.id} to={`/trips/${t.id}`} className="menu-item">
              <span className="menu-icon" aria-hidden="true">・</span>
              <span className="menu-label">{t.name}</span>
              <span className="menu-value">{shortDate(t.start_date)}〜</span>
            </Link>
          ))}
          <button type="button" className="menu-item" onClick={copyInvite}>
            <span className="menu-icon" aria-hidden="true">🔗</span>
            <span className="menu-label">招待リンクをコピー</span>
            <span className="menu-value">コード: {trip?.invite_code}</span>
          </button>
          {isOwner && (
            <Link to={`/trips/${tripId}/members`} className="menu-item">
              <span className="menu-icon" aria-hidden="true">👥</span>
              <span className="menu-label">メンバー管理（管理者）</span>
              <span className="menu-value">›</span>
            </Link>
          )}
          <button type="button" className="menu-item" onClick={() => setHelpOpen(true)}>
            <span className="menu-icon" aria-hidden="true">❓</span>
            <span className="menu-label">ヘルプ・使い方</span>
            <span className="menu-value">›</span>
          </button>
          <button type="button" className="menu-item menu-danger" onClick={() => setLogoutOpen(true)}>
            <span className="menu-icon" aria-hidden="true">🚪</span>
            <span className="menu-label">ログアウト</span>
          </button>
        </div>
      </section>

      {/* プロフィール編集 */}
      {editOpen && (
        <div className="dialog-overlay" onClick={() => setEditOpen(false)}>
          <div className="dialog" onClick={(e) => e.stopPropagation()}>
            <h3 className="dialog-title">プロフィール編集</h3>
            <label className="field">
              <span className="field-label">表示名<em>必須</em></span>
              <input
                type="text" className="input" value={editName}
                onChange={(e) => setEditName(e.target.value)} maxLength={50}
              />
            </label>
            <div className="field">
              <span className="field-label">色（自分のアイコン色）</span>
              <div className="color-picker">
                {MEMBER_COLORS.map((c) => (
                  <button
                    key={c} type="button"
                    className={`color-swatch ${editColor === c ? 'selected' : ''}`}
                    style={{ backgroundColor: c }}
                    onClick={() => setEditColor(c)}
                    aria-label={`色 ${c}`}
                  />
                ))}
              </div>
            </div>
            <div className="dialog-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setEditOpen(false)}>
                キャンセル
              </button>
              <button
                type="button" className="btn btn-primary"
                onClick={saveProfile} disabled={saving || !editName.trim()}
              >
                {saving ? '保存中…' : '保存'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ヘルプ */}
      {helpOpen && (
        <div className="dialog-overlay" onClick={() => setHelpOpen(false)}>
          <div className="dialog" onClick={(e) => e.stopPropagation()}>
            <h3 className="dialog-title">使い方</h3>
            <div className="dialog-message" style={{ textAlign: 'left' }}>
              <p><strong>1. 支払いを登録</strong><br />
                ホームの「＋支払いを追加」から。レシートを撮ると金額候補が表示され、
                タップで金額欄に反映できます（読み取れない場合は手入力でOK）。</p>
              <p><strong>2. 割り勘対象を選ぶ</strong><br />
                全員で割る以外に、「バイク組だけ」「泊まる人だけ」など
                支払いごとに対象を選べます。</p>
              <p><strong>3. 自動で同期</strong><br />
                登録した支払いは数秒で全員のスマホに反映されます。</p>
              <p><strong>4. 最後に精算</strong><br />
                精算タブで「誰が誰にいくら払うか」が最少回数で計算されます。
                LINE用テキストのコピーもできます。</p>
            </div>
            <div className="dialog-actions">
              <button type="button" className="btn btn-primary" onClick={() => setHelpOpen(false)}>
                閉じる
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={logoutOpen}
        title="ログアウトしますか？"
        message="アカウントからログアウトします。再度使うにはユーザー名とパスワードでログインし直してください。"
        confirmLabel="ログアウト"
        danger
        onConfirm={logout}
        onCancel={() => setLogoutOpen(false)}
      />
    </Layout>
  );
}
