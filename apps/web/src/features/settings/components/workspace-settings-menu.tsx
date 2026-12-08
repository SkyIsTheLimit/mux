import {
  EllipsisIcon,
  MonitorIcon,
  PaletteIcon,
  SettingsIcon,
} from 'lucide-react'
import { Dialog, DialogContent } from '@mux/ui/dialog'
import { Drawer, DrawerContent } from '@mux/ui/drawer'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@mux/ui/dropdown-menu'
import type { Mode, Theme } from '../theme'
import { modes, themes } from '../theme'
import { use, useRef, useState } from 'react'

import { AppearanceContext } from '../hooks/appearance-context'
import { Button } from '@mux/ui/button'
import { WorkspaceSettingsTabs } from './workspace-settings-tabs'
import type { Machine } from '@mux/protocol'
import { SettingsChoiceMenu } from './settings-choice-menu'

const modeChoices = Object.entries(modes) as [Mode, string][]
const themeChoices = Object.entries(themes) as [Theme, string][]

export function WorkspaceSettingsMenu({
  presentation,
  loadingProjects,
  onAddProject,
  projects,
  satellites,
}: {
  presentation: 'drawer' | 'dialog'
  loadingProjects: boolean
  onAddProject: (returnFocus: HTMLButtonElement | null) => void
  projects: Machine['projects']
  satellites?: Machine['machines']
}) {
  const preference = use(AppearanceContext)
  const [open, setOpen] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)

  const content = open && (
    <WorkspaceSettingsTabs
      presentation={presentation}
      projects={projects}
      loadingProjects={loadingProjects}
      satellites={satellites}
      onAddProject={() => {
        setOpen(false)
        onAddProject(menuButton.current)
      }}
    />
  )

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              ref={menuButton}
              variant={presentation === 'drawer' ? 'outline' : 'ghost'}
              size={presentation === 'drawer' ? 'lg' : 'default'}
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
      {presentation === 'drawer' ? (
        <Drawer open={open} onOpenChange={setOpen}>
          <DrawerContent
            finalFocus={menuButton}
            className="h-[min(32rem,calc(100dvh-6rem))]"
          >
            {content}
          </DrawerContent>
        </Drawer>
      ) : (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent
            finalFocus={menuButton}
            className="flex h-[min(34rem,calc(100dvh-2rem))] flex-col sm:max-w-xl"
          >
            {content}
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}
