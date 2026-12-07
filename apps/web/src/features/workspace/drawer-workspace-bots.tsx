import { workspaceBot } from '@mux/protocol'
import type { Machine, WorkspaceBot, WorkspaceChatSummary } from '@mux/protocol'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useWorkspaceRequest } from '@/features/shared/use-workspace-request'
import { BotIcon, PlusIcon } from 'lucide-react'
import appLogo from '@/assets/app-logo.svg?url&no-inline'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button, buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { DrawerClose } from '@/components/ui/drawer'
import { Separator } from '@/components/ui/separator'

const circleButtonClass = 'size-11 rounded-full'

export function DrawerWorkspaceBots({
  bots,
  chats,
  activeChatId,
}: {
  bots: WorkspaceBot[]
  chats: WorkspaceChatSummary[]
  activeChatId?: string
}) {
  const request = useWorkspaceRequest()
  const client = useQueryClient()
  const create = useMutation({
    mutationFn: async () => workspaceBot.parse(await request('bots', {})),
    onSuccess: (bot) => {
      client.setQueryData<Machine>(['machine'], (current) =>
        current && !current.bots?.some(({ id }) => id === bot.id)
          ? { ...current, bots: [...(current.bots ?? []), bot] }
          : current,
      )
      return client.invalidateQueries({ queryKey: ['machine'] })
    },
  })
  const mux = bots.find(({ presetKey }) => presetKey === 'mux')
  const customBots = bots.filter(({ id }) => id !== mux?.id)

  function renderBot({ id, name, presetKey }: WorkspaceBot) {
    const chat = chats.find(({ botId }) => botId === id)
    const avatar = (
      <Avatar size="lg" aria-hidden="true">
        {presetKey === 'mux' && <AvatarImage src={appLogo} alt="" />}
        <AvatarFallback>
          <BotIcon className="size-4" />
        </AvatarFallback>
      </Avatar>
    )
    return (
      <li key={id}>
        {chat && chat.id === activeChatId ? (
          <DrawerClose
            render={
              <Button
                size="icon-lg"
                variant="outline"
                className={`${circleButtonClass} border-primary`}
                aria-label={name}
                aria-current="true"
              />
            }
          >
            {avatar}
          </DrawerClose>
        ) : chat ? (
          <a
            href={`/?chat=${chat.id}`}
            className={cn(
              buttonVariants({ size: 'icon-lg', variant: 'outline' }),
              circleButtonClass,
            )}
            aria-label={name}
          >
            {avatar}
          </a>
        ) : (
          <span role="img" aria-label={name}>
            {avatar}
          </span>
        )}
      </li>
    )
  }

  return (
    <section aria-label="Bots" className="flex flex-col gap-3">
      <h2 className="text-sm text-label font-label">Bots</h2>
      <ul className="flex flex-wrap items-center gap-3">
        {mux && (
          <>
            {renderBot(mux)}
            <li aria-hidden="true">
              <Separator orientation="vertical" className="h-7 w-px" />
            </li>
          </>
        )}
        <li>
          <Button
            size="icon-lg"
            variant="outline"
            className={circleButtonClass}
            aria-label="Add bot"
            disabled={create.isPending}
            onClick={() => create.mutate()}
          >
            <PlusIcon aria-hidden="true" />
          </Button>
        </li>
        {customBots.length
          ? customBots.map(renderBot)
          : [1, 2].map((slot) => (
              <li
                key={slot}
                aria-hidden="true"
                className={`${circleButtonClass} border border-dashed`}
              />
            ))}
      </ul>
      {create.isError && (
        <p role="alert" className="text-sm text-destructive">
          {create.error.message}
        </p>
      )}
    </section>
  )
}
