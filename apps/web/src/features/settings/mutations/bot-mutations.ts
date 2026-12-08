import { mutationOptions } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import {
  botInstructionsQuery,
  botProfileQuery,
  botSkillsQuery,
} from '../queries/bot-queries'
import type { Profile, Skill } from '../queries/bot-queries'
import type { hubClientForWorkspace } from '@/lib/hub-client-for-workspace'

type Request = ReturnType<typeof hubClientForWorkspace>['request']

export function saveBotSettingsMutation({
  request,
  client,
  workspaceKey,
  onProfileSaved,
  onSaved,
}: {
  request: Request
  client: QueryClient
  workspaceKey: string
  onProfileSaved: () => void
  onSaved: () => void
}) {
  return mutationOptions({
    mutationFn: async (changes: {
      profile?: Profile
      instructions?: string
    }) => {
      if (changes.profile) {
        const updated: Profile = await request(
          'bot/profile',
          changes.profile,
          'PATCH',
        )
        client.setQueryData(
          botProfileQuery(request, workspaceKey).queryKey,
          updated,
        )
        onProfileSaved()
        void client.invalidateQueries({ queryKey: ['machine'] })
      }
      if (changes.instructions !== undefined) {
        await request(
          'bot/instructions',
          { text: changes.instructions },
          'PATCH',
        )
        client.setQueryData(
          botInstructionsQuery(request, workspaceKey).queryKey,
          changes.instructions,
        )
      }
    },
    onSuccess: onSaved,
  })
}

export function updateBotSkillMutation(
  request: Request,
  client: QueryClient,
  workspaceKey: string,
) {
  return mutationOptions({
    mutationFn: ({ id, enabled }: Pick<Skill, 'id' | 'enabled'>) =>
      request('bot/skills', { id, enabled }, 'PATCH'),
    onSuccess: () =>
      client.invalidateQueries({
        queryKey: botSkillsQuery(request, workspaceKey).queryKey,
      }),
  })
}
