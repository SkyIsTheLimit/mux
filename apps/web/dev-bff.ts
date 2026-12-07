import { createServer } from 'vite'

export async function startDevelopmentWebBff(port: number) {
  const vite = await createServer({ server: { host: true, port } })
  try {
    await vite.listen()
  } catch (error) {
    await vite.close()
    throw error
  }
  return { stop: () => vite.close() }
}
