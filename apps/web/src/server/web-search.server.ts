import type { WebSearchResult } from '@mux/protocol'

const unavailable = 'Web search is not configured on this Hub.'
const upstreamFailure = 'Web search is temporarily unavailable.'

type SearchResponse =
  { results: WebSearchResult[] } | { error: string; status: 502 | 503 }

export async function searchWeb(query: string): Promise<SearchResponse> {
  const base = URL.parse(process.env.MUX_SEARXNG_URL ?? '')
  if (!base || !['http:', 'https:'].includes(base.protocol))
    return { error: unavailable, status: 503 }

  try {
    base.pathname = base.pathname.replace(/\/?$/, '/') + 'search'
    base.search = new URLSearchParams({ q: query, format: 'json' }).toString()
    const response = await fetch(base, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
      redirect: 'error',
    })
    if (!response.ok) return { error: upstreamFailure, status: 502 }
    const payload: unknown = await response.json()
    if (
      !payload ||
      typeof payload !== 'object' ||
      !('results' in payload) ||
      !Array.isArray(payload.results)
    )
      return { error: upstreamFailure, status: 502 }

    const results: WebSearchResult[] = []
    const seen = new Set<string>()
    for (const entry of payload.results as unknown[]) {
      const result = normalize(entry)
      if (!result || seen.has(result.url)) continue
      seen.add(result.url)
      results.push(result)
      if (results.length === 5) break
    }
    if (
      !results.length &&
      payload.results.length === 0 &&
      'unresponsive_engines' in payload &&
      Array.isArray(payload.unresponsive_engines) &&
      payload.unresponsive_engines.length > 0
    )
      return { error: upstreamFailure, status: 502 }
    return { results }
  } catch {
    return { error: upstreamFailure, status: 502 }
  }
}

function normalize(entry: unknown): WebSearchResult | undefined {
  if (!entry || typeof entry !== 'object') return
  const { title, url, content } = entry as Record<string, unknown>
  if (typeof title !== 'string' || !title.trim() || typeof url !== 'string')
    return
  const parsed = URL.parse(url)
  if (
    !parsed ||
    !['https:', 'http:'].includes(parsed.protocol) ||
    parsed.username ||
    parsed.password
  )
    return
  return {
    title: title.trim().slice(0, 250),
    url: parsed.href,
    snippet: typeof content === 'string' ? content.trim().slice(0, 750) : '',
  }
}
