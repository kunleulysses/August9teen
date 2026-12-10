import { useEffect, useState } from 'react';
import AuthPage from './pages/auth-page';
import Journal from './pages/home-page';
import { request } from './lib/queryClient';

export default function App() {
  // Closing the tab or signing out drops the bearer from memory.
  const [token, setToken] = useState('');
  const [mode, setMode] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    request('/auth/method').then(value => setMode(value.mode)).catch(e => setError(e.message));
  }, []);
  return <main>
    <header><span className="wordmark">Featherweight</span>{token && <button className="link" onClick={() => setToken('')}>Sign out</button>}</header>
    {error ? <p role="alert">{error} <button onClick={() => location.reload()}>Try again</button></p> :
      token ? <Journal token={token} /> : mode ? <AuthPage mode={mode} onToken={setToken} /> : <p role="status">Opening journal…</p>}
  </main>;
}
