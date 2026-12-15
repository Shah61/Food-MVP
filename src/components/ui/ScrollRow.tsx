import { useEffect, useRef, useState, type HTMLAttributes } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/cn'

/**
 * A sideways-scrolling row that also works with a mouse. Touch screens and trackpads swipe it as usual;
 * a mouse (a Windows PC, the demo screen) gets arrow buttons at the edges and can drag the row.
 * The arrows only show on devices with a mouse pointer, and only on the side that has more to see.
 */
export function ScrollRow({
  className,
  outerClassName,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement> & { outerClassName?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [edge, setEdge] = useState({ left: false, right: false })

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => {
      const left = el.scrollLeft > 4
      const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4
      setEdge((e) => (e.left === left && e.right === right ? e : { left, right }))
    }
    update()
    el.addEventListener('scroll', update, { passive: true })
    const ro = new ResizeObserver(update)
    ro.observe(el)
    const mo = new MutationObserver(update)
    mo.observe(el, { childList: true, subtree: true })

    // Drag with the mouse. A drag never counts as a click on the card underneath.
    let start: { x: number; left: number } | null = null
    let dragged = false
    const down = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return
      start = { x: e.clientX, left: el.scrollLeft }
      dragged = false
    }
    const move = (e: PointerEvent) => {
      if (!start) return
      const dx = e.clientX - start.x
      if (!dragged) {
        if (Math.abs(dx) < 6) return
        dragged = true
        el.style.scrollSnapType = 'none'
        el.style.cursor = 'grabbing'
        el.setPointerCapture(e.pointerId)
      }
      el.scrollLeft = start.left - dx
    }
    const up = () => {
      if (!start) return
      start = null
      el.style.scrollSnapType = ''
      el.style.cursor = ''
    }
    const click = (e: MouseEvent) => {
      if (!dragged) return
      dragged = false
      e.preventDefault()
      e.stopPropagation()
    }
    const noNativeDrag = (e: DragEvent) => e.preventDefault()
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    el.addEventListener('click', click, true)
    el.addEventListener('dragstart', noNativeDrag)
    return () => {
      el.removeEventListener('scroll', update)
      ro.disconnect()
      mo.disconnect()
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      el.removeEventListener('click', click, true)
      el.removeEventListener('dragstart', noNativeDrag)
    }
  }, [])

  const go = (dir: 1 | -1) => {
    const el = ref.current
    if (el) el.scrollBy({ left: dir * Math.max(120, el.clientWidth * 0.75), behavior: 'smooth' })
  }

  return (
    <div className={cn('relative', outerClassName)}>
      <div ref={ref} className={className} {...rest}>
        {children}
      </div>
      {edge.left && (
        <button type="button" tabIndex={-1} aria-label="Scroll left" onClick={() => go(-1)} className="row-arrow left-1.5">
          <ChevronLeft className="size-5" strokeWidth={2.25} />
        </button>
      )}
      {edge.right && (
        <button type="button" tabIndex={-1} aria-label="Scroll right" onClick={() => go(1)} className="row-arrow right-1.5">
          <ChevronRight className="size-5" strokeWidth={2.25} />
        </button>
      )}
    </div>
  )
}
