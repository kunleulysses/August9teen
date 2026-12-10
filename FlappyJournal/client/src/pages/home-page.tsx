import { useEffect, useState, type FormEvent } from 'react';
import { request } from '../lib/queryClient';

type Entry = { id:string; title:string; createdAt:number };
type Saved = { originalRealityId:string; data?: { text?:string }; realityDNA?: { sequence?:string } };

export default function Journal({ token }: { token: string }) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [entry, setEntry] = useState<Saved>();
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [cue, setCue] = useState('');
  const refresh = () => request('/realities', token).then(v => setEntries(v.entries));
  useEffect(() => { refresh().catch(e => setError(e.message)); }, [token]);
  async function open(id:string) {
    setError('');
    try { setEntry(await request('/realities/' + encodeURIComponent(id), token)); }
    catch (e) { setError((e as Error).message); }
  }
  async function save(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const saved = await request('/realities', token, { id:title, data:{text} });
      setTitle(''); setText(''); setCue('');
      await refresh(); await open(saved.id);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  async function analyze() {
    setBusy(true); setError('');
    try { const value = await request('/core/context', token, {text}); setCue(value.primaryEmotion); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  return <><h1>Field notes</h1><div className="columns">
    <section><h2>New reflection</h2><form onSubmit={save}>
      <label>Title<input value={title} maxLength={80} required onChange={e => setTitle(e.target.value)} /></label>
      <label>Reflection<textarea value={text} maxLength={4000} required rows={7} onChange={e => {setText(e.target.value);setCue('');}} /></label>
      <div className="actions"><button disabled={busy || !title.trim() || !text.trim()}>Save entry</button>
        <button type="button" className="secondary" disabled={busy || !text.trim()} onClick={analyze}>Read emotional cues</button></div>
      {cue && <p role="status">Keyword reading: {cue}</p>}
    </form></section><section><h2>Recent entries</h2>
      {entries.length ? <ul>{entries.map(item => <li key={item.id}><button className="link" onClick={() => open(item.id)}>{item.title}</button></li>)}</ul> : <p>No entries yet.</p>}
      {entry && <article><h3>{entry.originalRealityId}</h3><p className="entry">{entry.data?.text}</p>
        {entry.realityDNA?.sequence && <details><summary>Encoded sequence</summary><code>{entry.realityDNA.sequence}</code></details>}</article>}
    </section></div>{error && <p role="alert">{error}</p>}</>;
}
