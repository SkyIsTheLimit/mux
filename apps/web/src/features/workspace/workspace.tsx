import { useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { WorkspaceContent } from './workspace-content'
import type { WorkspaceProps } from './workspace-content'

export function Workspace(props: WorkspaceProps) {
  const [queryClient] = useState(() => new QueryClient())
  return (
    <QueryClientProvider client={queryClient}>
      <WorkspaceContent {...props} />
    </QueryClientProvider>
  )
}
