import { useState } from 'react'
import type { Machine, NewTask } from '@mux/protocol'
import { TaskForm } from './task-form'
import { TaskProjectFields } from './task-project-fields'
import { useTaskDraft } from './use-task-draft'

export function NewTaskForm({
  projects,
  onClose,
  onSave,
}: {
  projects: NonNullable<Machine['projects']>
  onClose: () => void
  onSave: (input: NewTask) => Promise<void>
}) {
  const [projectId, setProject] = useState('')
  const draft = useTaskDraft({
    onClose,
    onSave: (input) =>
      onSave({
        ...input,
        projectId: projectId || undefined,
      }),
  })
  return (
    <TaskForm draft={draft} onClose={onClose} appearance="roomy">
      <TaskProjectFields
        projects={projects}
        projectId={projectId}
        disabled={Boolean(draft.pending)}
        onProjectChange={setProject}
      />
    </TaskForm>
  )
}
