/**
 * /trips/:tripId/settlement : 精算結果
 * 支払い/受け取りごとの内訳(支払いタイトル単位)。
 * 受け取り確認は受け取る本人だけが行え、確定すると変更不可。
 * 支払い側にはその確認結果を状態表示するのみ(自分では操作不可)。
 * 各メンバーの支払計/負担額/差額、LINE共有コピー
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import Layout from '../components/Layout';
import Loading from '../components/Loading';
import MemberBadge from '../components/MemberBadge';
import ConfirmDialog from '../components/ConfirmDialog';
import Accordion from '../components/Accordion';
import { api } from '../api/client';
import { useTripStore } from '../hooks/useTripStore';
import { yen } from '../utils/format';
import { buildSettlementText, copyText } from '../utils/settlementText';
import { useToast } from '../hooks/useToast';

export default function SettlementPage() {
  const { tripId, trip, memberMap, expenses, me, refresh } = useTripStore();
  const toast = useToast();

  // 支払いの内訳: 自分が参加している支払いについて、支払った人ごとに
  // 自分の負担額を支払いごとに列挙する(送金回数最適化を経由しない、素の内訳)。
  // 受け取り確認は相手(支払った本人)側の操作なので、ここでは状態を表示のみ行う。
  const myPayables = useMemo(() => {
    if (!me) return [];
    const items = [];
    for (const e of expenses) {
      if (Number(e.paid_by_member_id) === Number(me.id)) continue;
      const share = (e.participants || []).find((p) => Number(p.member_id) === Number(me.id));
      if (!share || Number(share.share_amount) <= 0) continue;
      if ((share.status || 'unpaid') === 'paid') continue;
      items.push({
        expense: e,
        amount: Number(share.share_amount),
        status: share.status || 'unpaid',
        settledAt: share.settled_at,
      });
    }
    return items.sort((a, b) => (b.expense.expense_date || '').localeCompare(a.expense.expense_date || ''));
  }, [expenses, me]);
  const myPayablesTotal = myPayables.reduce((sum, x) => sum + x.amount, 0);

  // 受け取りの内訳: 自分が支払った支払いについて、他の参加者それぞれの負担額を
  // 支払いごとに列挙する(送金回数最適化を経由しない、素の内訳)。各行を個別に受け取り確定できる。
  const myReceivables = useMemo(() => {
    if (!me) return [];
    const items = [];
    for (const e of expenses) {
      if (Number(e.paid_by_member_id) !== Number(me.id)) continue;
      for (const p of e.participants || []) {
        if (Number(p.member_id) === Number(me.id)) continue;
        const amount = Number(p.share_amount);
        if (amount <= 0) continue;
        if ((p.status || 'unpaid') === 'paid') continue;
        items.push({
          expenseMemberId: p.id,
          expense: e,
          member: memberMap[p.member_id],
          amount,
          status: p.status || 'unpaid',
          settledAt: p.settled_at,
        });
      }
    }
    return items.sort((a, b) => (b.expense.expense_date || '').localeCompare(a.expense.expense_date || ''));
  }, [expenses, me, memberMap]);
  const myReceivablesTotal = myReceivables.reduce((sum, x) => sum + x.amount, 0);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [itemBusyId, setItemBusyId] = useState(null);
  const [itemConfirmTarget, setItemConfirmTarget] = useState(null);

  const askConfirmReceiveItem = (item) => {
    if (itemBusyId) return;
    setItemConfirmTarget(item);
  };

  const confirmReceiveItem = async () => {
    const item = itemConfirmTarget;
    setItemConfirmTarget(null);
    if (!item) return;
    setItemBusyId(item.expenseMemberId);
    try {
      await api.markParticipantPaid(tripId, item.expenseMemberId);
      await refresh();
      toast.show('受け取り済みにしました', 'success');
    } catch (e) {
      toast.show(e.message, 'error');
    } finally {
      setItemBusyId(null);
    }
  };

  const load = useCallback(async () => {
    setError(null);
    try {
      const result = await api.getSettlement(tripId);
      setData(result);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [tripId]);

  useEffect(() => { load(); }, [load, expenses.length]);

  const copyForLine = async () => {
    if (!data) return;
    const text = buildSettlementText(trip, data.members, data.settlements, memberMap);
    const ok = await copyText(text);
    toast.show(ok ? '精算結果をコピーしました。LINEに貼り付けてください' : 'コピーに失敗しました', ok ? 'success' : 'error');
  };

  if (loading) return <Layout title="精算結果"><Loading /></Layout>;

  if (error) {
    return (
      <Layout title="精算結果">
        <div className="card error-card">
          <p>{error}</p>
          <button type="button" className="btn btn-primary" onClick={() => { setLoading(true); load(); }}>
            再試行
          </button>
        </div>
      </Layout>
    );
  }

  const { members: memberSummaries } = data;

  return (
    <Layout title="精算結果">
      <section className="card">
        <Accordion
          title="支払いの内訳"
          right={<span className="claim-total">合計 {yen(myPayablesTotal)}</span>}
          defaultOpen={false}
        >
          <p className="muted small">
            相手が受け取ったことを確認すると「受け取り済み」に変わります(自分では操作できません)。
          </p>
          {myPayables.length === 0 ? (
            <p className="muted center empty-note">支払うものはありません 🎉</p>
          ) : (
            <ul className="claim-list">
              {myPayables.map(({ expense: e, amount, status, settledAt }) => {
                const payer = memberMap[e.paid_by_member_id];
                const isPaid = status === 'paid';
                return (
                  <li key={e.id} className={`claim-item ${isPaid ? 'paid' : ''}`}>
                    <MemberBadge member={payer} size="sm" />
                    <span className="claim-text">
                      <strong>{payer?.name || '?'}</strong>に「{e.title}」として
                      {isPaid && settledAt && (
                        <span className="muted small claim-settled-note"><br />受け取り確認日時: {settledAt}</span>
                      )}
                    </span>
                    <span className="claim-right">
                      <span className="claim-amount">{yen(amount)}</span>
                      {isPaid
                        ? <span className="badge badge-paid">✓ 受け取り済み</span>
                        : <span className="badge badge-unpaid">未確認</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Accordion>
      </section>

      <section className="card">
        <Accordion
          title="受け取りの内訳"
          right={<span className="claim-total">合計 {yen(myReceivablesTotal)}</span>}
          defaultOpen={false}
        >
          <p className="muted small">
            受け取ったら「受け取り済みにする」を押してください。確定すると元に戻せません。
          </p>
          {myReceivables.length === 0 ? (
            <p className="muted center empty-note">受け取るものはありません 🎉</p>
          ) : (
            <ul className="claim-list">
              {myReceivables.map((item) => {
                const { expenseMemberId, expense: e, member, amount, status, settledAt } = item;
                const isPaid = status === 'paid';
                return (
                  <li key={expenseMemberId} className={`claim-item ${isPaid ? 'paid' : ''}`}>
                    <MemberBadge member={member} size="sm" />
                    <span className="claim-text">
                      <strong>{member?.name || '?'}</strong>から「{e.title}」として
                      {isPaid && settledAt && (
                        <span className="muted small claim-settled-note"><br />受け取り日時: {settledAt}</span>
                      )}
                    </span>
                    <span className="claim-right">
                      <span className="claim-amount">{yen(amount)}</span>
                      {isPaid ? (
                        <span className="badge badge-paid">✓ 受け取り済み</span>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-small btn-warning-outline"
                          onClick={() => askConfirmReceiveItem(item)}
                          disabled={itemBusyId === expenseMemberId}
                        >
                          {itemBusyId === expenseMemberId ? '…' : '受け取り済みにする'}
                        </button>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Accordion>
        <button type="button" className="btn btn-primary btn-block" onClick={copyForLine}>
          📋 精算結果をコピー（LINE用）
        </button>
      </section>

      <section className="card">
        <h3 className="card-title">メンバーごとの収支</h3>
        <table className="summary-table">
          <thead>
            <tr>
              <th>メンバー</th>
              <th>支払った</th>
              <th>負担額</th>
              <th>差額</th>
            </tr>
          </thead>
          <tbody>
            {memberSummaries.map((m) => (
              <tr key={m.member_id}>
                <td>
                  <span className="table-member">
                    <MemberBadge member={memberMap[m.member_id] || m} size="sm" />
                    {m.name}
                  </span>
                </td>
                <td className="num">{yen(m.paid)}</td>
                <td className="num">{yen(m.owes)}</td>
                <td className={`num ${m.balance > 0 ? 'positive' : m.balance < 0 ? 'negative' : ''}`}>
                  {m.balance > 0 ? '+' : ''}{yen(m.balance)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted small">
          ＋は受け取る側、−は支払う側です。送金回数が最少になるよう計算しています。
        </p>
      </section>

      <ConfirmDialog
        open={Boolean(itemConfirmTarget)}
        title="受け取り済みにしますか？"
        message={
          itemConfirmTarget
            ? `${itemConfirmTarget.member?.name || '?'} から「${itemConfirmTarget.expense.title}」として ${yen(itemConfirmTarget.amount)} を受け取ったことにします。この操作は取り消せません。`
            : ''
        }
        confirmLabel="受け取り済みにする"
        danger
        busy={itemBusyId === itemConfirmTarget?.expenseMemberId}
        onConfirm={confirmReceiveItem}
        onCancel={() => setItemConfirmTarget(null)}
      />
    </Layout>
  );
}

