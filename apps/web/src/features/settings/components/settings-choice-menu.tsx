import { Menu } from '@base-ui/react/menu'
import { CheckIcon, ChevronRightIcon } from 'lucide-react'
import type { ReactNode } from 'react'

const menuItem =
  'flex cursor-default items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none select-none data-highlighted:bg-muted data-highlighted:text-foreground'

export function SettingsChoiceMenu<TValue extends string>({
  label,
  icon,
  choices,
  value,
  onSelect,
}: {
  label: string
  icon: ReactNode
  choices: readonly (readonly [TValue, string])[]
  value: TValue
  onSelect: (value: TValue) => void
}) {
  return (
    <Menu.SubmenuRoot>
      <Menu.SubmenuTrigger className={menuItem}>
        {icon}
        {label}
        <ChevronRightIcon className="ml-auto size-4" aria-hidden="true" />
      </Menu.SubmenuTrigger>
      <Menu.Portal>
        <Menu.Positioner
          align="start"
          side="left"
          sideOffset={4}
          className="z-50 outline-none"
        >
          <Menu.Popup className="max-h-[var(--available-height)] min-w-36 overflow-y-auto rounded-lg bg-popover p-1 text-popover-foreground ring-1 ring-foreground/10 outline-none">
            <Menu.RadioGroup
              aria-label={label}
              value={value}
              onValueChange={onSelect}
            >
              {choices.map(([id, name]) => (
                <Menu.RadioItem key={id} value={id} className={menuItem}>
                  <span className="flex size-4 items-center justify-center">
                    <Menu.RadioItemIndicator>
                      <CheckIcon className="size-4" aria-hidden="true" />
                    </Menu.RadioItemIndicator>
                  </span>
                  {name}
                </Menu.RadioItem>
              ))}
            </Menu.RadioGroup>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.SubmenuRoot>
  )
}
