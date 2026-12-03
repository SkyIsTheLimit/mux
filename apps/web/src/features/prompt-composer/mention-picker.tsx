import { AtSignIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { MentionOption } from './mentions'

export function MentionPicker({
  id,
  options,
  active,
  onSelect,
}: {
  id: string
  options: readonly MentionOption[]
  active: number
  onSelect: (option: MentionOption) => void
}) {
  return (
    <div
      id={id}
      role="listbox"
      aria-label="Mention a bot"
      className="pointer-events-auto absolute inset-x-0 bottom-full z-20 mb-1 max-h-44 overflow-y-auto rounded-xl border bg-popover p-1 text-popover-foreground shadow-sm"
    >
      {options.map((option, index) => (
        <Button
          id={id + '-' + index}
          key={option.id}
          type="button"
          variant={active === index ? 'secondary' : 'ghost'}
          role="option"
          aria-selected={active === index}
          tabIndex={-1}
          className="w-full justify-start"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onSelect(option)}
        >
          <AtSignIcon />
          <span className="truncate">{option.name}</span>
        </Button>
      ))}
    </div>
  )
}
