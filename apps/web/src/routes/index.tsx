import { createFileRoute } from '@tanstack/react-router'
import { workspaceChatSelection } from '@mux/protocol'
import { loadWorkspace } from '@/features/workspace/load-machine'
import { WorkspaceAccess } from '@/features/workspace/workspace-access'

export const Route = createFileRoute('/')({
  validateSearch: workspaceChatSelection,
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => loadWorkspace({ data: deps }),
  component: WorkspaceAccess,
})
