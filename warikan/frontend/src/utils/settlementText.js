/**
 * LINE共有用の精算結果テキストを生成する。
 */
import { yen } from './format';

export function buildSettlementText(trip, memberSummaries, settlements, memberMap) {
  const lines = [];
  lines.push(`【${trip?.name || '旅行'} 精算結果】`);

  if (settlements.length === 0) {
    lines.push('精算の必要はありません🎉');
  } else {
    for (const s of settlements) {
      const from = memberMap[s.from_member_id]?.name || '?';
      const to = memberMap[s.to_member_id]?.name || '?';
      const paid = s.status === 'paid' ? '（精算済み）' : '';
      lines.push(`${from} → ${to}：${yen(s.amount)}${paid}`);
    }
  }

  lines.push('');
  lines.push('支払い合計');
  for (const m of memberSummaries) {
    lines.push(`${m.name}：${yen(m.paid)}`);
  }

  return lines.join('\n');
}

/** クリップボードへコピー (フォールバック付き) */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}
