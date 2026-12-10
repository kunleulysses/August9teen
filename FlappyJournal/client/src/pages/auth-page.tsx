import { useState, type FormEvent } from 'react';
import { request } from '../lib/queryClient';

export default function AuthPage({ mode, onToken }: { mode: string; onToken: (t:string) => void }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setBusy(true); setError('');
    try {
      const token = mode === 'operator'
        ? (await request('/login', '', { user: data.get('user'), password: data.get('password') })).token
        : String(data.get('token') || '').trim();
      await request('/realities', token);
      onToken(token);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  return <section className="login"><h1>Your journal</h1><form onSubmit={submit}>
    {mode === 'operator' ? <>
      <label>Username<input name="user" required autoComplete="username" /></label>
      <label>Password<input name="password" required type="password" autoComplete="current-password" /></label>
    </> : <label>Access token from your identity provider<input name="token" type="password" required autoComplete="off" /></label>}
    <button disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
    {error && <p role="alert">{error}</p>}
  </form></section>;
}
