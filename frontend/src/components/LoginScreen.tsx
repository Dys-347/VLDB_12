import { useState, type FormEvent } from 'react';
import { Navigate, useLocation } from 'react-router';
import type { LoginParams } from '../api/auth';
import { useAuthSession } from './AuthSessionContext';

export const LoginScreen = () => {
  const location = useLocation();
  const { isAuthenticated, isLoading, login } = useAuthSession();
  const [loginForm, setLoginForm] = useState<LoginParams>({ username: '', password: '' });
  const [loginErr, setLoginErr] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoginErr('');
    setSubmitting(true);

    try {
      await login(loginForm);
    } catch (err: any) {
      setLoginErr(err?.response?.data?.message || err?.message || '登录失败');
    } finally {
      setSubmitting(false);
    }
  };

  if (isAuthenticated && !isLoading) {
    const from = (location.state as { from?: string } | null)?.from || '/';
    return <Navigate to={from} replace />;
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#080A0E] px-4">
      <div className="w-full max-w-md p-8 rounded-2xl border border-[#1A2230] bg-[#0D1117]">
        <div className="text-center mb-8">
          <h1 className="text-2xl font-bold text-white mb-2">智巡 Pro</h1>
          <p className="text-sm text-slate-400">高速公路 AI 监理巡检平台</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">账号</label>
            <input
              type="text"
              value={loginForm.username}
              onChange={(e) => setLoginForm({ ...loginForm, username: e.target.value })}
              className="w-full px-4 py-2.5 rounded-xl bg-[#111820] border border-[#1A2230] text-white text-sm focus:border-[#00C9A7] focus:outline-none transition-colors"
              autoComplete="username"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">密码</label>
            <input
              type="password"
              value={loginForm.password}
              onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
              className="w-full px-4 py-2.5 rounded-xl bg-[#111820] border border-[#1A2230] text-white text-sm focus:border-[#00C9A7] focus:outline-none transition-colors"
              autoComplete="current-password"
            />
          </div>

          {loginErr && (
            <div className="text-sm text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-lg px-4 py-2">
              {loginErr}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-xl bg-[#00C9A7] text-[#080A0E] font-medium text-sm hover:bg-[#00b396] transition-colors disabled:opacity-50"
          >
            {submitting ? '登录中...' : '登录'}
          </button>
        </form>
      </div>
    </div>
  );
};
