import type { ComponentProps } from 'react'
import { InputGroupButton } from '@/components/ui/input-group'
import { PlusIcon } from 'lucide-react'

export function AttachmentsButton({
  'aria-label': label = 'Attachments',
  title = label,
  ...props
}: Pick<
  ComponentProps<typeof InputGroupButton>,
  'aria-label' | 'title' | 'disabled' | 'onClick'
>) {
  return (
    <InputGroupButton
      size="icon-sm"
      variant="ghost"
      aria-label={label}
      title={title}
      {...props}
    >
      <PlusIcon />
    </InputGroupButton>
  )
}
