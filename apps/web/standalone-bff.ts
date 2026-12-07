import { startWebBff } from './web-bff.ts'

const port = Number(process.env.MUX_WEB_PORT)
if (
  !Number.isInteger(port) ||
  port < 1 ||
  port > 65535 ||
  !process.env.MUX_HUB_URL
)
  throw new Error(
    'Set MUX_HUB_URL and MUX_WEB_PORT before starting the Web BFF.',
  )
const bff = await startWebBff(port, false)
let stopping: Promise<void> | undefined
function stop() {
  stopping ??= bff.stop()
}
process.on('SIGTERM', stop)
process.on('SIGINT', stop)
