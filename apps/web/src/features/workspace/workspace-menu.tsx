import { MenuIcon, XIcon } from 'lucide-react'
import type { WorkspaceBot, WorkspaceChatSummary } from '@mux/protocol'
import { Button } from '@/components/ui/button'
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from '@/components/ui/drawer'

import { Separator } from '@/components/ui/separator'
import { DrawerWorkspaceBots } from './drawer-workspace-bots'
import { DrawerWorkspaceChats } from './drawer-workspace-chats'
import { DrawerWorkspacePicker } from './drawer-workspace-picker'
import type { WorkspaceOption } from './drawer-workspace-picker'

export function WorkspaceMenu({
  active,
  workspaces,
  bots,
  chats,
  activeChatId,
  workspaceChatId,
}: {
  active: string
  workspaces?: WorkspaceOption[]
  bots: WorkspaceBot[]
  chats: WorkspaceChatSummary[]
  activeChatId?: string
  workspaceChatId?: string
}) {
  return (
    <Drawer swipeDirection="left">
      <DrawerTrigger
        render={
          <Button size="icon-lg" variant="outline" aria-label="Open menu" />
        }
      >
        <MenuIcon aria-hidden="true" />
      </DrawerTrigger>
      <DrawerContent>
        <DrawerHeader className="flex-row items-center justify-between pt-[max(1rem,env(safe-area-inset-top))] pl-[max(1rem,env(safe-area-inset-left))]">
          <DrawerTitle>Menu</DrawerTitle>
          <DrawerClose
            render={
              <Button size="icon" variant="ghost" aria-label="Close menu" />
            }
          >
            <XIcon aria-hidden="true" />
          </DrawerClose>
        </DrawerHeader>
        <div className="flex min-h-0 flex-col gap-4 overflow-y-auto p-4 pl-[max(1rem,env(safe-area-inset-left))]">
          {workspaces?.length ? (
            <>
              <DrawerWorkspacePicker active={active} workspaces={workspaces} />
              <Separator />
            </>
          ) : null}
          <DrawerWorkspaceBots
            bots={bots}
            chats={chats}
            activeChatId={activeChatId}
          />
          <Separator />
          <DrawerWorkspaceChats
            chats={chats}
            activeChatId={activeChatId}
            bots={bots}
            workspaceChatId={workspaceChatId}
          />
        </div>
      </DrawerContent>
    </Drawer>
  )
}
