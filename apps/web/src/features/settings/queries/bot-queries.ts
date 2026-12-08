import { readWorkspaceResource } from '@/features/workspace/server/read-workspace-resource'
import { queryOptions } from '@tanstack/react-query'

export type Profile = { name: string; title: string }
export type Skill = {
  id: string
  name: string
  description: string
  source: 'builtin' | 'shared' | 'bot'
  enabled: boolean
}

export function botProfileQuery(workspaceKey: string) {
  return queryOptions({
    queryKey: ['bot-profile', workspaceKey],
    queryFn: async ({ signal }): Promise<Profile> => {
      const data = await readWorkspaceResource({
        data: { workspaceKey, resource: 'bot/profile' },
        signal,
      })
      if (typeof data?.name !== 'string' || typeof data?.title !== 'string')
        throw new Error('The Hub did not return a bot profile.')
      return data
    },
    staleTime: 30_000,
    retry: false,
  })
}

export function botInstructionsQuery(workspaceKey: string) {
  return queryOptions({
    queryKey: ['bot-instructions', workspaceKey],
    queryFn: async ({ signal }): Promise<string> => {
      const data = await readWorkspaceResource({
        data: { workspaceKey, resource: 'bot/instructions' },
        signal,
      })
      if (typeof data?.text !== 'string')
        throw new Error('The Hub did not return bot instructions.')
      return data.text
    },
    staleTime: 30_000,
    retry: false,
  })
}

export function botSkillsQuery(workspaceKey: string) {
  return queryOptions({
    queryKey: ['bot-skills', workspaceKey],
    queryFn: async ({ signal }): Promise<Skill[]> =>
      (
        await readWorkspaceResource({
          data: { workspaceKey, resource: 'bot/skills' },
          signal,
        })
      ).skills,
    staleTime: 30_000,
    retry: false,
  })
}
