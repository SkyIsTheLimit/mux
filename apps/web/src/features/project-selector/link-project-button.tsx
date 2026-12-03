import { InputGroupButton } from '@/components/ui/input-group'
import { Link2Icon } from 'lucide-react'

export function LinkProjectButton({
  pressed,
  onClick,
}: {
  pressed: boolean
  onClick: () => void
}) {
  return (
    <InputGroupButton
      size="icon-sm"
      className={pressed ? 'text-foreground border' : 'text-muted-foreground'}
      variant={pressed ? 'secondary' : 'ghost'}
      aria-label="Link project"
      aria-pressed={pressed}
      title={pressed ? 'Unlink project' : 'Link project'}
      onClick={onClick}
    >
      <Link2Icon />
    </InputGroupButton>
  )
}
