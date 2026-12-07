import type { WorkspaceChatSummary, WorkspaceBot } from '@mux/protocol'
import { CheckIcon } from 'lucide-react'
import { Button, buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { DrawerClose } from '@/components/ui/drawer'

export function DrawerWorkspaceChats({
  chats,
  activeChatId,
  bots,
  workspaceChatId,
}: {
  chats: WorkspaceChatSummary[]
  activeChatId?: string
  bots: WorkspaceBot[]
  workspaceChatId?: string
}) {
  return (
    <section aria-label="Chats" className="flex flex-col gap-2">
      <h2 className="text-sm text-label font-label">Chats</h2>
      {chats.length ? (
        <ul className="flex flex-col gap-1">
          {chats.map(({ id, title, botId }) => {
            const label =
              title ||
              bots.find((bot) => bot.id === botId)?.name ||
              'Untitled chat'
            return (
              <li key={id}>
                {id === activeChatId ? (
                  <DrawerClose
                    render={
                      <Button
                        variant="ghost"
                        aria-current="true"
                        className="w-full justify-between"
                      />
                    }
                  >
                    <span className="min-w-0 truncate">{label}</span>
                    <CheckIcon aria-hidden="true" />
                  </DrawerClose>
                ) : (
                  <a
                    href={id === workspaceChatId ? '/' : `/?chat=${id}`}
                    className={cn(
                      buttonVariants({ variant: 'ghost' }),
                      'w-full justify-start',
                    )}
                  >
                    <span className="min-w-0 truncate">{label}</span>
                  </a>
                )}
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="text-sm text-label">No chats yet</p>
      )}
    </section>
  )
}
