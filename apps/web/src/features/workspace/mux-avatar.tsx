import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { useId, useState } from 'react'
import { BotIcon } from 'lucide-react'
import type { WorkspaceBot } from '@mux/protocol'

import { InteractiveCharacter } from '@mux/characters'
import { BotInstructions } from '@/features/bot-settings/bot-instructions'
import { Spinner } from '@agilek/cli-loaders'
import { cn } from '@/lib/utils'

function MuxName({
  id,
  name,
  pending,
}: {
  id: string
  name: string
  pending: boolean
}) {
  const loader = pending && (
    <Spinner
      name="breathe"
      aria-hidden="true"
      className="w-4 shrink-0 justify-center text-sm text-primary"
    />
  )

  return (
    <span
      className={cn(
        'flex items-center gap-1 rounded-xl border bg-card py-1',
        pending ? 'px-2' : 'px-5',
      )}
    >
      {loader}
      <span id={id} className="text-base">
        {name}
      </span>
      {loader}
    </span>
  )
}

export function MuxAvatar({
  pending = false,
  workspaceKey,
  mobile = false,
  bot,
}: {
  pending?: boolean
  workspaceKey: string
  mobile?: boolean
  bot?: WorkspaceBot
}) {
  const [open, setOpen] = useState(false)
  const nameId = useId()
  const name = bot?.name ?? 'Mux'
  const isMux = !bot || bot.presetKey === 'mux'

  return (
    <>
      <h1 aria-labelledby={nameId} className="relative z-10">
        <BotInstructions
          workspaceKey={workspaceKey}
          botId={bot?.id}
          mobile={mobile}
          open={open}
          onOpenChange={setOpen}
          trigger={
            <button
              type="button"
              aria-label={`${name} instructions`}
              className="pointer-events-auto flex cursor-pointer flex-col items-center gap-1 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              <Avatar className="size-22 border-4 border-border bg-background">
                {isMux ? (
                  <InteractiveCharacter
                    name="mux"
                    scale={1.1}
                    state={pending ? 'working' : open ? 'awake' : 'idle'}
                  >
                    <AvatarFallback aria-hidden="true" />
                  </InteractiveCharacter>
                ) : (
                  <AvatarFallback aria-hidden="true">
                    <BotIcon className="size-8" />
                  </AvatarFallback>
                )}
              </Avatar>
              <MuxName id={nameId} name={name} pending={pending} />
            </button>
          }
        />
      </h1>
      <span role="status" className="sr-only">
        {pending ? `${name} is active` : ''}
      </span>
    </>
  )
}
