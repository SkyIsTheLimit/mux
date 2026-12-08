import { noop } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import {
  botInstructionsQuery,
  botProfileQuery,
  botSkillsQuery,
} from '@/features/settings/queries/bot-queries'
import { customWorkersQuery } from '@/features/settings/queries/worker-queries'
import { Workspace } from '@/features/workspace/components/workspace'
import {
  activityQuery,
  artifactsQuery,
  workspaceQuery,
} from '@/features/workspace/queries/workspace-queries'

export const Route = createFileRoute('/_authenticated/')({
  loader: async ({ context: { queryClient: client } }) => {
    const { workspaceKey } = await client.query({
      ...workspaceQuery,
      staleTime: 0,
    })
    void client.query(activityQuery(workspaceKey)).catch(noop)
    void client.query(artifactsQuery(workspaceKey)).catch(noop)
    void client.query(customWorkersQuery(workspaceKey)).catch(noop)
    void client.query(botProfileQuery(workspaceKey)).catch(noop)
    void client.query(botInstructionsQuery(workspaceKey)).catch(noop)
    void client.query(botSkillsQuery(workspaceKey)).catch(noop)
  },
  component: Workspace,
})
