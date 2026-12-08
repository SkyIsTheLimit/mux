import { createContext, use } from 'react'
import type { useMachine } from './use-machine'

export const MachineContext = createContext<ReturnType<
  typeof useMachine
> | null>(null)

export function useWorkspaceMachine() {
  const machine = use(MachineContext)
  if (!machine) throw new Error('An open workspace is required.')
  return machine
}
