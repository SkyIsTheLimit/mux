import { useId } from 'react'
import type { Machine } from '@mux/protocol'
import { Field, FieldLabel } from '@/components/ui/field'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'

export function TaskProjectFields({
  projects,
  projectId,
  disabled,
  onProjectChange,
}: {
  projects: NonNullable<Machine['projects']>
  projectId: string
  disabled?: boolean
  onProjectChange: (id: string) => void
}) {
  const id = useId()
  return (
    <Field className="min-w-0">
      <FieldLabel htmlFor={id + '-project'}>
        Project <span className="text-muted-foreground">Optional</span>
      </FieldLabel>
      <NativeSelect
        className="w-full"
        id={id + '-project'}
        value={projectId}
        disabled={disabled}
        onChange={(event) => onProjectChange(event.target.value)}
      >
        <NativeSelectOption value="">Select a project</NativeSelectOption>
        {projects.map((item) => (
          <NativeSelectOption key={item.id} value={item.id}>
            {item.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </Field>
  )
}
