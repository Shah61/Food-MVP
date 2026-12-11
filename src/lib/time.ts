export function clock(ts: number) {
  return new Date(ts).toLocaleTimeString('en-MY', { hour: 'numeric', minute: '2-digit' })
}

export function elapsed(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000))
  const m = Math.floor(s / 60)
  return `${m}:${String(s % 60).padStart(2, '0')}`
}
