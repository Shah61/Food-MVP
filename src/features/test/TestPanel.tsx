import { useEffect, useState } from 'react'
import { FlaskConical, Play, Square } from 'lucide-react'
import { cn } from '@/lib/cn'
import { runTests, stopTests, type RunState } from './run'

/** Floating runner for the 30 real-LLM guest tests. Open with ?test=1 (or ?test=id1,id2 to auto-run some). */
export function TestPanel({ spec }: { spec: string }) {
  const [state, setState] = useState<RunState | null>(null)
  const ids = spec === '1' || spec === 'all' ? [] : spec.split(',').filter(Boolean)
  const start = () => void runTests(ids, setState)

  useEffect(() => {
    if (spec !== '1') start()
    return stopTests
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spec])

  const results = state?.results ?? []
  const passed = results.filter((r) => r.pass).length
  const cost = results.reduce((n, r) => n + r.cost, 0)
  const tokens = results.reduce((n, r) => n + r.input + r.output, 0)
  return (
    <div className="pointer-events-auto absolute right-2 top-14 z-50 w-[15rem] rounded-2xl bg-ink p-3 text-[0.8rem] text-cream shadow-float" data-test-panel>
      <div className="flex items-center gap-2">
        <FlaskConical className="size-4 text-gold" />
        <span className="flex-1 font-bold">
          {state ? `${results.length}/${state.total}` : 'LLM tests'}
          {results.length > 0 && <span className="text-green-soft"> · {passed} passed</span>}
          {results.length - passed > 0 && <span className="text-gold"> · {results.length - passed} failed</span>}
        </span>
        <button
          type="button"
          onClick={() => (state?.running ? (stopTests(), setState({ ...state, running: false })) : start())}
          className="grid size-8 place-items-center rounded-full bg-cream/10"
          aria-label={state?.running ? 'Stop' : 'Run'}
        >
          {state?.running ? <Square className="size-3.5 fill-current" /> : <Play className="size-3.5 fill-current" />}
        </button>
      </div>
      {results.length > 0 && (
        <>
          <p className="mt-1 text-cream/60">
            {tokens.toLocaleString()} tokens · ${cost.toFixed(4)}
          </p>
          <ul className="mt-2 max-h-48 space-y-0.5 overflow-y-auto">
            {results.map((r) => (
              <li key={r.id} title={r.failures.join('\n')} className={cn('truncate', r.pass ? 'text-cream/80' : 'text-gold')}>
                {r.pass ? 'PASS' : 'FAIL'} {r.id}
                {!r.pass && <span className="text-cream/60"> · {r.failures[0]}</span>}
              </li>
            ))}
          </ul>
        </>
      )}
      {state?.error && <p className="mt-2 leading-snug text-gold">{state.error}</p>}
      {state?.current && <p className="mt-1 animate-pulse text-cream/60">▸ {state.current}</p>}
    </div>
  )
}
