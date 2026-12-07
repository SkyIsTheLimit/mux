import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerTitle,
} from '@/components/ui/drawer'
import { NewTaskForm, TaskEditor } from '@/features/tasks'
import { workspaceTabIcons, workspaceTabs } from './workspace-tabs'

import { Activity } from '@/features/activity'
import { Button } from '@/components/ui/button'
import { Chat } from '@/features/chat'
import type { ReactNode } from 'react'
import type { Control, Machine, NewTask, Task, TaskEdit } from '@mux/protocol'
import type { WorkspaceTab } from './workspace-tabs'
import { WorkspaceViews } from './workspace-views'
import { XIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { WorkspaceLayout } from './workspace-layout'
import { useMobile } from './use-mobile'
import { useState } from 'react'

export function WorkspacePanel({
  connection,
  sending,
  sentMessageId,
  actions,
  chatHeader,
  afterMessages,
  desktopSettings,
  composer,
}: {
  connection?: Pick<Machine, 'chat' | 'projects'>
  sending: boolean
  sentMessageId?: string
  actions: {
    build: (id: string, targetId?: string) => Promise<boolean>
    createTask: (input: NewTask) => Promise<void>
    edit: (id: string, input: TaskEdit) => Promise<void>
    remove: (id: string) => Promise<void>
    control: (id: string, input: Control) => Promise<boolean>
  }
  chatHeader: ReactNode
  afterMessages?: ReactNode
  desktopSettings: ReactNode
  composer: ReactNode
}) {
  const mobile = useMobile()
  const [tab, setTab] = useState<WorkspaceTab>('Tasks')
  const [sheet, setSheet] = useState(false)
  const [layout, setLayout] = useState<'list' | 'board'>('list')
  const [editingId, setEditingId] = useState<string>()
  const { build, edit, remove, createTask, control } = actions
  const close = () => setEditingId(undefined)
  const creating = editingId === 'new'
  const title = creating ? 'New Task' : 'Edit task'
  const currentTask = connection?.chat?.tasks.find(
    (task) => task.id === editingId,
  )
  const editor = creating ? (
    <NewTaskForm
      onSave={createTask}
      onClose={close}
      projects={connection?.projects ?? []}
    />
  ) : currentTask ? (
    <TaskEditor
      key={currentTask.id}
      projects={connection?.projects ?? []}
      task={currentTask}
      onClose={close}
      onSave={(input) => edit(currentTask.id, input)}
      onDelete={() => remove(currentTask.id)}
    />
  ) : null
  const taskView = {
    tasks: connection?.chat?.tasks ?? [],
    projects: connection?.projects ?? [],
    busy: sending,
    onOpen: (task: Task) => setEditingId(task.id),
    onBuild: build,
  }
  const newTask = (
    <Button
      variant="outline"
      size="lg"
      disabled={!connection?.chat}
      onClick={() => setEditingId('new')}
    >
      New Task
    </Button>
  )
  const panel = (
    <WorkspaceViews
      tab={tab}
      onTabChange={setTab}
      taskView={taskView}
      newTask={newTask}
      layout={layout}
      onToggleLayout={() => setLayout(layout === 'list' ? 'board' : 'list')}
      variant={mobile ? 'default' : 'line'}
      layoutButtonVariant={mobile ? 'outline' : 'ghost'}
      closeControl={
        mobile ? (
          <DrawerClose
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                className="sr-only focus-visible:not-sr-only"
                aria-label="Close workspace"
              />
            }
          >
            <XIcon />
          </DrawerClose>
        ) : (
          desktopSettings
        )
      }
      activity={<Activity busy={sending} onControl={control} />}
    />
  )
  const chat = (
    <Chat
      messages={connection?.chat?.messages}
      botCount={connection?.chat?.responders?.bots.length}
      sentMessageId={sentMessageId}
      afterMessages={afterMessages}
      className="[--chat-top:calc(max(1.25rem,env(safe-area-inset-top))+127px+var(--mux-viewport-top,0px))] [--chat-bottom:calc(116px+max(1rem,env(safe-area-inset-bottom)))] md:[--chat-top:159px] md:[--chat-bottom:82px]"
    >
      {chatHeader}
      <footer
        data-chat-edge="bottom"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-10 pt-2 pr-[max(1rem,env(safe-area-inset-right))] pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] md:pt-4"
      >
        {composer}
        <nav
          aria-label="Workspace"
          className="mt-1 grid grid-cols-3 gap-2.5 rounded-xl border bg-card p-2 md:hidden"
        >
          {workspaceTabs.map((name) => {
            const Icon = workspaceTabIcons[name]
            return (
              <Button
                variant="outline"
                size="lg"
                className="pointer-events-auto"
                disabled={mobile === undefined}
                key={name}
                onClick={() => {
                  setTab(name)
                  setSheet(true)
                }}
              >
                <Icon data-icon="inline-start" />
                {name}
              </Button>
            )
          })}
        </nav>
      </footer>
    </Chat>
  )
  return (
    <WorkspaceLayout
      mobile={mobile}
      chat={chat}
      panel={panel}
      mobileDrawer={
        <Drawer
          open={sheet || Boolean(editor)}
          onOpenChange={(open) => {
            setSheet(open)
            if (!open) close()
          }}
        >
          <DrawerContent
            className={cn(
              'data-[swipe-direction=down]:rounded-none',
              editor ? 'h-[min(531px,90dvh)]' : 'h-[64.42dvh]',
            )}
          >
            <DrawerTitle
              className={
                editor
                  ? 'shrink-0 px-4 pt-[19px] text-lg [@media(max-height:640px)]:pt-2'
                  : 'sr-only'
              }
            >
              {editor ? title : 'Workspace'}
            </DrawerTitle>
            {editor ? (
              <div className="flex min-h-0 flex-1 flex-col px-4 pt-4 pb-[max(2rem,env(safe-area-inset-bottom))] [@media(max-height:640px)]:pt-2 [@media(max-height:640px)]:pb-[max(1rem,env(safe-area-inset-bottom))]">
                {editor}
              </div>
            ) : (
              panel
            )}
          </DrawerContent>
        </Drawer>
      }
      desktopDialog={
        editor && (
          <Dialog
            open
            onOpenChange={(open) => {
              if (!open) close()
            }}
          >
            {creating ? (
              <DialogContent
                showCloseButton={false}
                className="max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)] rounded-2xl p-6 ring-border sm:max-w-[30rem]"
              >
                <DialogTitle>New Task</DialogTitle>
                {editor}
              </DialogContent>
            ) : (
              <DialogContent className="max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)] sm:max-w-lg">
                <DialogHeader>
                  <DialogTitle>Edit task</DialogTitle>
                  <DialogDescription className="sr-only">
                    Change the task title, description, or status.
                  </DialogDescription>
                </DialogHeader>
                {editor}
              </DialogContent>
            )}
          </Dialog>
        )
      }
    />
  )
}
