import { ReplyIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function ChatReplyPreview({
  content,
  onJump,
}: {
  content: string
  onJump: () => void
}) {
  const snippet = content.trim().replace(/\s+/gu, ' ') || 'Attachment'
  return (
    <div className="-mb-2 flex min-w-0 self-start rounded-t-2xl bg-muted/60 pb-2">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={onJump}
        aria-label={'Jump to replied-to message: ' + snippet.slice(0, 120)}
        className="min-w-0 justify-start text-muted-foreground"
      >
        <ReplyIcon aria-hidden="true" />
        <span className="truncate">{snippet}</span>
      </Button>
    </div>
  )
}
