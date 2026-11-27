'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, asApiError, Btn, ErrorBox, SecretInput, type ApiError } from '@/components/ui';

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const submit = async () => {
    setError(null);
    try { await api('/api/auth/login', { body: { email, password } }); router.push('/'); router.refresh(); }
    catch (e) { setError(asApiError(e)); }
  };
  return (
    <div className="center">
      <div className="auth stack">
        <div className="logo" style={{ fontSize: '2.6rem', textAlign: 'center' }}>ELYA<small>личная CRM для аутрича</small></div>
        <form className="card glam stack" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <h1>Вход</h1>
          <div><label className="f" htmlFor="email">Email</label><input id="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div><label className="f" htmlFor="pw">Пароль</label><SecretInput id="pw" value={password} onChange={setPassword} /></div>
          <Btn variant="primary" size="big" type="button" onClick={submit}>Войти</Btn>
          <ErrorBox error={error} />
          <p className="hint">Регистрация закрыта: ELYA — для одного человека. Первый запуск? <Link href="/setup">Откройте мастер настройки</Link>.</p>
        </form>
        <div className="card stack">
          <h3>Просто посмотреть?</h3>
          <p className="muted">Демо показывает, как всё устроено. В нём ничего не сохраняется — ни данные, ни ключи.</p>
          <Btn variant="ghost" onClick={async () => { await api('/api/demo', { body: { on: true } }); router.push('/'); router.refresh(); }}>Посмотреть демо</Btn>
        </div>
      </div>
    </div>
  );
}
