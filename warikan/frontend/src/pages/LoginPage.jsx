/**
 * /login : アプリ全体のログイン・新規登録画面。
 * ここでユーザー名+パスワードを入力してアカウントにログインする。
 * ログイン後は元々アクセスしようとしていた場所(招待リンクなど)、
 * なければ参加中の旅行一覧(/trips)へ。
 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';

export default function LoginPage({ from = '/trips' }) {
  const navigate = useNavigate();
  const toast = useToast();
  const { login, register } = useAuth();

  const [mode, setMode] = useState('login'); // login | register
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showPasswordConfirm, setShowPasswordConfirm] = useState(false);

  const submit = async () => {
    if (submitting) return;
    setError(null);

    if (!username.trim()) {
      setError('ユーザー名を入力してください。');
      return;
    }
    if (mode === 'register' && username.trim().length < 2) {
      const msg = 'ユーザー名は2文字以上で入力してください。';
      setError(msg);
      toast.show(msg, 'error');
      return;
    }
    if (!password) {
      setError('パスワードを入力してください。');
      return;
    }
    if (mode === 'register' && password.length < 4) {
      const msg = 'パスワードは4文字以上で入力してください。';
      setError(msg);
      toast.show(msg, 'error');
      return;
    }
    if (mode === 'register' && password !== passwordConfirm) {
      const msg = 'パスワードが一致しません。';
      setError(msg);
      toast.show(msg, 'error');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'register') {
        await register({ username: username.trim(), password, password_confirm: passwordConfirm });
        toast.show('アカウントを作成しました', 'success');
      } else {
        await login({ username: username.trim(), password });
        toast.show('ログインしました', 'success');
      }
      navigate(from);
    } catch (e) {
      // fieldsがあれば具体的なエラー(パスワード不足・ユーザー名重複など)を優先して表示する
      const msg = e.fields ? Object.values(e.fields).filter(Boolean)[0] || e.message : e.message;
      setError(msg);
      toast.show(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="page-simple">
      <header className="simple-header">
        <h1>旅の割り勘</h1>
        <p>ユーザー名とパスワードでログインしてください</p>
      </header>

      <div className="card">
        <div className="segmented">
          <button
            type="button"
            className={mode === 'login' ? 'active' : ''}
            onClick={() => { setMode('login'); setError(null); }}
          >
            ログイン
          </button>
          <button
            type="button"
            className={mode === 'register' ? 'active' : ''}
            onClick={() => { setMode('register'); setError(null); }}
          >
            新規登録
          </button>
        </div>

        <label className="field">
          <span className="field-label">ユーザー名</span>
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="例: たろう / taro"
            maxLength={30}
            autoComplete="username"
            className="input"
          />
          {mode === 'register' && (
            <p className="muted small">※ 2〜30文字(空白は使用できません)。ひらがな・漢字も使えます。</p>
          )}
        </label>

        <label className="field">
          <span className="field-label">パスワード</span>
          <div className="input-with-toggle">
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              maxLength={100}
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              className="input"
            />
            <button
              type="button"
              className="input-toggle-btn"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'パスワードを隠す' : 'パスワードを表示'}
            >
              {showPassword ? '隠す' : '表示'}
            </button>
          </div>
        </label>

        {mode === 'register' && (
          <label className="field">
            <span className="field-label">パスワード(確認)</span>
            <div className="input-with-toggle">
              <input
                type={showPasswordConfirm ? 'text' : 'password'}
                value={passwordConfirm}
                onChange={(e) => setPasswordConfirm(e.target.value)}
                maxLength={100}
                autoComplete="new-password"
                className="input"
              />
              <button
                type="button"
                className="input-toggle-btn"
                onClick={() => setShowPasswordConfirm((v) => !v)}
                aria-label={showPasswordConfirm ? 'パスワードを隠す' : 'パスワードを表示'}
              >
                {showPasswordConfirm ? '隠す' : '表示'}
              </button>
            </div>
          </label>
        )}

        {error && <p className="field-error">{error}</p>}

        <button
          type="button"
          className="btn btn-primary btn-block"
          onClick={submit}
          disabled={submitting}
        >
          {submitting
            ? (mode === 'register' ? '登録中…' : 'ログイン中…')
            : (mode === 'register' ? '登録してはじめる' : 'ログイン')}
        </button>
      </div>
    </div>
  );
}
