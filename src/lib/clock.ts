import { useSyncExternalStore } from 'react'

// One shared once-a-second tick. Only the components that print a time
// subscribe, so a running timer never re-renders (or re-measures) a whole ticket.
let now = Date.now()
const listeners = new Set<() => void>()
let timer = 0

function subscribe(cb: () => void) {
  listeners.add(cb)
  if (listeners.size === 1) {
    now = Date.now()
    timer = window.setInterval(() => {
      now = Date.now()
      listeners.forEach((l) => l())
    }, 1000)
  }
  return () => {
    listeners.delete(cb)
    if (!listeners.size) window.clearInterval(timer)
  }
}

export function useClock() {
  return useSyncExternalStore(subscribe, () => now)
}
