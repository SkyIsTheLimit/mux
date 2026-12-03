import { homedir } from 'node:os'
import { resolve } from 'node:path'

export type Role = 'hub' | 'satellite'
export const stateRoot = resolve(
  process.env.MUX_STATE_DIR || resolve(homedir(), '.mux'),
)
export const webDirectory = new URL('../../../apps/web/', import.meta.url)

export function stateDirectory(role: Role) {
  return resolve(stateRoot, role)
}
