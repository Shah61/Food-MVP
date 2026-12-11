import { AnimatePresence, motion } from 'motion/react'
import { Check, CircleExclamationPoint, Info, TriangleExclamationPoint } from 'lucide-react'
import { useToasts } from '@/store/toasts'
import { cn } from '@/lib/cn'

const ICON = { success: Check, info: Info, error: CircleExclamationPoint, warning: TriangleExclamationPoint }
const TONE = {
  success: 'bg-green text-white',
  info: 'bg-ink text-cream',
  error: 'bg-red text-white',
  warning: 'bg-amber text-white',
}

export function Toasts({ dark }: { dark?: boolean }) {
  const toasts = useToasts((s) => s.toasts)
  const dismiss = useToasts((s) => s.dismiss)
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] z-[80] flex flex-col items-center gap-2 px-3" aria-live="polite">
      <AnimatePresence initial={false}>
        {toasts.map((t) => {
          const Icon = ICON[t.tone]
          return (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: -24, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -16, scale: 0.96 }}
              transition={{ type: 'spring', damping: 26, stiffness: 380 }}
              // Flick up or sideways to dismiss, like a phone notification.
              drag
              dragSnapToOrigin
              dragElastic={{ top: 0.8, bottom: 0.1, left: 0.8, right: 0.8 }}
              dragConstraints={{ top: 0, bottom: 0, left: 0, right: 0 }}
              onDragEnd={(_, info) => {
                if (info.offset.y < -28 || info.velocity.y < -300 || Math.abs(info.offset.x) > 90 || Math.abs(info.velocity.x) > 500) dismiss(t.id)
              }}
              className={cn(
                'touch-none select-none',
                'pointer-events-auto flex w-full max-w-[460px] items-center gap-3 rounded-2xl py-2.5 pl-2.5 pr-2 shadow-float',
                dark ? 'bg-board-3 text-white ring-1 ring-board-line' : 'bg-paper text-ink ring-1 ring-line',
              )}
            >
              <span className={cn('grid size-9 shrink-0 place-items-center rounded-full', TONE[t.tone])}>
                <Icon className="size-5" strokeWidth={2.6} />
              </span>
              <div className="min-w-0 flex-1" onClick={() => dismiss(t.id)}>
                <p className="text-[0.98rem] font-semibold leading-snug">{t.text}</p>
                {t.sub && <p className={cn('truncate text-[0.88rem]', dark ? 'text-white/60' : 'text-muted')}>{t.sub}</p>}
              </div>
              {t.action && (
                <button
                  type="button"
                  onClick={() => {
                    t.action!.run()
                    dismiss(t.id)
                  }}
                  className={cn('min-h-11 shrink-0 rounded-xl px-4 text-[0.95rem] font-bold', dark ? 'bg-white/10' : 'bg-cream-2 text-ink')}
                >
                  {t.action.label}
                </button>
              )}
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )
}
