import { createFileRoute } from '@tanstack/react-router'
import { requireSession } from '@/features/auth/server/require-session'
import { WorkspaceUnavailable } from '@/features/workspace/components/workspace-unavailable'

export const Route = createFileRoute('/_authenticated')({
  beforeLoad: () => requireSession(),
  errorComponent: WorkspaceUnavailable,
})
