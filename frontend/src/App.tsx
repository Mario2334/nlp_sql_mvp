import React, { useMemo, useState } from 'react'

export default function App() {
  const [prompt, setPrompt] = useState('list users')
  const [status, setStatus] = useState<'idle'|'submitting'|'done'|'error'>('idle')
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<any>(null)
  const [sql, setSql] = useState<string | null>(null)

  function getOrCreateSessionId(): string {
    try {
      const key = 'nlp_sql_session_id'
      let id = localStorage.getItem(key)
      if (!id) {
        id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
        localStorage.setItem(key, id)
      }
      return id
    } catch {
      // fallback if localStorage unavailable
      return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setStatus('submitting')
    setError(null)
    setResult(null)
    setSql(null)
    try {
      const sessionId = getOrCreateSessionId()
      const res = await fetch('/api/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, sessionId })
      })
      if (!res.ok) throw new Error(`Server responded ${res.status}`)
      const data = await res.json()
      if (data && data.ok) {
        // ensure session is preserved if server provided a new id
        if (data.sessionId) {
          try { localStorage.setItem('nlp_sql_session_id', data.sessionId) } catch {}
        }
        setResult(data.data)
        setSql(data.sql || null)
        setStatus('done')
      } else if (data && data.error) {
        throw new Error(data.error)
      } else {
        throw new Error('Unexpected server response')
      }
    } catch (err: any) {
      setError(err.message || 'Unknown error')
      setStatus('error')
    }
  }

  const isRowsArray = useMemo(() => Array.isArray(result), [result])
  const columns: string[] = useMemo(() => {
    if (!isRowsArray || !result || result.length === 0) return []
    const keys = new Set<string>()
    for (const row of result as any[]) {
      Object.keys(row || {}).forEach(k => keys.add(k))
    }
    return Array.from(keys)
  }, [isRowsArray, result])

  return (
    <div style={{ maxWidth: 900, margin: '2rem auto', fontFamily: 'system-ui, sans-serif' }}>
      <h1>Natural language → SQL (Demo)</h1>
      <p style={{ color: '#555' }}>
        Type a plain-English question and submit. The server uses a stub translator to create SQL,
        runs it on a real SQLite DB, and returns the result below.
      </p>

      <form onSubmit={onSubmit}>
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          rows={6}
          style={{ width: '100%', padding: '0.75rem', fontSize: '1rem' }}
          placeholder="e.g., list users or show total orders per user"
        />
        <div style={{ marginTop: '0.75rem', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <button type="submit" disabled={status==='submitting'} style={{ padding: '0.5rem 1rem' }}>
            {status === 'submitting' ? 'Submitting…' : 'Submit'}
          </button>
          {status === 'error' && <span style={{ color: 'crimson' }}>Error: {error}</span>}
        </div>
      </form>

      {(status === 'done' || status === 'submitting') && (
        <section style={{ marginTop: '1rem' }}>
          {sql && (
            <div style={{ marginBottom: '0.75rem' }}>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>SQL</div>
              <pre style={{ background: '#f7f7f7', padding: '0.75rem', borderRadius: 6, overflowX: 'auto' }}>
                {sql}
              </pre>
            </div>
          )}

          {status === 'submitting' && <div>Running query…</div>}

          {status === 'done' && (
            <div>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>Results</div>
              {/* If SELECT -> array of rows */}
              {isRowsArray ? (
                (result && result.length > 0) ? (
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ borderCollapse: 'collapse', width: '100%' }}>
                      <thead>
                        <tr>
                          {columns.map(col => (
                            <th key={col} style={{ textAlign: 'left', borderBottom: '1px solid #ddd', padding: '6px 8px' }}>{col}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {(result as any[]).map((row, i) => (
                          <tr key={i}>
                            {columns.map(col => (
                              <td key={col} style={{ borderBottom: '1px solid #f0f0f0', padding: '6px 8px' }}>
                                {formatCell(row[col])}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div style={{ color: '#555' }}>No rows.</div>
                )
              ) : (
                // Non-SELECT -> object with changes/lastInsertRowid
                <pre style={{ background: '#f7f7f7', padding: '0.75rem', borderRadius: 6, overflowX: 'auto' }}>
{JSON.stringify(result, null, 2)}
                </pre>
              )}
            </div>
          )}
        </section>
      )}

      <details style={{ marginTop: '1rem' }}>
        <summary>Hints</summary>
        <ul>
          <li>Try: <code>list users</code></li>
          <li>Try: <code>orders</code></li>
          <li>Try: <code>total orders per user</code></li>
        </ul>
      </details>
    </div>
  )
}

function formatCell(value: any) {
  if (value == null) return ''
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}
