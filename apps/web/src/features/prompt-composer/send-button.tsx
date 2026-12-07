import { ArrowUpIcon } from 'lucide-react'
import { InputGroupButton } from '@/components/ui/input-group'
import { Spinner } from '@/components/ui/spinner'
import { usePromptComposer } from './composer-context'

export function SendButton() {
  const { canSend, sending } = usePromptComposer()
  return (
    <InputGroupButton
      type="submit"
      className="rounded-full"
      variant="default"
      size="icon-sm"
      aria-label="Send"
      disabled={!canSend}
    >
      {sending ? <Spinner aria-label="Sending" /> : <ArrowUpIcon />}
    </InputGroupButton>
  )
}
