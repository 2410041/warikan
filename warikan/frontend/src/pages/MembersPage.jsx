/**
 * /trips/:tripId/members : メンバー管理
 * 追加 / 編集(名前・色) / 削除(論理) / 管理者設定 / 招待リンク共有
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import Layout from '../components/Layout';
import Loading from '../components/Loading';
import MemberBadge from '../components/MemberBadge';
import ConfirmDialog from '../components/ConfirmDialog';
import { api } from '../api/client';
import { useTripStore } from '../hooks/useTripStore';
import { MEMBER_COLORS, inviteUrl } from '../utils/format';
import { copyText } from '../utils/settlementText';
import { useToast } from '../hooks/useToast';

export default function MembersPage() {
  const { tripId, trip, members, me, refresh, initialLoaded } = useTripStore();
  const toast = useToast();
  const isOwner = Number(me?.is_admin) === 1;

  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState(MEMBER_COLORS[1]);
  const [busy, setBusy] = useState(false);

  const [editing, setEditing] = useState(null); // member object
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState('');

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [unclaimTarget, setUnclaimTarget] = useState(null); // member object
  const [unclaiming, setUnclaiming] = useState(false);

  if (!initialLoaded) return <Layout title="メンバー"><Loading /></Layout>;

  // 一般メンバーには自分の情報のみ表示 (メンバー管理は管理者専用)
  if (!isOwner) {
    return (
      <Layout title="メンバー">
        <section className="card">
          <h3 className="card-title">自分の情報</h3>
          <div className="member-manage-list">
            {me && (
              <div className="member-manage-item">
                <MemberBadge member={me} />
                <div className="member-manage-info">
                  <span className="member-manage-name">
                    {me.name}<span className="tag">自分</span>
                  </span>
                </div>
              </div>
            )}
          </div>
          <p className="muted small" style={{ marginTop: 10 }}>
            🔒 他のメンバーの一覧はここには表示されません。<br />
            プロフィールの編集はマイページから行えます。<br />
            メンバーの管理・編集は管理者のみが行えます。
          </p>
        </section>
        <section className="card">
          <Link to={`/trips/${trip?.id}/mypage`} className="btn btn-outline btn-block">
            マイページへ
          </Link>
        </section>
      </Layout>
    );
  }

  const copyInvite = async () => {
    const ok = await copyText(
      `「${trip.name}」の割り勘に参加してください！\n${inviteUrl(trip.invite_code)}\n招待コード: ${trip.invite_code}`
    );
    toast.show(ok ? '招待リンクをコピーしました' : 'コピーに失敗しました', ok ? 'success' : 'error');
  };

  const addMember = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const data = await api.createMember(tripId, { name: newName, icon_color: newColor });
      if (data.warning) toast.show(data.warning, 'info');
      else toast.show('メンバーを追加しました', 'success');
      setNewName('');
      setAdding(false);
      refresh();
    } catch (e) {
      if (e.code === 'DUPLICATE_NAME') {
        if (confirm(e.message + '\nそれでも追加しますか？')) {
          try {
            await api.createMember(tripId, { name: newName, icon_color: newColor, force: true });
            toast.show('メンバーを追加しました', 'success');
            setNewName('');
            setAdding(false);
            refresh();
          } catch (e2) {
            toast.show(e2.message, 'error');
          }
        }
      } else {
        toast.show(e.message, 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (m) => {
    setEditing(m);
    setEditName(m.name);
    setEditColor(m.icon_color);
  };

  const saveEdit = async () => {
    if (busy || !editing) return;
    setBusy(true);
    try {
      await api.updateMember(tripId, {
        member_id: editing.id,
        name: editName,
        icon_color: editColor,
      });
      toast.show('メンバーを更新しました', 'success');
      setEditing(null);
      refresh();
    } catch (e) {
      toast.show(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const toggleOwner = async (m) => {
    if (busy) return;
    setBusy(true);
    try {
      await api.updateMember(tripId, {
        member_id: m.id,
        is_admin: Number(m.is_admin) === 1 ? 0 : 1,
      });
      refresh();
    } catch (e) {
      toast.show(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const doDelete = async () => {
    if (deleting || !deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteMember(tripId, deleteTarget.id);
      toast.show('メンバーを削除しました', 'success');
      setDeleteTarget(null);
      refresh();
    } catch (e) {
      toast.show(e.message, 'error');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const doUnclaim = async () => {
    if (unclaiming || !unclaimTarget) return;
    setUnclaiming(true);
    try {
      await api.updateMember(tripId, { member_id: unclaimTarget.id, unclaim: true });
      toast.show(`「${unclaimTarget.name}」の紐付けを解除しました`, 'success');
      setUnclaimTarget(null);
      refresh();
    } catch (e) {
      toast.show(e.message, 'error');
      setUnclaimTarget(null);
    } finally {
      setUnclaiming(false);
    }
  };

  return (
    <Layout title="メンバー">
      <section className="card">
        <div className="card-header-row">
          <h3 className="card-title">メンバー（{members.length}人）</h3>
          <button type="button" className="btn btn-small btn-ghost" onClick={copyInvite}>
            🔗 招待リンク
          </button>
        </div>
        <p className="muted small">招待コード: <strong>{trip?.invite_code}</strong></p>

        <div className="member-manage-list">
          {members.map((m) => (
            <div key={m.id} className="member-manage-item">
              <MemberBadge member={m} />
              <div className="member-manage-info">
                <span className="member-manage-name">
                  {m.name}
                  {me?.id === m.id && <span className="tag">自分</span>}
                  {Number(m.is_admin) === 1 && <span className="tag tag-owner">管理者</span>}
                </span>
              </div>
              <div className="member-manage-actions">
                {(me?.id === m.id || isOwner) && (
                  <button type="button" className="btn btn-small btn-ghost" onClick={() => startEdit(m)}>
                    編集
                  </button>
                )}
                {isOwner && me?.id !== m.id && (
                  <>
                    <button type="button" className="btn btn-small btn-ghost" onClick={() => toggleOwner(m)}>
                      {Number(m.is_admin) === 1 ? '管理者解除' : '管理者にする'}
                    </button>
                    {m.user_id !== null && (
                      <button
                        type="button" className="btn btn-small btn-ghost"
                        onClick={() => setUnclaimTarget(m)}
                      >
                        紐付け解除
                      </button>
                    )}
                    <button
                      type="button" className="btn btn-small btn-danger-ghost"
                      onClick={() => setDeleteTarget(m)}
                    >
                      削除
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="card">
        {!adding ? (
          <button type="button" className="btn btn-outline btn-block" onClick={() => setAdding(true)}>
            ＋ メンバーを追加（本人がいない場合）
          </button>
        ) : (
          <div>
            <h3 className="card-title">メンバーを追加</h3>
            <p className="muted small">
              ※ スマホを持っていない人などを代理で追加できます。本人が後から
              招待コードで参加する際に「代理登録されたメンバーを引き継ぐ」でこの名前を選べば、
              同じメンバーを使えます。
            </p>
            <label className="field">
              <span className="field-label">名前</span>
              <input
                type="text" className="input" value={newName}
                onChange={(e) => setNewName(e.target.value)} maxLength={50}
                placeholder="例: はなこ"
              />
            </label>
            <div className="field">
              <span className="field-label">色</span>
              <div className="color-picker">
                {MEMBER_COLORS.map((c) => (
                  <button
                    key={c} type="button"
                    className={`color-swatch ${newColor === c ? 'selected' : ''}`}
                    style={{ backgroundColor: c }}
                    onClick={() => setNewColor(c)}
                    aria-label={`色 ${c}`}
                  />
                ))}
              </div>
            </div>
            <div className="dialog-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setAdding(false)}>
                キャンセル
              </button>
              <button
                type="button" className="btn btn-primary"
                onClick={addMember} disabled={busy || !newName.trim()}
              >
                {busy ? '追加中…' : '追加する'}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 編集モーダル */}
      {editing && (
        <div className="dialog-overlay" onClick={() => setEditing(null)}>
          <div className="dialog" onClick={(e) => e.stopPropagation()}>
            <h3 className="dialog-title">メンバーを編集</h3>
            <label className="field">
              <span className="field-label">名前</span>
              <input
                type="text" className="input" value={editName}
                onChange={(e) => setEditName(e.target.value)} maxLength={50}
              />
            </label>
            <div className="field">
              <span className="field-label">色</span>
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
              <button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>
                キャンセル
              </button>
              <button
                type="button" className="btn btn-primary"
                onClick={saveEdit} disabled={busy || !editName.trim()}
              >
                {busy ? '保存中…' : '保存'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="メンバーを削除しますか？"
        message={`「${deleteTarget?.name}」を削除します。支払いデータに含まれるメンバーは削除できません。`}
        confirmLabel="削除する"
        danger
        busy={deleting}
        onConfirm={doDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(unclaimTarget)}
        title="紐付けを解除しますか？"
        message={`「${unclaimTarget?.name}」を現在のアカウントから切り離し、未紐付けの状態に戻します。別のアカウントが招待コードから改めてこの名前を選べるようになります。`}
        confirmLabel="解除する"
        danger
        busy={unclaiming}
        onConfirm={doUnclaim}
        onCancel={() => setUnclaimTarget(null)}
      />
    </Layout>
  );
}
