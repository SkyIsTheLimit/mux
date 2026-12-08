import { useMemo } from 'react'
import { useSuspenseQuery } from '@tanstack/react-query'
import { workspaceQuery } from '@/features/workspace/queries/workspace-queries'
import { hubClientForWorkspace } from '@/lib/hub-client-for-workspace'

export function useActiveWorkspace() {
  return useSuspenseQuery(workspaceQuery).data
}

export function useWorkspaceClient() {
  const { workspaceKey } = useActiveWorkspace()
  return useMemo(() => hubClientForWorkspace(workspaceKey), [workspaceKey])
}
