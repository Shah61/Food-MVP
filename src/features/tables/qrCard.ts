/** Standalone SVG table card; the QR retains its four-module quiet zone. */
export function qrCardSvg(table: string, url: string, svg: string) {
  // A print-ready vector card, with a full quiet zone around the actual QR.
  const code = svg.replace(/<\?xml[^>]*\?>/, '').replace('<svg ', '<svg x="72" y="180" width="336" height="336" ')
    .replace('width="640" height="640"', '')
  const safe = url.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
  const card = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="640" viewBox="0 0 480 640"><rect width="480" height="640" rx="24" fill="#fffdf9"/><path d="M24 0h432a24 24 0 0 1 24 24v120H0V24A24 24 0 0 1 24 0" fill="${table === '12' ? '#da291c' : '#27251f'}"/><g font-family="Arial,sans-serif" text-anchor="middle"><text x="240" y="43" fill="#ffffff" font-size="12" letter-spacing="3">ORDER BY CHAT</text><text x="240" y="108" fill="#ffffff" font-size="54" font-weight="700">Table ${table}</text><text x="240" y="172" fill="#6f675b" font-size="13">GOOD FOOD STARTS WITH A CONVERSATION.</text>${code}<text x="240" y="548" fill="#27251f" font-size="24" font-weight="700">Scan. Say it. Enjoy.</text><text x="240" y="577" fill="#6f675b" font-size="12">No app. No sign-up. Just your appetite.</text><text x="240" y="610" fill="#6f675b" font-size="10" textLength="${Math.min(390, url.length * 5)}" lengthAdjust="spacingAndGlyphs">${safe}</text></g></svg>`
  return card
}
