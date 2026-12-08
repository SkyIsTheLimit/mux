import { Grid2X2Icon, ListIcon } from 'lucide-react'
import { KanbanBoard, TaskList } from '@mux/core/tasks/components'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@mux/ui/tabs'
import { workspaceTabIcons, workspaceTabs } from '../workspace-tabs'

import { Artifacts } from '@/features/workspace/components/artifacts/artifacts'
import { Button } from '@mux/ui/button'
import type { ReactNode } from 'react'
import type { TaskViewProps } from '@mux/core/tasks/components'
import type { WorkspaceTab } from '../workspace-tabs'

export function WorkspaceViews({
  tab,
  onTabChange,
  taskView,
  newTask,
  layout,
  onToggleLayout,
  variant,
  layoutButtonVariant,
  closeControl,
  activity,
}: {
  tab: WorkspaceTab
  onTabChange: (tab: WorkspaceTab) => void
  taskView: TaskViewProps
  newTask: ReactNode
  layout: 'list' | 'board'
  onToggleLayout: () => void
  variant: 'default' | 'line'
  layoutButtonVariant: 'outline' | 'ghost'
  closeControl?: ReactNode
  activity: ReactNode
}) {
  return (
    <Tabs
      value={tab}
      onValueChange={(next) => {
        if (workspaceTabs.includes(next as WorkspaceTab))
          onTabChange(next as WorkspaceTab)
      }}
      className="min-h-0 flex-1 gap-0"
    >
      <div className="flex shrink-0 items-center justify-between gap-1 px-4 pt-4 md:border-b md:pt-2">
        <TabsList aria-label="Workspace views" variant={variant}>
          {workspaceTabs.map((name) => {
            const Icon = workspaceTabIcons[name]
            return (
              <TabsTrigger
                value={name}
                key={name}
                render={<Button variant="ghost" size="lg" />}
              >
                <Icon />
                {name}
              </TabsTrigger>
            )
          })}
        </TabsList>
        {closeControl}
      </div>
      <TabsContent value="Tasks" className="flex min-h-0 flex-col">
        <section
          aria-label="Tasks"
          className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 px-4 pt-6 pb-4 md:pt-4"
        >
          <div className="flex shrink-0 items-center justify-between gap-2">
            {newTask}
            <Button
              variant={layoutButtonVariant}
              size="icon-sm"
              aria-label={layout === 'list' ? 'Board' : 'List'}
              title={layout === 'list' ? 'Board' : 'List'}
              onClick={onToggleLayout}
            >
              {layout === 'list' ? <Grid2X2Icon /> : <ListIcon />}
            </Button>
          </div>
          {layout === 'list' ? (
            <TaskList {...taskView} />
          ) : (
            <KanbanBoard {...taskView} />
          )}
        </section>
      </TabsContent>
      <TabsContent value="Artifacts" className="flex min-h-0 flex-col">
        <Artifacts />
      </TabsContent>
      <TabsContent value="Activity" className="flex min-h-0 flex-col">
        {activity}
      </TabsContent>
    </Tabs>
  )
}
