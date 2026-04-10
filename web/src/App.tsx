import { useState, useEffect, useRef, FormEvent, KeyboardEvent } from 'react'
import ReactMarkdown from 'react-markdown'

// ── Strava-inspired palette ──────────────────────────────────────────────────
const C = {
  orange:   '#FC4C02',
  orangeDim:'#c93c01',
  bg:       '#1a1a1a',
  surface:  '#242428',
  surface2: '#2d2d30',
  border:   '#383838',
  text:     '#f5f5f5',
  muted:    '#888',
}

// ── Types ────────────────────────────────────────────────────────────────────
type Role = 'user' | 'model'
type Message = { role: Role; text: string; streaming?: boolean }
type ChatTurn = { role: Role; parts: [{ text: string }] }
type Status = { athlete: { firstname: string; lastname: string } | null; activityCount: number; model: string }

// ── Helpers ──────────────────────────────────────────────────────────────────
async function* streamChat(message: string, history: ChatTurn[]): AsyncGenerator<string> {
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, history }),
  })

  if (!res.body) throw new Error('No response body')

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break

    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''

    for (const line of lines) {
      if (!line.startsWith('data: ')) continue
      const payload = line.slice(6)
      if (payload === '[DONE]') return
      const parsed = JSON.parse(payload) as { text?: string; error?: string }
      if (parsed.error) throw new Error(parsed.error)
      if (parsed.text) yield parsed.text
    }
  }
}

// ── Components ───────────────────────────────────────────────────────────────
function RunIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
      <circle cx="13.5" cy="4" r="2" />
      <path d="M9 12l2-4 3 2 2-4M5 21l3-5 3 2 2-5 4 2" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  )
}

function SyncIcon({ spinning }: { spinning: boolean }) {
  return (
    <svg
      width="14" height="14" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"
      style={{ display: 'block', animation: spinning ? 'spin 1s linear infinite' : 'none' }}
    >
      <path d="M21 2v6h-6M3 12a9 9 0 0 1 15-6.7L21 8M3 22v-6h6M21 12a9 9 0 0 1-15 6.7L3 16" />
    </svg>
  )
}

function SendIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
      <path d="M22 2L11 13M22 2L15 22l-4-9-9-4 20-7z"/>
    </svg>
  )
}

