import {
  createServerEntry,
  createStartHandler,
  defaultStreamHandler,
} from '@tanstack/react-start/server'
import { serveHub } from './server/hub.server.ts'

const entry = createServerEntry({
  fetch: createStartHandler(defaultStreamHandler),
})
export default Object.assign(entry, {
  startHub: (clientRoot: string) => serveHub(entry.fetch, clientRoot),
})
