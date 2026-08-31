/** 金額を "3,080円" 形式に */
export function yen(amount) {
  const n = Number(amount) || 0;
  return n.toLocaleString('ja-JP') + '円';
}

/** "2026-08-26" → "8/26(水)" */
export function shortDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00');
  if (isNaN(d)) return dateStr;
  const week = ['日', '月', '火', '水', '木', '金', '土'][d.getDay()];
  return `${d.getMonth() + 1}/${d.getDate()}(${week})`;
}

/** "2026-08-26 12:34:56" → "12:34" or "8/26 12:34" */
export function shortDateTime(dtStr) {
  if (!dtStr) return '';
  const d = new Date(dtStr.replace(' ', 'T'));
  if (isNaN(d)) return dtStr;
  const now = new Date();
  const hm = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (d.toDateString() === now.toDateString()) return hm;
  return `${d.getMonth() + 1}/${d.getDate()} ${hm}`;
}

/** 今日の日付 "YYYY-MM-DD" */
export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const CATEGORIES = [
  '食費', 'コンビニ', 'ガソリン', '高速代', '駐車場',
  '宿泊', '観光', '買い出し', 'BBQ', 'その他',
];

export const CATEGORY_ICONS = {
  '食費': '🍽️', 'コンビニ': '🏪', 'ガソリン': '⛽', '高速代': '🛣️',
  '駐車場': '🅿️', '宿泊': '🏨', '観光': '🗺️', '買い出し': '🛒',
  'BBQ': '🍖', 'その他': '💰',
};

/** レシート画像のURL (サブディレクトリ公開時もBASE_URL起点で解決) */
export function receiptUrl(path) {
  return `${import.meta.env.BASE_URL}uploads/receipts/${path}`;
}

/** 招待URL (サブディレクトリ公開対応) */
export function inviteUrl(code) {
  return `${location.origin}${import.meta.env.BASE_URL}join?code=${code}`;
}

export const MEMBER_COLORS = [
  '#4A90D9', '#E2725B', '#4CAF7D', '#B08BC9', '#E8A33D',
  '#5BC8C8', '#D96A9C', '#8B9B4E', '#7B68B5', '#C97B4A',
];
