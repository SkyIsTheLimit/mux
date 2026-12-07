import { getRequestListener } from '@hono/node-server'
import type { Plugin } from 'vite'
import { attachSatelliteUpgrade, isSatelliteRoute } from './hub-bridge.ts'
import { forwardHub } from './src/server/hub-client.ts'

export function muxDev(): Plugin {
  let close: (() => void) | undefined
  return {
    name: 'mux-web-bff-dev',
    apply: (_config, { command, mode }) =>
      command === 'serve' && mode !== 'test',
    config: () => ({ server: { strictPort: true } }),
    configureServer(server) {
      const http = server.httpServer
      if (!http) throw new Error('Mux needs the Vite Node server.')
      const proxy = getRequestListener((request) => forwardHub(request), {
        overrideGlobalObjects: false,
      })
      server.middlewares.use((request, response, next) => {
        if (!isSatelliteRoute(request.url ?? '')) return next()
        void proxy(request, response).catch(next)
      })
      close = attachSatelliteUpgrade(http)
    },
    closeBundle() {
      close?.()
    },
  }
}
