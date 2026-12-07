import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { useWorkspaceRequest } from '@/features/shared/use-workspace-request'
import { botSettingsPath } from './bot-settings-path'

type Skill = {
  id: string
  name: string
  description: string
  source: 'builtin' | 'shared' | 'bot'
  enabled: boolean
}

const groups = [
  ['builtin', 'Built-in', 'No required skills.'],
  [
    'shared',
    'Shared',
    'Add a skill folder with a SKILL.md under ~/.mux/skills.',
  ],
  [
    'bot',
    'This bot',
    'Add a skill folder with a SKILL.md under this bot’s skills folder.',
  ],
] as const

export function BotSkillsPanel({
  workspaceKey,
  botId,
}: {
  workspaceKey: string
  botId?: string
}) {
  const request = useWorkspaceRequest()
  const client = useQueryClient()
  const key = ['bot-skills', workspaceKey, botId] as const
  const catalog = useQuery({
    queryKey: key,
    queryFn: async ({ signal }): Promise<Skill[]> =>
      (
        await request(
          botSettingsPath('skills', botId),
          undefined,
          'GET',
          signal,
        )
      ).skills,
    retry: false,
  })
  const update = useMutation({
    mutationFn: ({ id, enabled }: Pick<Skill, 'id' | 'enabled'>) =>
      request(botSettingsPath('skills', botId), { id, enabled }, 'PATCH'),
    onSuccess: () => client.invalidateQueries({ queryKey: key }),
  })

  if (catalog.isPending) return <p role="status">Loading skills…</p>
  if (catalog.isError) return <p role="alert">{catalog.error.message}</p>

  return (
    <div className="space-y-4">
      {update.isError && (
        <p role="alert" className="text-destructive">
          {update.error.message}
        </p>
      )}
      {groups.map(([source, label, empty]) => {
        const skills = catalog.data.filter((skill) => skill.source === source)
        return (
          <section key={source} className="space-y-2">
            <h3 className="text-sm font-normal text-muted-foreground/50">
              {label}
            </h3>
            {skills.length ? (
              <ul className="divide-y rounded-lg border">
                {skills.map(({ id, name, description, enabled }) => (
                  <li
                    key={id}
                    className="flex items-center justify-between gap-3 p-3"
                  >
                    <div className="min-w-0 break-words">
                      <p className="font-medium">{name}</p>
                      {description && (
                        <p className="text-muted-foreground">{description}</p>
                      )}
                    </div>
                    {source === 'builtin' ? (
                      <span className="text-muted-foreground">Required</span>
                    ) : (
                      <Button
                        type="button"
                        aria-label={`${label}: ${enabled ? 'Disable' : 'Enable'} ${name}`}
                        disabled={update.isPending}
                        size="sm"
                        variant="outline"
                        onClick={() => update.mutate({ id, enabled: !enabled })}
                      >
                        {enabled ? 'Disable' : 'Enable'}
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground">{empty}</p>
            )}
          </section>
        )
      })}
    </div>
  )
}
