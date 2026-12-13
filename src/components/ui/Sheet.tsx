import { useEffect, type ReactNode } from 'react'
import { AnimatePresence, motion, useDragControls } from 'motion/react'
import { X } from 'lucide-react'
import { cn } from '@/lib/cn'

const openSheets: symbol[] = []

/** Mobile bottom sheet: swipe down or tap outside to close. */
export function Sheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  full,
  closeLabel = 'Close',
  z = 50,
}: {
  open: boolean
  onClose: () => void
  title?: ReactNode
  subtitle?: ReactNode
  children: ReactNode
  footer?: ReactNode
  full?: boolean
  closeLabel?: string
  z?: number
}) {
  const drag = useDragControls()

  // Escape closes only the top-most open sheet.
  useEffect(() => {
    if (!open) return
    const id = Symbol('sheet')
    openSheets.push(id)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && openSheets[openSheets.length - 1] === id) {
        e.stopImmediatePropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      openSheets.splice(openSheets.indexOf(id), 1)
    }
  }, [open, onClose])

  return (
    <AnimatePresence>
      {open && (
        <div className="guest-sheet-overlay fixed inset-x-0 top-0 flex h-[var(--app-h,100dvh)] items-end justify-center" style={{ zIndex: z }} role="dialog" aria-modal="true">
          <motion.div
            className="absolute inset-0 bg-ink/45"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            className={cn(
              'guest-sheet relative flex w-full max-w-[560px] flex-col overflow-hidden rounded-t-[30px] bg-cream shadow-float',
              full && 'guest-sheet-full',
              full ? 'h-[calc(var(--app-h,100dvh)*0.94)]' : 'max-h-[calc(var(--app-h,100dvh)*0.92)]',
            )}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 32, stiffness: 340 }}
            drag="y"
            dragControls={drag}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 120 || info.velocity.y > 600) onClose()
            }}
          >
            <div className={cn('shrink-0 touch-none pt-2.5', !title && !subtitle && 'pb-2.5')} onPointerDown={(e) => drag.start(e)}>
              <div className="mx-auto h-1.5 w-11 rounded-full bg-line-2" />
              {(title || subtitle) && (
                <div className="flex items-start gap-3 px-5 pb-3 pt-3">
                  <div className="min-w-0 flex-1">
                    {title && <h2 className="font-display text-[1.45rem] font-bold leading-tight tracking-tight">{title}</h2>}
                    {subtitle && <div className="mt-0.5 text-[0.92rem] text-muted">{subtitle}</div>}
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label={closeLabel}
                    className="grid size-11 shrink-0 place-items-center rounded-full border border-line bg-paper text-ink transition active:scale-95"
                  >
                    <X className="size-5" strokeWidth={2.4} />
                  </button>
                </div>
              )}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
            {footer && <div className="shrink-0 border-t border-line bg-cream px-5 pb-[max(env(safe-area-inset-bottom),16px)] pt-3">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
