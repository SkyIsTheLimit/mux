import { FormFieldLabel } from '@mux/ui/form-field-label'
import { useId, useState } from 'react'
import { Field } from '@mux/ui/field'
import { NativeSelect, NativeSelectOption } from '@mux/ui/native-select'
import type { Task, TaskEdit } from '@mux/protocol'
import { TaskForm } from './task-form.tsx'
import { TaskProjectFields } from './task-project-fields.tsx'
import { useTaskDraft } from './use-task-draft.ts'
import type { TaskProjectOption } from './task-project-option.ts'

const statusLabels = {
  todo: 'To-do',
  in_progress: 'In Progress',
  completed: 'Complete',
} satisfies Record<NonNullable<TaskEdit['status']>, string>

const options = Object.entries(statusLabels)
const parseStatus = (value: string) =>
  (Object.hasOwn(statusLabels, value)
    ? value
    : 'todo') as keyof typeof statusLabels

export function TaskEditor({
  projects,
  task,
  onClose,
  onSave,
  onDelete,
}: {
  projects: readonly TaskProjectOption[]
  task: Task
  onClose: () => void
  onSave: (input: TaskEdit) => Promise<void>
  onDelete: () => Promise<void>
}) {
  const [projectId, setProject] = useState(task.projectId ?? '')
  const statusId = useId()
  const [status, setStatus] = useState(() => parseStatus(task.status))
  const canEditProject = !task.hasRunHistory
  const draft = useTaskDraft({
    task,
    editable: true,
    onClose,
    onSave: (input) =>
      onSave(
        canEditProject
          ? {
              ...input,
              status,
              projectId: projectId || null,
            }
          : { ...input, status },
      ),
    onDelete,
  })
  return (
    <TaskForm draft={draft} onClose={onClose}>
      <Field>
        <FormFieldLabel htmlFor={statusId}>Status</FormFieldLabel>
        <NativeSelect
          id={statusId}
          value={status}
          disabled={Boolean(draft.pending)}
          onChange={(event) => setStatus(parseStatus(event.target.value))}
        >
          {options.map(([value, label]) => (
            <NativeSelectOption key={value} value={value}>
              {label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      <TaskProjectFields
        projects={projects}
        projectId={projectId}
        disabled={!canEditProject || Boolean(draft.pending)}
        onProjectChange={setProject}
      />
    </TaskForm>
  )
}
