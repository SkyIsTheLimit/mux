import { FormFieldLabel } from '@mux/ui/form-field-label'
import { useId } from 'react'
import { Field } from '@mux/ui/field'
import { NativeSelect, NativeSelectOption } from '@mux/ui/native-select'
import type { TaskProjectOption } from './task-project-option.ts'

export function TaskProjectFields({
  projects,
  projectId,
  disabled,
  onProjectChange,
}: {
  projects: readonly TaskProjectOption[]
  projectId: string
  disabled?: boolean
  onProjectChange: (id: string) => void
}) {
  const id = useId()
  return (
    <Field className="min-w-0">
      <FormFieldLabel htmlFor={id + '-project'}>
        Project <span>Optional</span>
      </FormFieldLabel>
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
