import { lazy, Suspense, useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router'
import { CustomerApp } from '@/features/customer/CustomerApp'

import { loadDemo, loadKitchen, loadLanding } from '@/routes'

// Guests arrive from a QR code on mobile data: keep staff/presenter screens out of their bundle.
const KitchenApp = lazy(() => loadKitchen().then((m) => ({ default: m.KitchenApp })))
const Landing = lazy(() => loadLanding().then((m) => ({ default: m.Landing })))
const SplitDemo = lazy(() => loadDemo().then((m) => ({ default: m.SplitDemo })))

const TableCodes = lazy(() => import('@/features/tables/TableCodes').then((m) => ({ default: m.TableCodes })))

const isSand = (path: string) => path.startsWith('/kitchen') || path.startsWith('/demo')

/** Same mark as the pre-JS loading screen in index.html, so the hand-over is seamless. */
function Splash() {
  return (
    <div className="boot" aria-hidden>
      <svg viewBox="0 0 32 32">
        <path d="M11 3h10a9 9 0 0 1 9 9v4a9 9 0 0 1-9 9H12.4L6 30v-6.1A9 9 0 0 1 2 16v-4a9 9 0 0 1 9-9Z" fill="currentColor" />
        <path d="M10.2 19.2a5.8 5.8 0 0 1 11.6 0Z" fill="#FFBC0D" />
        <rect x="8.6" y="19.6" width="14.8" height="1.9" rx="0.95" fill="#FFBC0D" />
        <circle cx="16" cy="11.7" r="1.25" fill="#FFBC0D" />
      </svg>
    </div>
  )
}

/** Browser chrome (page background, address-bar colour) follows the screen. */
function RouteChrome() {
  const { pathname } = useLocation()
  useEffect(() => {
    const sand = isSand(pathname)
    document.documentElement.classList.toggle('boot-sand', sand)
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', sand ? '#F6F3EE' : '#F7F1E8')
  }, [pathname])
  return null
}

export function App() {
  return (
    <BrowserRouter>
      <RouteChrome />
      <Suspense fallback={<Splash />}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/table/:tableId" element={<CustomerApp />} />
          <Route path="/order" element={<Navigate to="/table/12" replace />} />
          <Route path="/kitchen" element={<KitchenApp />} />
          <Route path="/demo" element={<SplitDemo />} />
          <Route path="/tables" element={<TableCodes />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  )
}
