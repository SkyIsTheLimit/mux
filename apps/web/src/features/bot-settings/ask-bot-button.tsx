import { AtSignIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

export function AskBotButton({
  bots,
  onAsk,
}: {
  bots: { id: string; name: string }[]
  onAsk: (id: string) => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button type="button" size="sm" variant="outline" />}
      >
        <AtSignIcon />
        Ask a bot
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Ask a bot</DropdownMenuLabel>
          {bots.map(({ id, name }) => (
            <DropdownMenuItem key={id} onClick={() => onAsk(id)}>
              {name}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
