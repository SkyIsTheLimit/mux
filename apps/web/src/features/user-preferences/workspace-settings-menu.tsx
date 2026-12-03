import {
  ArrowLeftIcon,
  EllipsisIcon,
  MonitorIcon,
  PaletteIcon,
  SettingsIcon,
} from 'lucide-react'
import { use, useRef, useState } from 'react'
import type { Machine } from '@mux/protocol'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { AppearanceContext } from './appearance-context'
import { CustomWorkers } from './custom-workers'
import { NewWorkerForm } from './new-worker-form'
import { SettingsChoiceMenu } from './settings-choice-menu'
import { modes, themes } from './theme'
import type { Mode, Theme } from './theme'

const modeChoices = Object.entries(modes) as [Mode, string][]
const themeChoices = Object.entries(themes) as [Theme, string][]

export function WorkspaceSettingsMenu({
  mobile,
  satellites,
}: {
  mobile: boolean
  satellites?: Machine['machines']
}) {
  const preference = use(AppearanceContext)
  const [open, setOpen] = useState(false)
  const [creating, setCreating] = useState(false)
  const restoreNewWorkerFocus = useRef(false)
  const menuButton = useRef<HTMLButtonElement>(null)

  function changeOpen(next: boolean) {
    setOpen(next)
    if (!next) {
      setCreating(false)
      restoreNewWorkerFocus.current = false
    }
  }

  function showWorkers() {
    restoreNewWorkerFocus.current = true
    setCreating(false)
  }

  const backButton = creating && (
    <Button
      variant="ghost"
      size="icon"
      aria-label="Back to Workers"
      onClick={showWorkers}
    >
      <ArrowLeftIcon aria-hidden="true" />
    </Button>
  )
  const title = creating ? 'New Worker' : 'Settings'
  const settingsTabs = (
    <Tabs defaultValue="workers" className="min-h-0 w-full flex-1">
      <TabsList
        variant="line"
        aria-label="Settings sections"
        className="shrink-0"
      >
        <TabsTrigger value="workers">Workers</TabsTrigger>
        <TabsTrigger value="general">General</TabsTrigger>
      </TabsList>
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
          {open && <CustomWorkers />}
          <Button
            variant="outline"
            onClick={() => setCreating(true)}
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
      <TabsContent value="general" className="min-h-0 overflow-y-auto" />
    </Tabs>
  )

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              ref={menuButton}
              variant={mobile ? 'outline' : 'ghost'}
              size={mobile ? 'lg' : 'default'}
              aria-label="More options"
            >
              <EllipsisIcon aria-hidden="true" />
            </Button>
          }
        />
        <DropdownMenuContent>
          <DropdownMenuItem onClick={() => setOpen(true)}>
            <SettingsIcon aria-hidden="true" />
            Settings
          </DropdownMenuItem>
          {preference && (
            <>
              <SettingsChoiceMenu
                label="Appearance"
                icon={<MonitorIcon className="size-4" aria-hidden="true" />}
                choices={modeChoices}
                value={preference.appearance.mode}
                onSelect={(mode) =>
                  preference.setAppearance({ ...preference.appearance, mode })
                }
              />
              <SettingsChoiceMenu
                label="Theme"
                icon={<PaletteIcon className="size-4" aria-hidden="true" />}
                choices={themeChoices}
                value={preference.appearance.theme}
                onSelect={(theme) =>
                  preference.setAppearance({ ...preference.appearance, theme })
                }
              />
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {mobile ? (
        <Drawer open={open} onOpenChange={changeOpen}>
          <DrawerContent
            finalFocus={menuButton}
            className="h-[min(32rem,calc(100dvh-6rem))]"
          >
            <DrawerHeader className="shrink-0 text-left">
              <div className="flex items-center gap-2">
                {backButton}
                <DrawerTitle>{title}</DrawerTitle>
              </div>
            </DrawerHeader>
            <div className="flex min-h-0 flex-1 px-4 pb-4">
              {creating ? (
                <NewWorkerForm
                  satellites={satellites}
                  onCreated={showWorkers}
                />
              ) : (
                settingsTabs
              )}
            </div>
            {!creating && (
              <DrawerFooter className="shrink-0 pt-4">
                <DrawerClose render={<Button variant="outline" />}>
                  Close
                </DrawerClose>
              </DrawerFooter>
            )}
          </DrawerContent>
        </Drawer>
      ) : (
        <Dialog open={open} onOpenChange={changeOpen}>
          <DialogContent
            finalFocus={menuButton}
            className="flex h-[min(34rem,calc(100dvh-2rem))] flex-col sm:max-w-xl"
          >
            <DialogHeader className="shrink-0 text-left">
              <div className="flex items-center gap-2">
                {backButton}
                <DialogTitle>{title}</DialogTitle>
              </div>
            </DialogHeader>
            {creating ? (
              <NewWorkerForm satellites={satellites} onCreated={showWorkers} />
            ) : (
              settingsTabs
            )}
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}
