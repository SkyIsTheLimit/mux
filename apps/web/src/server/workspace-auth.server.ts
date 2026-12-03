import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { username } from 'better-auth/plugins'
import { createMiddleware } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { getHubDatabase } from './db/local.server.ts'
import {
  authAccounts,
  authSessions,
  authUsers,
  authVerifications,
} from './db/schema/auth-schema.ts'
import { listWorkspaces } from './db/workspace.server.ts'
import { readHubSettings } from './hub-config.server.ts'

const authSchema = {
  user: authUsers,
  session: authSessions,
  account: authAccounts,
  verification: authVerifications,
}

let auth:
  { origin: string; instance: ReturnType<typeof configureAuth> } | undefined
function configureAuth(
  db: Awaited<ReturnType<typeof getHubDatabase>>,
  origin: string,
  secret: string,
) {
  return betterAuth({
    baseURL: origin,
    secret,
    database: drizzleAdapter(db, { provider: 'sqlite', schema: authSchema }),
    emailAndPassword: { enabled: true, disableSignUp: true },
    disabledPaths: [
      '/sign-in/email',
      '/delete-user',
      '/update-user',
      '/change-email',
    ],
    plugins: [username()],
  })
}

export async function getAuth(request: Request) {
  const settings = await readHubSettings()
  if (!settings) return
  const { origin } = new URL(request.url)
  if (auth?.origin === origin) return { auth: auth.instance, settings }
  const instance = configureAuth(
    await getHubDatabase(),
    origin,
    settings.secret,
  )
  auth = { origin, instance }
  return { auth: instance, settings }
}

export type WorkspaceAccount = { workspaceId: string; humanId: string }

export async function getWorkspaceAccess(request = getRequest()) {
  const hub = await getAuth(request)
  if (!hub) return { status: 503 } as const
  const session = await hub.auth.api.getSession({ headers: request.headers })
  if (
    session?.user.id !== hub.settings.ownerUserId ||
    !hub.settings.ownerActorId
  )
    return { status: 401 } as const

  const workspaces = await listWorkspaces(await getHubDatabase())
  const selected = request.headers
    .get('cookie')
    ?.match(/(?:^|;\s*)mux_workspace=([\w-]+)/)?.[1]
  const workspace =
    workspaces.find(({ id }) => id === selected) ?? workspaces.at(0)
  if (!workspace) return { status: 503 } as const
  return {
    status: 200,
    workspaces,
    account: {
      workspaceId: workspace.id,
      humanId: hub.settings.ownerActorId,
    } satisfies WorkspaceAccount,
  } as const
}

export const requireWorkspaceAccount = createMiddleware().server(
  async ({ request, next }) => {
    const access = await getWorkspaceAccess(request)
    if (access.status !== 200)
      return Response.json(
        { error: 'Sign in to access Mux.' },
        { status: access.status },
      )
    const expected = request.headers.get('X-Mux-Workspace')
    if (expected && expected !== access.account.workspaceId)
      return Response.json(
        { error: 'Reload to open the selected workspace.' },
        { status: 409 },
      )
    return next({ context: { account: access.account } })
  },
)
