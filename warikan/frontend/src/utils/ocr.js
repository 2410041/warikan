/**
 * レシートOCR (ブラウザ内 Tesseract.js)
 * OCRテキストから金額候補を抽出し、「合計っぽい」等のラベルを付けて返す。
 * ※ 完全自動登録はしない。候補はユーザーが選択して初めて金額欄に反映される。
 */
import { createWorker } from 'tesseract.js';

let workerPromise = null;

/** Tesseractワーカーを遅延生成(初回のみ言語データをロード) */
function getWorker() {
  if (!workerPromise) {
    workerPromise = createWorker(['jpn', 'eng']).catch((e) => {
      workerPromise = null;
      throw e;
    });
  }
  return workerPromise;
}

/**
 * 画像ファイルをOCRして金額候補を返す。
 * @returns {Promise<{text: string, candidates: Array<{amount:number,label:string,priority:number}>}>}
 */
export async function runReceiptOcr(file, onProgress) {
  const worker = await getWorker();
  if (onProgress) onProgress('解析中…');
  const { data } = await worker.recognize(file);
  const text = data.text || '';
  return { text, candidates: extractAmountCandidates(text) };
}

const LABEL_RULES = [
  { pattern: /合計|ご合計|ごうけい|総額|税込/, label: '合計っぽい', priority: 1 },
  { pattern: /小計|しょうけい/, label: '小計っぽい', priority: 2 },
  { pattern: /預か?り|お預|あずかり/, label: 'お預りの可能性', priority: 3 },
  { pattern: /釣り?銭?|おつり|お釣/, label: 'お釣りの可能性', priority: 4 },
];

/** 全角数字・カンマを半角に */
function normalizeDigits(s) {
  return s
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[，、]/g, ',');
}

/** 行から現実的な金額(1円〜99万9999円)を抽出する */
function amountsInLine(line) {
  const matches = line.match(/\d[\d,]*/g) || [];
  const amounts = [];
  for (const m of matches) {
    const amount = parseInt(m.replace(/,/g, ''), 10);
    if (!Number.isFinite(amount) || amount < 1 || amount > 999999) continue;
    if (/^(19|20)\d{2}$/.test(String(amount)) && !m.includes(',')) continue; // 年っぽい4桁
    amounts.push(amount);
  }
  return amounts;
}

/**
 * OCRテキストから金額候補を抽出する。
 * 「合計/小計/お預り/お釣り」キーワードと同じ行の最大金額をその分類とみなす。
 * キーワード行に数字がない場合は次の行の最大金額を対象にする(改行印字レシート対応)。
 */
export function extractAmountCandidates(text) {
  const lines = normalizeDigits(text).split(/\r?\n/);
  const found = new Map(); // amount => {label, priority}

  const put = (amount, label, priority) => {
    const existing = found.get(amount);
    if (!existing || priority < existing.priority) {
      found.set(amount, { label, priority });
    }
  };

  lines.forEach((line, i) => {
    const amounts = amountsInLine(line);
    const rule = LABEL_RULES.find((r) => r.pattern.test(line));

    if (rule) {
      // キーワードと同じ行 → その行の最大金額をその分類に
      let target = amounts.length ? Math.max(...amounts) : null;
      // 行内に数字がなければ次の行の最大金額(「合計」→改行→金額 のレシート)
      if (target === null) {
        const nextAmounts = amountsInLine(lines[i + 1] || '');
        if (nextAmounts.length) target = Math.max(...nextAmounts);
      }
      if (target !== null) put(target, rule.label, rule.priority);
      // 同じ行の残りの数字はただの候補
      for (const a of amounts) {
        if (a !== target) put(a, '金額候補', 5);
      }
    } else {
      for (const a of amounts) put(a, '金額候補', 5);
    }
  });

  return [...found.entries()]
    .map(([amount, { label, priority }]) => ({ amount, label, priority }))
    .sort((a, b) => a.priority - b.priority || b.amount - a.amount)
    .slice(0, 6);
}
