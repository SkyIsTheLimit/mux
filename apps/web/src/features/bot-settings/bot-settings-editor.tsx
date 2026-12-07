import { useId, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { useWorkspaceRequest } from '@/features/shared/use-workspace-request'
import { BotSkillsPanel } from './bot-skills-panel'
import { botSettingsPath } from './bot-settings-path'

type Profile = { name: string; title: string }

export function BotSettingsEditor({
  workspaceKey,
  botId,
  onClose,
}: {
  workspaceKey: string
  botId?: string
  onClose: () => void
}) {
  const request = useWorkspaceRequest()
  const client = useQueryClient()
  const id = useId()
  const profileKey = ['bot-profile', workspaceKey, botId] as const
  const instructionsKey = ['bot-instructions', workspaceKey, botId] as const
  const [profileDraft, setProfileDraft] = useState<Partial<Profile>>({})
  const [instructionsDraft, setInstructionsDraft] = useState<string>()
  const profile = useQuery({
    queryKey: profileKey,
    queryFn: async ({ signal }): Promise<Profile> => {
      const data = await request(
        botSettingsPath('profile', botId),
        undefined,
        'GET',
        signal,
      )
      if (typeof data?.name !== 'string' || typeof data?.title !== 'string')
        throw new Error('The Hub did not return a bot profile.')
      return data
    },
    retry: false,
  })
  const instructions = useQuery({
    queryKey: instructionsKey,
    queryFn: async ({ signal }): Promise<string> => {
      const data = await request(
        botSettingsPath('instructions', botId),
        undefined,
        'GET',
        signal,
      )
      if (typeof data?.text !== 'string')
        throw new Error('The Hub did not return bot instructions.')
      return data.text
    },
    retry: false,
  })
  const save = useMutation({
    mutationFn: async (changes: {
      profile?: Profile
      instructions?: string
    }) => {
      if (changes.profile) {
        const updated: Profile = await request(
          botSettingsPath('profile', botId),
          changes.profile,
          'PATCH',
        )
        client.setQueryData(profileKey, updated)
        setProfileDraft({})
        void client.invalidateQueries({ queryKey: ['machine'] })
      }
      if (changes.instructions !== undefined) {
        await request(
          botSettingsPath('instructions', botId),
          { text: changes.instructions },
          'PATCH',
        )
        client.setQueryData(instructionsKey, changes.instructions)
      }
    },
    onSuccess: onClose,
  })
  const name = profileDraft.name ?? profile.data?.name ?? ''
  const title = profileDraft.title ?? profile.data?.title ?? ''
  const text = instructionsDraft ?? instructions.data ?? ''
  const profileChanged =
    profile.data !== undefined &&
    (name.trim() !== profile.data.name || title.trim() !== profile.data.title)
  const instructionsChanged =
    instructions.data !== undefined && text !== instructions.data
  const tooLong = new TextEncoder().encode(text).length > 65_536
  const canSave =
    !save.isPending &&
    !tooLong &&
    (!profileChanged || Boolean(name.trim())) &&
    (profileChanged || instructionsChanged)
  const error = save.error?.message

  return (
    <form
      className="flex min-h-0 flex-1 flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (canSave)
          save.mutate({
            profile: profileChanged
              ? { name: name.trim(), title: title.trim() }
              : undefined,
            instructions: instructionsChanged ? text : undefined,
          })
      }}
    >
      <div className="grid shrink-0 grid-cols-2 gap-3">
        <div className="min-w-0 space-y-2">
          <Label
            htmlFor={id + '-name'}
            className="text-sm font-normal text-muted-foreground/50"
          >
            Name
          </Label>
          <Input
            id={id + '-name'}
            value={name}
            maxLength={80}
            required
            disabled={!profile.data || save.isPending}
            onChange={(event) =>
              setProfileDraft({
                ...profileDraft,
                name: event.currentTarget.value,
              })
            }
          />
        </div>
        <div className="min-w-0 space-y-2">
          <Label
            htmlFor={id + '-title'}
            className="text-sm font-normal text-muted-foreground/50"
          >
            Title
          </Label>
          <Input
            id={id + '-title'}
            value={title}
            maxLength={240}
            disabled={!profile.data || save.isPending}
            onChange={(event) =>
              setProfileDraft({
                ...profileDraft,
                title: event.currentTarget.value,
              })
            }
          />
        </div>
      </div>
      {profile.isError && (
        <p role="alert" className="text-sm text-destructive">
          {profile.error.message}
        </p>
      )}
      <Tabs defaultValue="instructions" className="min-h-0 flex-1">
        <TabsList
          variant="line"
          aria-label="Bot settings sections"
          className="shrink-0"
        >
          <TabsTrigger value="instructions">Instructions</TabsTrigger>
          <TabsTrigger value="skills">Skills</TabsTrigger>
        </TabsList>
        <TabsContent value="instructions" className="min-h-0 overflow-y-auto">
          <Label htmlFor={id + '-instructions'} className="sr-only">
            Markdown instructions
          </Label>
          <Textarea
            id={id + '-instructions'}
            className="h-full resize-none font-mono"
            value={text}
            onChange={(event) =>
              setInstructionsDraft(event.currentTarget.value)
            }
            disabled={instructions.data === undefined || save.isPending}
            placeholder={
              instructions.isPending ? 'Loading instructions…' : undefined
            }
            spellCheck={false}
            aria-invalid={tooLong || undefined}
          />
        </TabsContent>
        <TabsContent value="skills" className="min-h-0 overflow-y-auto">
          <BotSkillsPanel workspaceKey={workspaceKey} botId={botId} />
        </TabsContent>
      </Tabs>
      {(error || tooLong || instructions.isError) && (
        <p role="alert" className="text-sm text-destructive">
          {error ??
            (tooLong
              ? 'Keep instructions under 64 KB.'
              : instructions.error?.message)}
        </p>
      )}
      <div className="flex shrink-0 justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          disabled={save.isPending}
        >
          Cancel
        </Button>
        <Button type="submit" disabled={!canSave}>
          {save.isPending ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </form>
  )
}
