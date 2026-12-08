import { Avatar, AvatarFallback } from '@mux/ui/avatar'
import { useId, useState } from 'react'

import { InteractiveCharacter } from '@mux/characters'
import { BotInstructions } from '@/features/settings/components/bot/bot-instructions'
import { Spinner } from '@agilek/cli-loaders'
import { cn } from '@mux/ui/utils'

function MuxName({ id, pending }: { id: string; pending: boolean }) {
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
        Mux
      </span>
      {loader}
    </span>
  )
}

export function MuxAvatar({
  pending = false,
  workspaceKey,
  mobile = false,
}: {
  pending?: boolean
  workspaceKey: string
  mobile?: boolean
}) {
  const [open, setOpen] = useState(false)
  const nameId = useId()

  return (
    <>
      <h1 aria-labelledby={nameId} className="relative z-10">
        <BotInstructions
          workspaceKey={workspaceKey}
          mobile={mobile}
          open={open}
          onOpenChange={setOpen}
          trigger={
            <button
              type="button"
              aria-label="Mux instructions"
              className="pointer-events-auto flex cursor-pointer flex-col items-center gap-1 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              <Avatar className="size-22 border-4 border-border bg-background">
                <InteractiveCharacter
                  name="mux"
                  scale={1.1}
                  state={pending ? 'working' : open ? 'awake' : 'idle'}
                >
                  <AvatarFallback aria-hidden="true"></AvatarFallback>
                </InteractiveCharacter>
              </Avatar>
              <MuxName id={nameId} pending={pending} />
            </button>
          }
        />
      </h1>
      <span role="status" className="sr-only">
        {pending ? 'Mux is active' : ''}
      </span>
    </>
  )
}
