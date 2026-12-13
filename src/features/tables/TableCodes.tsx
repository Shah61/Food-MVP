import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import QRCode from 'qrcode'
import { ArrowLeft, ArrowUpRight, Download, Printer, QrCode } from 'lucide-react'
import { applyDocumentSettings } from '@/store/settings'
import { Wordmark } from '@/features/home/marks'
import './tables.css'
import { qrCardSvg } from './qrCard'

export const EXAMPLE_TABLES = ['12', '18'] as const
const qrOptions = { margin: 4, width: 640, errorCorrectionLevel: 'M' as const, color: { dark: '#27251f', light: '#fffdf9' } }

export function TableCodeCard({ table, origin = window.location.origin }: { table: string; origin?: string }) {
  const url = `${origin}/table/${table}`
  const [image, setImage] = useState<{ url: string; src: string; svg: string }>()
  const [error, setError] = useState(false)
  useEffect(() => {
    let cancelled = false
    setError(false)
    Promise.all([QRCode.toDataURL(url, qrOptions), QRCode.toString(url, { ...qrOptions, type: 'svg' })])
      .then(([src, svg]) => { if (!cancelled) setImage({ url, src, svg }) })
      .catch(() => { if (!cancelled) setError(true) })
    return () => { cancelled = true }
  }, [url])
  const current = image?.url === url ? image : undefined

  return (
    <article className="table-code-card" aria-label={`Table ${table} QR code`}>
      <div className="table-code-top" data-table={table}><span>YOUR TABLE, YOUR WAY.</span><div><h3>Table <b>{table}</b></h3><QrCode size={28} strokeWidth={1.5} /></div></div>
      <div className="table-code-body"><p className="table-code-kicker">A GOOD MEAL IS ONE SCAN AWAY</p><div className="table-code-image">{current ? <img src={current.src} alt={`Scan to order at Table ${table}`} width={640} height={640} /> : <p role="status">{error ? 'Could not create this QR. Try a shorter address.' : 'Creating your QR…'}</p>}</div><h4>Scan. Say it. Enjoy.</h4><p>English · Bahasa Melayu · 中文 · தமிழ்</p><span className="table-code-url">{url.replace(/^https?:\/\//, '')}</span></div>
      <div className="table-code-actions"><a href={url} target="_blank" rel="noopener noreferrer">Open Table {table}<ArrowUpRight size={15} /></a><a href={current ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(qrCardSvg(table, url, current.svg))}` : undefined} download={`order-by-chat-table-${table}.svg`} aria-disabled={!current} aria-label={`Download Table ${table} QR card`}><Download size={15} /><span>Save card</span></a></div>
    </article>
  )
}

export function TableCodes() {
  const [origin, setOrigin] = useState(window.location.origin)
  const [draft, setDraft] = useState(origin)
  const [error, setError] = useState('')
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(new URL(origin).hostname)
  useEffect(() => {
    applyDocumentSettings('en', 'normal')
    document.title = 'Table QR cards · Order by Chat'
    document.documentElement.classList.add('page-scroll')
    return () => document.documentElement.classList.remove('page-scroll')
  }, [])
  return <div className="table-page"><nav><Link to="/" className="flex items-center gap-3"><ArrowLeft size={17} /><Wordmark /></Link><Link to="/demo">Live demo<ArrowUpRight size={16} /></Link></nav><main><div className="table-page-heading"><div><p className="table-code-kicker">TAKE A SEAT</p><h1>Two tables.<br /><span>One simple hello.</span></h1><p>Pick a table, scan its code, and start an order.<br />Each code opens the right table automatically.</p></div><button type="button" onClick={() => window.print()} className="table-print"><Printer size={17} />Print both cards</button></div><div className="table-code-grid">{EXAMPLE_TABLES.map((table) => <TableCodeCard key={table} table={table} origin={origin} />)}</div><form className="table-address" onSubmit={(e) => { e.preventDefault(); try { const parsed = new URL(draft); if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) throw new Error(); setOrigin(parsed.origin); setDraft(parsed.origin); setError('') } catch { setError('Enter a full http:// or https:// address.') } }}><label htmlFor="qr-address">Where is your demo running?</label><p>{local ? 'To scan on a phone, use your computer’s Wi-Fi address or a published website address. Localhost opens only on this computer.' : 'These cards use the address below. Keep the server available when you scan.'}</p><div><input id="qr-address" type="url" value={draft} onChange={(e) => setDraft(e.target.value)} required aria-describedby="qr-address-note" /><button type="submit">Update QR codes</button></div><p id="qr-address-note" role={error ? 'alert' : undefined}>{error || 'For the live guest-to-kitchen demonstration, use both views in the same browser.'}</p></form></main><footer>ORDER BY CHAT <span>Scan. Chat. Enjoy.</span></footer></div>
}
