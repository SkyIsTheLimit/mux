import { useState } from 'react'
import type { NewTask } from '@mux/protocol'
import { TaskForm } from './task-form.tsx'
import { TaskProjectFields } from './task-project-fields.tsx'
import { useTaskDraft } from './use-task-draft.ts'
import type { TaskProjectOption } from './task-project-option.ts'

export function NewTaskForm({
  projects,
  onClose,
  onSave,
}: {
  projects: readonly TaskProjectOption[]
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
