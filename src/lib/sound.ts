// Tiny Web Audio chimes so we don't ship audio files.
let ctx: AudioContext | null = null

function ac() {
  if (!ctx) ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

function tone(freq: number, start: number, dur: number, gain = 0.18, type: OscillatorType = 'sine') {
  const c = ac()
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = type
  o.frequency.value = freq
  g.gain.setValueAtTime(0, c.currentTime + start)
  g.gain.linearRampToValueAtTime(gain, c.currentTime + start + 0.02)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur)
  o.connect(g).connect(c.destination)
  o.start(c.currentTime + start)
  o.stop(c.currentTime + start + dur + 0.05)
}

export const sounds = {
  unlock() {
    try { ac() } catch { /* ignore */ }
  },
  newOrder() {
    try { tone(880, 0, 0.35); tone(1318.5, 0.16, 0.5) } catch { /* ignore */ }
  },
  alert() {
    try { tone(660, 0, 0.25, 0.2, 'triangle'); tone(660, 0.3, 0.25, 0.2, 'triangle') } catch { /* ignore */ }
  },
  pop() {
    try { tone(740, 0, 0.12, 0.08) } catch { /* ignore */ }
  },
  ready() {
    try { tone(523.25, 0, 0.3, 0.12); tone(659.25, 0.12, 0.3, 0.12); tone(783.99, 0.24, 0.45, 0.12) } catch { /* ignore */ }
  },
}
