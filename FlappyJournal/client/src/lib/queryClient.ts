export async function request(path: string, token = '', data?: unknown) {
  const headers: Record<string,string> = { Accept: 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  if (data !== undefined) headers['Content-Type'] = 'application/json';
  const r = await fetch('/api' + path, {
    method: data === undefined ? 'GET' : 'POST', headers,
    body: data === undefined ? undefined : JSON.stringify(data), cache: 'no-store'
  });
  const value = await r.json();
  if (!r.ok) throw new Error(value.error || 'Request failed');
  return value;
}
