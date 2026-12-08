import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { jwt, username } from 'better-auth/plugins'
import { authSchema, openAuthStore } from '@mux/hub/auth-store'
import { publicWebUrl } from './web-origin'

let store: ReturnType<typeof openAuthStore> | undefined
let auth:
  { origin: string; instance: ReturnType<typeof configureAuth> } | undefined

function configureAuth(
  origin: string,
  { db, secret }: Awaited<ReturnType<typeof openAuthStore>>,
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
      '/token',
    ],
    plugins: [
      username(),
      jwt({
        disableSettingJwtHeader: true,
        jwt: {
          issuer: 'mux-web',
          audience: 'mux-hub',
          expirationTime: '30s',
          definePayload: () => ({}),
        },
      }),
    ],
  })
}

export async function getWebAuth(request: Request) {
  const directory = process.env.MUX_HUB_STATE
  if (!directory) throw new Error('Start Mux with the CLI.')
  const origin = publicWebUrl(request).origin
  if (auth?.origin === origin) return auth.instance
  store ??= openAuthStore(directory).catch((error: unknown) => {
    store = undefined
    throw error
  })
  const instance = configureAuth(origin, await store)
  auth = { origin, instance }
  return instance
}
