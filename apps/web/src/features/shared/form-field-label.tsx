import type { ComponentProps } from 'react'
import { FieldLabel } from '@/components/ui/field'

export function FormFieldLabel(
  props: Omit<ComponentProps<typeof FieldLabel>, 'className'>,
) {
  return (
    <FieldLabel {...props} className="font-normal text-muted-foreground/50" />
  )
}
