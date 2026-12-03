import { FormFieldLabel } from '@/features/shared/form-field-label'
import { useId, useState } from 'react'
import { taskStatus } from '@mux/protocol'
import { Field } from '@/components/ui/field'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import type { Machine, Task, TaskEdit } from '@mux/protocol'
import { TaskForm } from './task-form'
import { TaskProjectFields } from './task-project-fields'
import { useTaskDraft } from './use-task-draft'

export function TaskEditor({
  projects,
  task,
  onClose,
  onSave,
  onDelete,
}: {
  projects: NonNullable<Machine['projects']>
  task: Task
  onClose: () => void
  onSave: (input: TaskEdit) => Promise<void>
  onDelete: () => Promise<void>
}) {
  const [projectId, setProject] = useState(task.projectId ?? '')
  const statusId = useId()
  const initial = taskStatus.safeParse(task.status)
  const [status, setStatus] = useState(initial.success ? initial.data : 'todo')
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
          onChange={(event) => setStatus(taskStatus.parse(event.target.value))}
        >
          <NativeSelectOption value="todo">To-do</NativeSelectOption>
          <NativeSelectOption value="in_progress">
            In Progress
          </NativeSelectOption>
          <NativeSelectOption value="completed">Complete</NativeSelectOption>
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
