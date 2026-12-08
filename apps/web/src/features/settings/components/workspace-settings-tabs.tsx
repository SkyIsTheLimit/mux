import { useRef, useState } from 'react'
import { ArrowLeftIcon } from 'lucide-react'
import { DialogHeader, DialogTitle } from '@mux/ui/dialog'
import { DrawerHeader, DrawerTitle } from '@mux/ui/drawer'
import { NewWorkerForm } from './workers/new-worker-form'
import type { Machine } from '@mux/protocol'
import { Button } from '@mux/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@mux/ui/tabs'
import { CustomWorkers } from './workers/custom-workers'
import { SettingsProjects } from './settings-projects'

export function WorkspaceSettingsTabs({
  presentation,
  satellites,
  projects,
  loadingProjects,
  onAddProject,
}: {
  presentation: 'drawer' | 'dialog'
  satellites?: Machine['machines']
  projects: Machine['projects']
  loadingProjects: boolean
  onAddProject: () => void
}) {
  const [view, setView] = useState('general')
  const restoreNewWorkerFocus = useRef(false)
  const creating = view === 'new-worker'
  const Header = presentation === 'drawer' ? DrawerHeader : DialogHeader
  const Title = presentation === 'drawer' ? DrawerTitle : DialogTitle

  function showWorkers() {
    restoreNewWorkerFocus.current = true
    setView('workers')
  }

  const content = creating ? (
    <NewWorkerForm satellites={satellites} onCreated={showWorkers} />
  ) : (
    <Tabs
      value={view}
      onValueChange={setView}
      className="min-h-0 w-full flex-1"
    >
      <div className="-mx-4 border-b px-4">
        <TabsList
          variant="line"
          aria-label="Settings sections"
          className="shrink-0"
        >
          <TabsTrigger value="general">General</TabsTrigger>
          <TabsTrigger value="projects">Projects</TabsTrigger>
          <TabsTrigger value="satellites">Satellites</TabsTrigger>
          <TabsTrigger value="workers">Workers</TabsTrigger>
        </TabsList>
      </div>
      <TabsContent value="general" className="min-h-0 overflow-y-auto" />
      <TabsContent
        value="projects"
        className="min-h-0 space-y-2 overflow-y-auto"
      >
        <SettingsProjects
          projects={projects}
          loading={loadingProjects}
          onAddProject={onAddProject}
        />
      </TabsContent>
      <TabsContent value="satellites" />
      <TabsContent
        value="workers"
        className="min-h-0 space-y-3 overflow-y-auto"
      >
        <section className="space-y-2">
          <h3 className="text-sm font-normal text-muted-foreground/50">
            Shared
          </h3>
          <ul>
            <li className="space-y-1 rounded-lg border p-3">
              <p className="font-medium">Coding Agent Worker</p>
              <p className="text-muted-foreground">
                Works on code in a project folder or worktree.
              </p>
            </li>
          </ul>
        </section>
        <section className="space-y-2">
          <h3 className="text-sm font-normal text-muted-foreground/50">
            Custom
          </h3>
          <CustomWorkers />
          <Button
            variant="outline"
            onClick={() => setView('new-worker')}
            ref={(button) => {
              if (button && restoreNewWorkerFocus.current) {
                restoreNewWorkerFocus.current = false
                button.focus()
              }
            }}
          >
            New Worker
          </Button>
        </section>
      </TabsContent>
    </Tabs>
  )

  return (
    <>
      <Header className="shrink-0 text-left">
        <div className="flex items-center gap-2">
          {creating && (
            <Button
              variant="ghost"
              size="icon"
              aria-label="Back to Workers"
              onClick={showWorkers}
            >
              <ArrowLeftIcon aria-hidden="true" />
            </Button>
          )}
          <Title>{creating ? 'New Worker' : 'Settings'}</Title>
        </div>
      </Header>
      {presentation === 'drawer' ? (
        <div className="flex min-h-0 flex-1 px-4 py-4">{content}</div>
      ) : (
        content
      )}
    </>
  )
}
