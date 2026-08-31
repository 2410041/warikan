/**
 * fetchラッパー: JSON整形・タイムアウト・エラーの共通処理
 * 認証はPHPセッション(Cookie)で行うため、トークンをヘッダーに載せる必要はない。
 * その代わり fetch には常に credentials: 'include' を指定し、Cookieを送受信する。
 */

// /deploy/ などサブディレクトリ公開時は BASE_URL('/deploy/') 起点でAPIを呼ぶ
const API_BASE = import.meta.env.VITE_API_BASE || `${import.meta.env.BASE_URL}api`;
const TIMEOUT_MS = 15000;

export class ApiError extends Error {
    constructor(code, message, fields = null, status = 0) {
        super(message);
        this.code = code;
        this.fields = fields;
        this.status = status;
    }
}

async function request(path, { method = 'GET', body = null, formData = null } = {}) {
    const headers = {};
    const options = { method, headers, credentials: 'include' };
    if (formData) {
        options.body = formData; // Content-Typeはブラウザに任せる
    } else if (body !== null) {
        headers['Content-Type'] = 'application/json';
        options.body = JSON.stringify(body);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    options.signal = controller.signal;

    let res;
    try {
        res = await fetch(`${API_BASE}/${path}`, options);
    } catch (e) {
        clearTimeout(timer);
        if (e.name === 'AbortError') {
            throw new ApiError('TIMEOUT', '通信がタイムアウトしました。電波の良い場所で再試行してください。');
        }
        throw new ApiError('NETWORK_ERROR', '通信に失敗しました。接続を確認してください。');
    }
    clearTimeout(timer);

    let json;
    try {
        json = await res.json();
    } catch {
        throw new ApiError('INVALID_RESPONSE', 'サーバーの応答が不正です。', null, res.status);
    }

    if (!res.ok || !json.ok) {
        const err = json.error || {};
        throw new ApiError(
            err.code || 'UNKNOWN_ERROR',
            err.message || 'エラーが発生しました。',
            err.fields || null,
            res.status
        );
    }
    return json.data;
}

export const api = {
    // auth (アカウント)
    register: (payload) => request('auth/register', { method: 'POST', body: payload }),
    login: (payload) => request('auth/login', { method: 'POST', body: payload }),
    logout: () => request('auth/logout', { method: 'POST' }),
    me: () => request('auth/me'),

    // trips
    createTrip: (payload) => request('trips/create', { method: 'POST', body: payload }),
    joinTrip: (payload) => request('trips/join', { method: 'POST', body: payload }),
    getInviteInfo: (code) => request(`trips/invite?code=${encodeURIComponent(code)}`),
    getTrip: (tripId) => request(`trips/${tripId}`),
    updateTrip: (tripId, payload) =>
        request('trips/update', { method: 'POST', body: { trip_id: tripId, ...payload } }),
    deleteTrip: (tripId) =>
        request('trips/delete', { method: 'POST', body: { trip_id: tripId } }),

    // members
    getMembers: (tripId) => request(`members?trip_id=${tripId}`),
    createMember: (tripId, payload) =>
        request('members/create', { method: 'POST', body: { trip_id: tripId, ...payload } }),
    updateMember: (tripId, payload) =>
        request('members/update', { method: 'POST', body: payload }),
    deleteMember: (tripId, memberId) =>
        request('members/delete', { method: 'POST', body: { member_id: memberId } }),

    // expenses
    getExpenses: (tripId, params = {}) => {
        const q = new URLSearchParams({ trip_id: tripId, ...params });
        return request(`expenses?${q.toString()}`);
    },
    getExpense: (tripId, expenseId) => request(`expenses/${expenseId}`),
    createExpense: (tripId, payload) =>
        request('expenses/create', { method: 'POST', body: { trip_id: tripId, ...payload } }),
    updateExpense: (tripId, payload) =>
        request('expenses/update', { method: 'POST', body: payload }),
    deleteExpense: (tripId, expenseId) =>
        request('expenses/delete', { method: 'POST', body: { expense_id: expenseId } }),
    markParticipantPaid: (tripId, expenseMemberId) =>
        request('expenses/participant-paid', { method: 'POST', body: { expense_member_id: expenseMemberId } }),

    // receipts
    uploadReceipt: (tripId, file) => {
        const fd = new FormData();
        fd.append('trip_id', tripId);
        fd.append('file', file);
        return request('receipts/upload', { method: 'POST', formData: fd });
    },
    saveOcrResult: (tripId, payload) =>
        request('receipts/ocr', { method: 'POST', body: payload }),
    retryOcr: (tripId, expenseId) =>
        request('receipts/retry-ocr', { method: 'POST', body: { expense_id: expenseId } }),

    // settlement
    getSettlement: (tripId) => request(`settlement?trip_id=${tripId}`),
    markPaid: (tripId, settlementId) =>
        request('settlement/paid', { method: 'POST', body: { settlement_id: settlementId } }),
    markUnpaid: (tripId, settlementId) =>
        request('settlement/unpaid', { method: 'POST', body: { settlement_id: settlementId } }),

    // summary / sync
    getSummary: (tripId) => request(`summary?trip_id=${tripId}`),
    sync: (tripId, since) => {
        const q = new URLSearchParams({ trip_id: tripId });
        if (since) q.set('since', since);
        return request(`sync?${q.toString()}`);
    },
};
