// The one backend every screen talks to. In development Vite forwards /api to it
// (see vite.config.ts); in production VITE_API_URL points at the deployed API.
export const API_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')

export const apiUrl = (path: string) => `${API_URL}${path}`

export class ApiHttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: Record<string, unknown> = {},
  ) {
    super(message)
  }
}

export interface ApiOptions {
  method?: string
  body?: unknown
  /** Guest session: identifies this table visit's own orders. */
  session?: string
  /** Kitchen or admin sign-in token. */
  token?: string | null
  timeoutMs?: number
  signal?: AbortSignal
}

export async function api<T>(path: string, o: ApiOptions = {}): Promise<T> {
  const headers: Record<string, string> = {}
  if (o.body !== undefined) headers['Content-Type'] = 'application/json'
  if (o.session) headers['X-Guest-Session'] = o.session
  if (o.token) headers.Authorization = `Bearer ${o.token}`
  let res: Response
  try {
    res = await fetch(apiUrl(path), {
      method: o.method ?? (o.body === undefined ? 'GET' : 'POST'),
      headers,
      body: o.body === undefined ? undefined : JSON.stringify(o.body),
      signal: o.signal ?? AbortSignal.timeout(o.timeoutMs ?? 30_000),
    })
  } catch (e) {
    throw new ApiHttpError(0, 'network', (e as Error).name === 'TimeoutError' ? 'The server took too long to answer.' : 'Could not reach the server.')
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>
  if (!res.ok) {
    const { error, message, ...rest } = data
    throw new ApiHttpError(res.status, typeof error === 'string' ? error : 'error', typeof message === 'string' ? message : `Request failed (${res.status})`, rest)
  }
  return data as T
}

/** Random, unguessable id (the guest session works like a key to this visit's orders). */
export function secureId(prefix = '', bytes = 18): string {
  const b = crypto.getRandomValues(new Uint8Array(bytes))
  return prefix + btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
