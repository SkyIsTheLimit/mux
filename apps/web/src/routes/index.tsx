import { createFileRoute } from '@tanstack/react-router'
import { loadWorkspace } from '@/features/workspace/server/load-machine'
import { WorkspaceAccess } from '@/features/workspace/components/workspace-access'

export const Route = createFileRoute('/')({
  loader: () => loadWorkspace(),
  component: WorkspaceAccess,
})
