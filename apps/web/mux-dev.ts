import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { getRequestListener } from '@hono/node-server'
import { isRunnableDevEnvironment } from 'vite'
import type { Plugin } from 'vite'
import type * as HubConfig from './src/server/hub-config.server.ts'
import type * as SatelliteApi from './src/server/satellite-api/index.ts'
import type * as SatelliteTransport from './src/server/satellite-transport.server.ts'

export function muxDev(): Plugin {
  let disconnect: (() => void) | undefined
  return {
    name: 'mux-dev',
    apply: (_config, { command, mode }) =>
      command === 'serve' && mode !== 'test',
    config: () => ({
      // The pairing URL must not silently change if the Hub port is busy.
      server: { strictPort: true },
      ssr: { external: ['@mux/bot-runtime'] },
    }),
    async configureServer(server) {
      const ssr = server.environments.ssr
      const http = server.httpServer
      if (!http || !isRunnableDevEnvironment(ssr))
        throw new Error('Mux needs the Vite Node SSR server.')

      const state = process.env.MUX_STATE_DIR
      if (!process.env.MUX_HUB_STATE && state)
        process.env.MUX_HUB_STATE = join(state, 'hub')
      const envFile = process.env.MUX_ENV_FILE ?? '.env'
      if (existsSync(envFile)) process.loadEnvFile(envFile)

      const { readHubSettings } = await ssr.runner.import<typeof HubConfig>(
        '/src/server/hub-config.server.ts',
      )
      const hub = await readHubSettings()
      if (!hub) throw new Error('Run pnpm hub:dev first.')
      const port = server.config.server.port
      if (hub.port !== port)
        throw new Error(
          `This dev Hub uses port ${hub.port}. Start it through pnpm hub:dev.`,
        )

      const loadTransport = () =>
        ssr.runner.import<typeof SatelliteTransport>(
          '/src/server/satellite-transport.server.ts',
        )
      let transport: Awaited<ReturnType<typeof loadTransport>> | undefined
      let socket:
        ReturnType<typeof SatelliteTransport.createSatelliteSocket> | undefined

      const satelliteHttp = getRequestListener(
        async (request) =>
          (
            await ssr.runner.import<typeof SatelliteApi>(
              '/src/server/satellite-api/index.ts',
            )
          ).satelliteApi.fetch(request),
        { overrideGlobalObjects: false },
      )
      server.middlewares.use((request, response, next) => {
        if (
          !/^\/api\/(?:satellite|coding-runs)(?:\/|$)/.test(request.url ?? '')
        )
          return next()
        request.url = request.originalUrl ?? request.url
        void satelliteHttp(request, response).catch(next)
      })
      http.on('upgrade', (request, peer, head) => {
        if (request.url !== '/api/satellite/connect') return
        void loadTransport()
          .then((current) => {
            if (peer.destroyed) return
            if (transport !== current || !socket) {
              socket?.disconnect()
              transport = current
              socket = current.createSatelliteSocket()
            }
            socket.upgrade(request, peer, head)
          })
          .catch(() => peer.destroy())
      })
      disconnect = () => socket?.disconnect()
    },
    closeBundle() {
      disconnect?.()
    },
  }
}
