import { MonitorIcon, XIcon } from 'lucide-react'
import { useState } from 'react'
import type { RefObject } from 'react'
import type { ProjectLink } from '@mux/protocol'
import { Dialog, DialogContent, DialogTitle } from '@mux/ui/dialog'
import { Drawer, DrawerContent, DrawerTitle } from '@mux/ui/drawer'
import { NativeSelect, NativeSelectOption } from '@mux/ui/native-select'
import { Button } from '@mux/ui/button'
import { useMobile } from '@/features/workspace/hooks/use-mobile'
import { useWorkspaceMachine } from '@/features/workspace/hooks/machine-context'
import { useFolderBrowser } from '../hooks/use-folder-browser'
import { ProjectFolderList } from './project-folder-list'

export function AddProject({
  finalFocus,
  onClose,
  onAdded,
}: {
  finalFocus: RefObject<HTMLElement | null>
  onClose: () => void
  onAdded?: (selection: ProjectLink) => void
}) {
  const mobile = useMobile()
  const { connection, addProject } = useWorkspaceMachine()
  const online = connection?.machines?.filter((machine) => machine.online) ?? []
  const [chosen, setChosen] = useState('')
  const projects = connection?.projects ?? []
  const [linked, setLinked] = useState('')
  const [saving, setSaving] = useState(false)
  const machine = online.find(({ id }) => id === chosen)

  const browser = useFolderBrowser(machine?.id)

  function close() {
    if (!saving) onClose()
  }

  const contents = (
    <>
      <div className="flex shrink-0 items-center justify-between">
        {mobile ? (
          <DrawerTitle>Add Project</DrawerTitle>
        ) : (
          <DialogTitle>Add Project</DialogTitle>
        )}
        <Button
          aria-label="Close"
          variant="ghost"
          size="icon"
          disabled={saving}
          onClick={close}
        >
          <XIcon />
        </Button>
      </div>
      <div className="flex shrink-0 gap-3">
        <label className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex items-center gap-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            <MonitorIcon aria-hidden="true" className="size-3" />
            Satellite
            {machine && (
              <span
                aria-hidden="true"
                className="ml-auto flex items-center gap-1 text-xs font-medium normal-case text-green-700 dark:text-green-300"
              >
                <span className="size-1.5 rounded-full bg-current" />
                Online
              </span>
            )}
          </span>
          <NativeSelect
            className="w-full"
            aria-label="Satellite"
            value={machine?.id ?? ''}
            disabled={saving || !online.length}
            onChange={(event) => {
              setChosen(event.target.value)
              setLinked('')
            }}
          >
            {!machine && (
              <NativeSelectOption value="" disabled>
                Choose a Satellite
              </NativeSelectOption>
            )}
            {online.map(({ id, name }) => (
              <NativeSelectOption key={id} value={id}>
                {name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </label>
        {projects.length > 0 && (
          <label className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Project
            </span>
            <NativeSelect
              className="w-full"
              aria-label="Link folder to project"
              value={linked}
              disabled={saving}
              onChange={(event) => setLinked(event.target.value)}
            >
              <NativeSelectOption value="">New project</NativeSelectOption>
              {projects.map(({ id, name }) => (
                <NativeSelectOption key={id} value={id}>
                  Link to {name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </label>
        )}
      </div>
      <ProjectFolderList
        browser={browser}
        saving={saving}
        onClose={close}
        onAdd={async (path) => {
          if (!machine) return
          setSaving(true)
          try {
            const selection = await addProject(
              path,
              machine.id,
              linked || undefined,
            )
            onAdded?.(selection)
            onClose()
          } finally {
            setSaving(false)
          }
        }}
      />
    </>
  )

  if (mobile)
    return (
      <Drawer showSwipeHandle open onOpenChange={close}>
        <DrawerContent
          finalFocus={finalFocus}
          className="h-[min(46rem,87dvh)] max-h-dvh"
        >
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {contents}
          </div>
        </DrawerContent>
      </Drawer>
    )
  return (
    <Dialog open onOpenChange={close}>
      <DialogContent
        finalFocus={finalFocus}
        showCloseButton={false}
        className="flex h-[min(37rem,calc(100dvh-2rem))] flex-col gap-3 overflow-auto p-5 sm:max-w-[35rem]"
      >
        {contents}
      </DialogContent>
    </Dialog>
  )
}
