import { redirect } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'

export const requireSession = createServerFn({ method: 'GET' }).handler(
  async () => {
    const { getRequest, setResponseHeader } =
      await import('@tanstack/react-start/server')
    const { getWebAuth } = await import('@/server/auth.server')
    const request = getRequest()
    setResponseHeader('Cache-Control', 'no-store')
    const auth = await getWebAuth(request)
    if (!(await auth.api.getSession({ headers: request.headers }))) {
      throw redirect({ to: '/signin', replace: true })
    }
  },
)
