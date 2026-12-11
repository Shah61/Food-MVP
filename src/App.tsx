import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { CustomerApp } from '@/features/customer/CustomerApp'

// Guests arrive from a QR code on mobile data: keep staff/presenter screens out of their bundle.
const KitchenApp = lazy(() => import('@/features/kitchen/KitchenApp').then((m) => ({ default: m.KitchenApp })))
const Landing = lazy(() => import('@/features/home/Landing').then((m) => ({ default: m.Landing })))
const SplitDemo = lazy(() => import('@/features/demo/SplitDemo').then((m) => ({ default: m.SplitDemo })))

export function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<div className="h-dvh bg-cream" />}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/table/:tableId" element={<CustomerApp />} />
          <Route path="/order" element={<Navigate to="/table/12" replace />} />
          <Route path="/kitchen" element={<KitchenApp />} />
          <Route path="/demo" element={<SplitDemo />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  )
}
