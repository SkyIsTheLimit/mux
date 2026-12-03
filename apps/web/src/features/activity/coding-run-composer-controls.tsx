import {
  ArrowRightIcon,
  ArrowUpIcon,
  ChevronDownIcon,
  SquareIcon,
} from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { InputGroupButton } from '@/components/ui/input-group'
import { Spinner } from '@/components/ui/spinner'
import { usePromptComposer } from '@/features/prompt-composer'

const actions = {
  followUp: { label: 'Follow up', Icon: ArrowRightIcon },
  steer: { label: 'Steer', Icon: ArrowUpIcon },
}

export type CodingRunPromptAction = keyof typeof actions

export function CodingRunComposerControls({
  action,
  onActionChange,
  onStop,
}: {
  action: CodingRunPromptAction | 'queued'
  onActionChange: (action: CodingRunPromptAction) => void
  onStop: () => void
}) {
  const { canSend, hasDraft, sending } = usePromptComposer()

  if (action === 'queued' || !hasDraft)
    return (
      <InputGroupButton
        type="button"
        size="icon-sm"
        variant="destructive"
        aria-label="Stop run"
        title="Stop run"
        disabled={sending}
        onClick={onStop}
      >
        <SquareIcon aria-hidden="true" />
      </InputGroupButton>
    )

  const { label, Icon } = actions[action]

  return (
    <div role="group" aria-label="Send to coding agent" className="flex">
      <InputGroupButton
        type="submit"
        size="icon-sm"
        variant="default"
        className="rounded-r-none"
        aria-label={label}
        title={label}
        disabled={!canSend}
      >
        {sending ? (
          <Spinner aria-label="Sending" />
        ) : (
          <Icon aria-hidden="true" />
        )}
      </InputGroupButton>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <InputGroupButton
              type="button"
              size="icon-sm"
              variant="default"
              className="rounded-l-none border-l border-primary-foreground/25"
              aria-label="Choose send action"
              disabled={sending}
            />
          }
        >
          <ChevronDownIcon aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem onClick={() => onActionChange('followUp')}>
            <ArrowRightIcon aria-hidden="true" />
            Follow up
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => onActionChange('steer')}>
            <ArrowUpIcon aria-hidden="true" />
            Steer
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
