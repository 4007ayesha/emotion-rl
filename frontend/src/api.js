
const BASE = "http://127.0.0.1:8000"

async function req(method, path, body) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }))
    throw new Error(err.detail || 'API error')
  }
  return res.json()
}

export const api = {
  health: () => req('GET', '/health'),
  reset: (task_id) => req('POST', '/reset', { task_id }),
  step: (message) => req('POST', '/step', { customer_message: message }),
  state: () => req('GET', '/state'),
  sessions: () => req('GET', '/archive/sessions'),
  session: (id) => req('GET', `/archive/${id}`),
}