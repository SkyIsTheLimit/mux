import { MachineContext } from '../hooks/machine-context'
import { useActiveWorkspace } from '../hooks/use-workspace-request'
import { useMachine } from '../hooks/use-machine'
import { WorkspaceContent } from './workspace-content'

export function Workspace() {
  const { workspaceKey } = useActiveWorkspace()
  return <WorkspaceState key={workspaceKey} />
}

function WorkspaceState() {
  const machine = useMachine()
  return (
    <MachineContext value={machine}>
      <WorkspaceContent />
    </MachineContext>
  )
}
