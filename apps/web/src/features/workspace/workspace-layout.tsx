import type { ReactNode } from 'react'
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from '@/components/ui/resizable'

export function WorkspaceLayout({
  mobile,
  chat,
  panel,
  mobileDrawer,
  desktopDialog,
}: {
  mobile: boolean | undefined
  chat: ReactNode
  panel: ReactNode
  mobileDrawer: ReactNode
  desktopDialog: ReactNode
}) {
  if (mobile === undefined)
    return (
      <div className="grid min-h-0 flex-1 md:grid-cols-[40.5%_1fr]">
        {chat}
        <aside className="hidden min-h-0 flex-col border-l md:flex">
          {panel}
        </aside>
      </div>
    )

  if (mobile)
    return (
      <>
        {chat}
        {mobileDrawer}
      </>
    )

  return (
    <ResizablePanelGroup orientation="horizontal" className="min-h-0 flex-1">
      <ResizablePanel id="chat" defaultSize="40.5%" minSize="280px">
        {chat}
      </ResizablePanel>
      <ResizableHandle aria-label="Resize workspace" />
      <ResizablePanel id="workspace" defaultSize="59.5%" minSize="320px">
        <aside className="flex h-full min-h-0 min-w-0 flex-col bg-background">
          {panel}
          {desktopDialog}
        </aside>
      </ResizablePanel>
    </ResizablePanelGroup>
  )
}
