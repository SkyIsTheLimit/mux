import { createServerFn } from '@tanstack/react-start'
import { appearanceCookie, readAppearance } from '../theme'

export const loadAppearance = createServerFn({ method: 'GET' }).handler(
  async () => {
    const { getCookie } = await import('@tanstack/react-start/server')
    return readAppearance(getCookie(appearanceCookie))
  },
)
