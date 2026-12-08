import { botSkillsQuery } from '../../queries/bot-queries'
import { updateBotSkillMutation } from '../../mutations/bot-mutations'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button } from '@mux/ui/button'
import { useWorkspaceRequest } from '@/features/workspace/hooks/use-workspace-request'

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

export function BotSkillsPanel({ workspaceKey }: { workspaceKey: string }) {
  const request = useWorkspaceRequest()
  const client = useQueryClient()
  const catalog = useQuery(botSkillsQuery(request, workspaceKey))
  const update = useMutation(updateBotSkillMutation(request, client, workspaceKey))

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
