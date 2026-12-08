import { queryOptions } from '@tanstack/react-query'
import type { hubClientForWorkspace } from '@/lib/hub-client-for-workspace'

type Request = ReturnType<typeof hubClientForWorkspace>['request']

export type Profile = { name: string; title: string }

export type Skill = {
  id: string
  name: string
  description: string
  source: 'builtin' | 'shared' | 'bot'
  enabled: boolean
}

export function botProfileQuery(request: Request, workspaceKey: string) {
  return queryOptions({
    queryKey: ['bot-profile', workspaceKey] as const,
    queryFn: async ({ signal }): Promise<Profile> => {
      const data = await request('bot/profile', undefined, 'GET', signal)
      if (typeof data?.name !== 'string' || typeof data?.title !== 'string')
        throw new Error('The Hub did not return a bot profile.')
      return data
    },
    retry: false,
  })
}

export function botInstructionsQuery(request: Request, workspaceKey: string) {
  return queryOptions({
    queryKey: ['bot-instructions', workspaceKey] as const,
    queryFn: async ({ signal }): Promise<string> => {
      const data = await request('bot/instructions', undefined, 'GET', signal)
      if (typeof data?.text !== 'string')
        throw new Error('The Hub did not return bot instructions.')
      return data.text
    },
    retry: false,
  })
}

export function botSkillsQuery(request: Request, workspaceKey: string) {
  return queryOptions({
    queryKey: ['bot-skills', workspaceKey] as const,
    queryFn: async ({ signal }): Promise<Skill[]> =>
      (await request('bot/skills', undefined, 'GET', signal)).skills,
    retry: false,
  })
}
