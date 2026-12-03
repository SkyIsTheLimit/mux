import { createFileRoute } from '@tanstack/react-router'
import { loadWorkspace } from '@/features/workspace/load-machine'
import { WorkspaceAccess } from '@/features/workspace/workspace-access'

export const Route = createFileRoute('/')({
  loader: () => loadWorkspace(),
  component: WorkspaceAccess,
})
