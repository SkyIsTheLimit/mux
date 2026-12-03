import { webSearchMaxQueryLength, webSearchQuery } from '@mux/protocol'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import {
  authenticateSatellite,
  readBearer,
} from '../satellite-pairing.server.ts'
import { searchWeb } from '../web-search.server.ts'

export const webSearchRoute = new Hono().post(
  '/api/satellite/search/web',
  bodyLimit({
    maxSize: 4096,
    onError: (c) => c.json({ error: 'Search request is too large.' }, 413),
  }),
  async (c) => {
    c.header('Cache-Control', 'no-store')
    if (
      !(await authenticateSatellite(readBearer(c.req.header('authorization'))))
    )
      return c.json({ error: 'Satellite authentication required.' }, 401)

    const input: unknown = await c.req.json().catch(() => null)
    const query = webSearchQuery.safeParse(
      input && typeof input === 'object' && 'query' in input
        ? input.query
        : null,
    )
    if (!query.success)
      return c.json(
        {
          error: `Enter a search query of 1 to ${webSearchMaxQueryLength} characters.`,
        },
        400,
      )
    const result = await searchWeb(query.data)
    return 'error' in result
      ? c.json({ error: result.error }, result.status)
      : c.json(result)
  },
)