// ── App ──────────────────────────────────────────────────────────────────────
export default function App() {
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [status, setStatus] = useState<Status | null>(null)
  const [syncing, setSyncing] = useState(false)

  const historyRef = useRef<ChatTurn[]>([])
  const bottomRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    fetch('/api/status').then((r) => r.json()).then(setStatus).catch(() => {})
  }, [])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  async function send() {
    const text = input.trim()
    if (!text || loading) return

    setInput('')
    setLoading(true)

    setMessages((prev) => [
      ...prev,
      { role: 'user', text },
      { role: 'model', text: '', streaming: true },
    ])

    let fullText = ''
    try {
      for await (const chunk of streamChat(text, historyRef.current)) {
        fullText += chunk
        setMessages((prev) => {
          const next = [...prev]
          next[next.length - 1] = { role: 'model', text: fullText, streaming: true }
          return next
        })
      }

      historyRef.current = [
        ...historyRef.current,
        { role: 'user', parts: [{ text }] },
        { role: 'model', parts: [{ text: fullText }] },
      ]
    } catch (err) {
      fullText = `Error: ${err instanceof Error ? err.message : String(err)}`
    }

    setMessages((prev) => {
      const next = [...prev]
      next[next.length - 1] = { role: 'model', text: fullText }
      return next
    })
    setLoading(false)
    inputRef.current?.focus()
  }

  async function sync() {
    setSyncing(true)
    try {
      const res = await fetch('/api/sync', { method: 'POST' })
      const data = (await res.json()) as { ok: boolean; activityCount?: number; error?: string }
      if (data.ok) {
        setStatus((prev) => prev ? { ...prev, activityCount: data.activityCount! } : prev)
        setMessages((prev) => [
          ...prev,
          { role: 'model', text: `Synced. ${data.activityCount} activities in history.` },
        ])
      } else {
        setMessages((prev) => [...prev, { role: 'model', text: `Sync failed: ${data.error}` }])
      }
    } catch (err) {
      setMessages((prev) => [...prev, { role: 'model', text: `Sync failed: ${err instanceof Error ? err.message : String(err)}` }])
    }
    setSyncing(false)
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      send()
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    send()
  }

  const canSend = !loading && input.trim().length > 0

  return (
    <>
      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes blink { 0%,100% { opacity: 1; } 50% { opacity: 0; } }
        * { box-sizing: border-box; }
        body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
        ::-webkit-scrollbar { width: 6px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: #444; border-radius: 3px; }
        .msg-markdown p { margin: 0 0 8px; }
        .msg-markdown p:last-child { margin-bottom: 0; }
        .msg-markdown ul, .msg-markdown ol { padding-left: 20px; margin: 6px 0; }
        .msg-markdown li { margin: 2px 0; }
        .msg-markdown code { background: rgba(0,0,0,0.25); padding: 1px 5px; border-radius: 4px; font-size: 13px; }
        .msg-markdown pre { background: rgba(0,0,0,0.3); padding: 10px; border-radius: 8px; overflow-x: auto; margin: 8px 0; }
        .msg-markdown pre code { background: none; padding: 0; }
        .msg-markdown strong { color: #fff; }
        .send-btn:hover:not(:disabled) { background: ${C.orangeDim} !important; }
        .sync-btn:hover:not(:disabled) { background: rgba(252,76,2,0.15) !important; }
        textarea:focus { outline: none; border-color: ${C.orange} !important; }
        .example-btn:hover { background: rgba(252,76,2,0.08) !important; border-color: ${C.orange} !important; }
      `}</style>

      <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', background: C.bg, color: C.text }}>

        {/* ── Header ── */}
        <header style={{
          background: C.surface,
          borderBottom: `1px solid ${C.border}`,
          padding: '0 20px',
          height: 56,
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          flexShrink: 0,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{
              width: 32, height: 32,
              background: C.orange,
              borderRadius: 8,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: '#fff',
            }}>
              <RunIcon />
            </div>
            <span style={{ fontWeight: 700, fontSize: 17, letterSpacing: -0.4 }}>Runalyzer</span>
          </div>

          {status && (
            <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 14 }}>
              <span style={{ color: C.muted, fontSize: 13 }}>
                {status.athlete?.firstname
                  ? `${status.athlete.firstname} ${status.athlete.lastname} · `
                  : ''}
                {status.activityCount} activities · {status.model}
              </span>
              <button
                className="sync-btn"
                onClick={sync}
                disabled={syncing || loading}
                style={{
                  display: 'flex', alignItems: 'center', gap: 6,
                  background: 'transparent',
                  border: `1px solid ${C.border}`,
                  borderRadius: 6,
                  padding: '5px 12px',
                  color: syncing ? C.muted : C.text,
                  cursor: syncing || loading ? 'default' : 'pointer',
                  fontSize: 13,
                  fontWeight: 500,
                  transition: 'all 0.15s',
                }}
              >
                <SyncIcon spinning={syncing} />
                {syncing ? 'Syncing…' : 'Sync'}
              </button>
            </div>
          )}
        </header>

        {/* ── Messages ── */}
        <div style={{
          flex: 1,
          overflowY: 'auto',
          padding: '24px 20px',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}>
          {messages.length === 0 && (
            <div style={{ margin: 'auto', textAlign: 'center', maxWidth: 420 }}>
              <div style={{
                width: 64, height: 64,
                background: C.surface2,
                borderRadius: 16,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                margin: '0 auto 16px',
                fontSize: 28,
              }}>
                🏃
              </div>
              <div style={{ fontSize: 20, fontWeight: 700, marginBottom: 6 }}>Your running coach</div>
              <div style={{ color: C.muted, fontSize: 14, lineHeight: 1.6, marginBottom: 24 }}>
                Ask anything about your training — trends, pacing, load, race prep, or a training plan.
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
                {[
                  'How have my long runs been trending?',
                  "Am I doing enough easy running?",
                  'Build me a 4-week half marathon plan',
                  'What is my best 10K effort?',
                ].map((q) => (
                  <button
                    key={q}
                    className="example-btn"
                    onClick={() => { setInput(q); inputRef.current?.focus() }}
                    style={{
                      background: C.surface2,
                      border: `1px solid ${C.border}`,
                      borderRadius: 20,
                      padding: '7px 14px',
                      color: C.text,
                      cursor: 'pointer',
                      fontSize: 13,
                      transition: 'all 0.15s',
                    }}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg, i) => (
            <div key={i} style={{ display: 'flex', justifyContent: msg.role === 'user' ? 'flex-end' : 'flex-start' }}>
              {msg.role === 'model' && (
                <div style={{
                  width: 28, height: 28, flexShrink: 0,
                  background: C.orange,
                  borderRadius: 8,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  color: '#fff',
                  marginRight: 8,
                  marginTop: 2,
                  fontSize: 14,
                }}>
                  <RunIcon />
                </div>
              )}
              <div style={{
                maxWidth: '72%',
                padding: '10px 14px',
                borderRadius: msg.role === 'user'
                  ? '16px 16px 4px 16px'
                  : '4px 16px 16px 16px',
                background: msg.role === 'user' ? C.orange : C.surface2,
                color: C.text,
                fontSize: 14,
                lineHeight: 1.65,
              }}>
                {msg.role === 'user' ? (
                  <span style={{ whiteSpace: 'pre-wrap' }}>{msg.text}</span>
                ) : msg.text ? (
                  <div className="msg-markdown">
                    <ReactMarkdown>{msg.text}</ReactMarkdown>
                  </div>
                ) : (
                  <span style={{ animation: 'blink 1s step-start infinite', opacity: 0.6 }}>▋</span>
                )}
              </div>
            </div>
          ))}

          <div ref={bottomRef} />
        </div>

        {/* ── Input ── */}
        <form
          onSubmit={handleSubmit}
          style={{
            background: C.surface,
            borderTop: `1px solid ${C.border}`,
            padding: '12px 16px',
            display: 'flex',
            alignItems: 'flex-end',
            gap: 10,
            flexShrink: 0,
          }}
        >
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask about your training… (Enter to send, Shift+Enter for newline)"
            disabled={loading}
            rows={1}
            style={{
              flex: 1,
              background: C.surface2,
              border: `1px solid ${C.border}`,
              borderRadius: 12,
              padding: '10px 14px',
              color: C.text,
              fontSize: 14,
              lineHeight: 1.5,
              resize: 'none',
              maxHeight: 160,
              overflowY: 'auto',
              transition: 'border-color 0.15s',
            }}
            onInput={(e) => {
              const el = e.currentTarget
              el.style.height = 'auto'
              el.style.height = `${Math.min(el.scrollHeight, 160)}px`
            }}
          />
          <button
            type="submit"
            className="send-btn"
            disabled={!canSend}
            style={{
              width: 40, height: 40,
              background: canSend ? C.orange : C.surface2,
              border: 'none',
              borderRadius: 12,
              color: canSend ? '#fff' : C.muted,
              cursor: canSend ? 'pointer' : 'default',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              flexShrink: 0,
              transition: 'all 0.15s',
            }}
          >
            <SendIcon />
          </button>
        </form>

      </div>
    </>
  )
}
