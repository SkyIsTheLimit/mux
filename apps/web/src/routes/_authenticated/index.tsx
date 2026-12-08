import { createFileRoute } from '@tanstack/react-router'
import { WorkspacePage } from '@/features/workspace/components/workspace-page'
import { loadWorkspace } from '@/features/workspace/server/load-machine'

export const Route = createFileRoute('/_authenticated/')({
  loader: () => loadWorkspace(),
  component: WorkspacePage,
})
